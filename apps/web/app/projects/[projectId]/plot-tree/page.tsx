import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";

import { createId } from "@kaminoval/common";
import {
  createDefaultPlotTreeBeats,
  createDefaultPlotTreeVolume,
  getCharacterNarrativeName,
  getPlotTreeStoryProgress,
  isCharacterProtagonist,
  PLOT_TREE_PROSE_GENERATION_STALE_MS,
  recoverStalePlotTreeProseGenerations,
  type PlotTreeAct,
  type PlotTreeBeat,
  type PlotTreeEndingMode,
  type PlotTreeRecommendationTrajectory,
  type PlotTreeStoryLengthMode,
  type PlotTreeStoryPhase,
  type ProjectData,
} from "@kaminoval/domain";
import { WorkbenchShell } from "@kaminoval/ui";
import {
  automaticGenreCapabilityPackIds,
  listGenreCapabilityPacks,
} from "@kaminoval/skills";

import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import {
  applyArtifactPatches,
  isRichProtagonistCharacterCreationPatch,
} from "../../../../lib/novel-agent/artifact-patches";
import { applyConfirmedOutlineProfiles } from "../../../../lib/outline-confirmation-artifacts";
import { draftActChapterRhythmPlans } from "../../../../lib/chapter-rhythm-planning";
import { hasConfirmedPlotTreeOutline } from "../../../../lib/plot-tree-outline-confirmation";
import { removeGeneratedActContinuity } from "../../../../lib/plot-tree-continuity";
import {
  acceptStoryFactCommit,
  synchronizeAcceptedStoryFactProjections,
} from "../../../../lib/story-fact-system";
import { getPlotTreeContinuityHealth } from "../../../../lib/plot-tree-continuity-health";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { ProjectGenreTagsEditor } from "./project-genre-tags-editor";
import { PlotTreeWorkspace } from "./plot-tree-workspace";
import { advanceProjectStatus } from "../../../../lib/writing-workflow";

interface PlotTreePageProps {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ actId?: string; mode?: string }>;
}

const PROJECT_GENRE_TAG_OPTIONS = [
  "玄幻",
  "仙侠",
  "都市",
  "科幻",
  "悬疑",
  "历史",
  "言情",
  "奇幻",
  "武侠",
  "推理",
  "末世",
  "校园",
  "军事",
  "游戏",
  "职场",
  "轻小说",
];

function textValue(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function genreTagList(value: FormDataEntryValue | null) {
  return Array.from(
    new Set(
      textValue(value)
        .split(/[、，,;；/|｜]+/u)
        .map((tag) => tag.trim().replace(/\s+/gu, " ").slice(0, 24))
        .filter(Boolean),
    ),
  ).slice(0, 12);
}

function isGeneratedActProgressThread(threadId: string) {
  return threadId.startsWith("plot_tree_act_thread_");
}

function recoverStaleChapterGenerationRecords(project: ProjectData, now: Date) {
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  let recovered = false;

  for (const record of project.chapterGenerationRecords) {
    if (record.status !== "running") continue;
    const updatedAtMs = Date.parse(record.updatedAt);
    if (
      Number.isFinite(updatedAtMs) &&
      nowMs - updatedAtMs < PLOT_TREE_PROSE_GENERATION_STALE_MS
    )
      continue;

    record.status = "failed";
    record.error = "上次生成未完成，已恢复为可重试状态。";
    record.updatedAt = nowIso;
    recovered = true;
  }

  return recovered;
}

function numberValue(value: FormDataEntryValue | null, fallback: number) {
  const parsed = Number(textValue(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function idListValue(value: FormDataEntryValue | null) {
  const raw = textValue(value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? [
          ...new Set(
            parsed
              .filter((item): item is string => typeof item === "string")
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}

function storyPhaseForTrajectory(
  trajectory: PlotTreeRecommendationTrajectory | undefined,
  current: PlotTreeAct,
): PlotTreeStoryPhase {
  if (trajectory === "finale") return "finale";
  if (trajectory === "epilogue") return "epilogue";
  if (trajectory === "converge") return "convergence";
  return current.storyPhase === "opening" ? "development" : "escalation";
}

function beatsValue(
  value: FormDataEntryValue | null,
  fallback: PlotTreeBeat[],
) {
  const raw = textValue(value);
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const beats = parsed
      .flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const candidate = item as Partial<PlotTreeBeat>;
        const label = candidate.label?.trim() ?? "";
        if (!label) return [];
        return [
          {
            id: candidate.id?.trim() || createId("plot_beat"),
            label: label.slice(0, 60),
            content: (candidate.content?.trim() ?? "").slice(0, 5000),
          },
        ];
      })
      .slice(0, 12);
    return beats.length >= 3 ? beats : fallback;
  } catch {
    return fallback;
  }
}

/** Remove labels intended for the recommendation UI before they enter the outline. */
function recommendationText(value: string) {
  return value
    .replace(
      /^\s*(?:[-*•]\s*)?(?:(?:核心变化|下一幕(?:转向|走向|方向)?|剧情方向|幕标题|幕概述|方向\s*[A-ZＡ-Ｚ一二三四五六七八九十]+)\s*[：:：\-—]\s*)+/u,
      "",
    )
    .replace(
      /^\s*(?:下一幕(?:转向|走向|方向)?|本幕(?:转向|走向)?|核心变化)\s*[：:：\-—、，,]?\s*/u,
      "",
    )
    .replace(/^\s*(?:标题|概述)\s*[：:：\-—]\s*/u, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function recommendationSentences(value: string) {
  return recommendationText(value)
    .split(/[。！？!?；;\n]+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function titleFromRecommendation(
  title: string,
  summary: string,
  actNumber: number,
) {
  const candidate = (
    recommendationText(title) ||
    recommendationSentences(summary)[0] ||
    "未命名转折"
  )
    .split(/[。！？!?；;\n]/u)[0]!
    .trim();
  return `第 ${actNumber} 幕 · ${candidate.slice(0, 54)}`;
}

function clampChapterCount(value: number) {
  return Math.max(1, Math.min(12, Math.round(value)));
}

/**
 * Fallback for custom directions or models that omit chapterCount. It favours
 * event density and structural volatility over the previous act's length.
 */
function estimateChapterCount(title: string, summary: string) {
  const source = `${title}\n${summary}`;
  const sentences = recommendationSentences(summary);
  const eventSignals = (
    source.match(
      /冲突|阻力|危机|追逐|对抗|反转|转折|揭露|发现|选择|牺牲|高潮|决战|余波|收束/gu,
    ) ?? []
  ).length;
  const scopeSignals = (
    source.match(/同时|分别|多线|两处|三人|众人|跨越|转场|另一边|与此同时/gu) ??
    []
  ).length;
  const locationSignals = new Set(
    source.match(/(?:塔|城|街|区|馆|站|桥|厅|岛|港|谷|宫|院)/gu) ?? [],
  ).size;
  let count = 2;
  if (sentences.length >= 4) count += 1;
  if (sentences.length >= 7) count += 1;
  if (summary.length >= 360) count += 1;
  if (summary.length >= 900) count += 1;
  if (eventSignals >= 4) count += 1;
  if (eventSignals >= 8) count += 1;
  if (scopeSignals >= 2 || locationSignals >= 3) count += 1;
  return clampChapterCount(count);
}

function optionChapterCount(value: unknown) {
  const count = typeof value === "number" ? value : Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 12
    ? count
    : undefined;
}

function normalizeRecommendedBeats(value: unknown): PlotTreeBeat[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        return [];
      const beat = entry as Record<string, unknown>;
      const label =
        typeof beat.label === "string" ? beat.label.trim().slice(0, 60) : "";
      const content =
        typeof beat.content === "string"
          ? beat.content.trim().slice(0, 5000)
          : "";
      return label && content
        ? [{ id: createId("plot_beat"), label, content }]
        : [];
    })
    .slice(0, 12);
}

const STRUCTURAL_BEAT_LABELS = [
  "建置",
  "触发",
  "冲突",
  "转折",
  "高潮",
  "收束",
] as const;

/**
 * Structural beats are flexible in number and may repeat a category. Their
 * labels are categories only; the actual event belongs in `content`.
 */
function categorizedStructuralBeats(value: unknown): PlotTreeBeat[] {
  const beats = normalizeRecommendedBeats(value);
  if (beats.length < 3) return [];
  return beats.flatMap((beat) => {
    const category = STRUCTURAL_BEAT_LABELS.find(
      (label) =>
        beat.label === label ||
        beat.label.startsWith(`${label}：`) ||
        beat.label.startsWith(`${label}:`),
    );
    return category ? [{ ...beat, label: category }] : [];
  });
}

function recommendationBeatsValue(value: FormDataEntryValue | null) {
  const raw = textValue(value);
  if (!raw) return [];
  try {
    return normalizeRecommendedBeats(JSON.parse(raw));
  } catch {
    return [];
  }
}

function generatedBeatsOrFallback(
  value: unknown,
  fallback: () => PlotTreeBeat[],
) {
  const beats = categorizedStructuralBeats(value);
  return beats.length >= 3 ? beats : fallback();
}

/** Only explicitly-created records from an adopted direction enter the canon. */
function hasRecordCreateOperation(operationsJson: string) {
  try {
    const operations = JSON.parse(operationsJson) as unknown;
    if (!Array.isArray(operations)) return false;
    return operations.some((operation) => {
      if (
        !operation ||
        typeof operation !== "object" ||
        Array.isArray(operation)
      )
        return false;
      const candidate = operation as Record<string, unknown>;
      const name = candidate.op ?? candidate.type ?? candidate.action;
      return (
        typeof name === "string" &&
        [
          "create-record",
          "create-character",
          "add-character",
          "create-location",
          "add-location",
        ].includes(name.trim())
      );
    });
  } catch {
    return false;
  }
}

function autoCreateAdoptedDirectionArtifacts(
  project: ProjectData,
  recommendationTaskId: string,
  recommendationId: string,
) {
  if (!recommendationTaskId || !recommendationId) {
    return { characterCount: 0, locationCount: 0 };
  }

  const characterPatches = project.artifactPatchHistory.filter(
    (patch) =>
      patch.taskId === recommendationTaskId &&
      (patch.optionId === recommendationId ||
        (!patch.optionId && isRichProtagonistCharacterCreationPatch(patch))) &&
      patch.kind === "character" &&
      patch.status === "proposed" &&
      hasRecordCreateOperation(patch.operationsJson),
  );
  const locationPatches = project.artifactPatchHistory.filter(
    (patch) =>
      patch.taskId === recommendationTaskId &&
      patch.optionId === recommendationId &&
      patch.kind === "location" &&
      patch.status === "proposed" &&
      hasRecordCreateOperation(patch.operationsJson),
  );
  const patches = [...characterPatches, ...locationPatches];
  const application = applyArtifactPatches(project, patches, {
    patchIds: patches.map((patch) => patch.id),
  });

  if (application.updatedPatches.length) {
    const updatedById = new Map(
      application.updatedPatches.map((patch) => [patch.id, patch]),
    );
    project.artifactPatchHistory = project.artifactPatchHistory.map(
      (patch) => updatedById.get(patch.id) ?? patch,
    );
  }

  return {
    characterCount: application.applied.filter(
      (patch) => patch.kind === "character",
    ).length,
    locationCount: application.applied.filter(
      (patch) => patch.kind === "location",
    ).length,
  };
}

function autoCreatedArtifactNotice({
  characterCount,
  locationCount,
}: {
  characterCount: number;
  locationCount: number;
}) {
  return `${characterCount ? ` 已同步新增 ${characterCount} 个角色档案。` : ""}${locationCount ? ` 已同步新增 ${locationCount} 个地点档案。` : ""}`;
}

function beatsFromRecommendation(
  summary: string,
  title: string,
  previous: PlotTreeAct,
): PlotTreeBeat[] {
  const sentences = recommendationSentences(summary);
  const previousHook =
    previous.beats.at(-1)?.content.trim() || previous.summary.trim();
  const take = (index: number, fallback: string) =>
    sentences[index] || fallback;
  const focus = recommendationText(title) || "新的局面";

  return [
    {
      id: createId("plot_beat"),
      label: "建置",
      content: take(
        0,
        `承接上一幕留下的压力，人物进入“${focus}”所带来的新局面。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "冲突",
      content: take(
        1,
        `上一幕的结果“${previousHook.slice(0, 120)}”迫使人物在新的限制下行动。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "转折",
      content: take(
        2,
        `围绕“${focus}”出现新的事实或选择，原有判断因此被改写。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "高潮",
      content: take(
        3,
        `人物必须为推进“${focus}”承担明确代价，并做出不可逆的行动。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "收束",
      content: take(
        4,
        `行动的结果暂时落定，同时为下一幕留下新的压力与未解问题。`,
      ),
    },
  ];
}

function beatsFromOpeningRecommendation(
  summary: string,
  title: string,
  protagonistName: string,
): PlotTreeBeat[] {
  const sentences = recommendationSentences(summary);
  const focus = recommendationText(title) || "故事的开端";
  const take = (index: number, fallback: string) =>
    sentences[index] || fallback;

  return [
    {
      id: createId("plot_beat"),
      label: "建置",
      content: take(
        0,
        `以“${focus}”建立${protagonistName}当下的处境、欲望与最先显露的异常。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "触发",
      content: take(
        1,
        `一个无法忽视的事件打破原本秩序，迫使${protagonistName}必须回应。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "冲突",
      content: take(
        2,
        `${protagonistName}的首次行动遭遇具体阻力，代价与风险开始变得清晰。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "转折",
      content: take(
        3,
        `新的线索、误判或选择改变了${protagonistName}理解问题的方式。`,
      ),
    },
    {
      id: createId("plot_beat"),
      label: "收束",
      content: take(4, "第一幕暂时收束，但留下必须进入下一幕才能回答的问题。"),
    },
  ];
}

function refreshPlotTree(projectId: string) {
  revalidatePath(`/projects/${projectId}/plot-tree`);
  revalidatePath(`/projects/${projectId}/scenes`);
  revalidatePath(`/projects/${projectId}/characters`);
  revalidatePath(`/projects/${projectId}/locations`);
  revalidatePath(`/projects/${projectId}/continuity`);
  revalidatePath(`/projects/${projectId}`);
}

/** Keep planning cards aligned with a changed act, without overwriting author-confirmed work. */
function syncActChapterControlCards(
  project: ProjectData,
  act: PlotTreeAct,
  updatedAt: string,
) {
  if (!project) return;
  const chapters = project.chapters.filter(
    (chapter) => chapter.plotTreeActId === act.id,
  );
  const cardsByChapterId = new Map(
    project.chapterControlCards.map((card) => [card.chapterId, card]),
  );
  for (const [index, chapter] of chapters.entries()) {
    const responsibility = `在《${act.title}》的整体大纲内推进本章；不按结构段逐一映射，可承载多个或交错的剧情推进。`;
    const existing = cardsByChapterId.get(chapter.id);
    if (!existing) {
      project.chapterControlCards.push({
        id: createId("chapter_control"),
        chapterId: chapter.id,
        responsibility,
        openingState:
          index === 0 ? "承接本幕开端状态。" : "承接上一章的结果与压力。",
        closingState:
          index === chapters.length - 1
            ? "落在本幕的阶段性结果与余波。"
            : "留下推进下一章的具体压力。",
        protagonistGoal: "",
        protagonistMotive: "",
        protagonistPlan: "",
        obstacle: "",
        sceneUnits: [],
        informationPlan: "",
        payoff: "",
        unresolved: [],
        relatedThreadIds: [],
        authorConfirmed: false,
        updatedAt,
      });
    } else if (!existing.authorConfirmed) {
      existing.responsibility = existing.responsibility || responsibility;
      existing.openingState =
        existing.openingState ||
        (index === 0 ? "承接本幕开端状态。" : "承接上一章的结果与压力。");
      existing.closingState =
        existing.closingState ||
        (index === chapters.length - 1
          ? "落在本幕的阶段性结果与余波。"
          : "留下推进下一章的具体压力。");
      existing.relatedThreadIds = existing.relatedThreadIds.filter(
        (threadId) => !isGeneratedActProgressThread(threadId),
      );
      existing.updatedAt = updatedAt;
    }
  }
}

/**
 * Before 1.1.10, confirming an act eagerly materialized blank chapter records
 * solely to hold planning metadata. They appeared as empty chapters in the
 * writing sidebar even though prose generation had never started. Remove only
 * those untouched legacy placeholders; authored or generation-started work is
 * always retained.
 */
function pruneUnstartedActChapterSkeletons(project: ProjectData) {
  const actById = new Map(project.plotTree.acts.map((act) => [act.id, act]));
  const removableChapterIds = new Set(
    project.chapters
      .filter((chapter) => {
        const act = chapter.plotTreeActId
          ? actById.get(chapter.plotTreeActId)
          : undefined;
        return Boolean(
          act?.outlineConfirmed &&
          !act.proseGeneration &&
          !chapter.title.trim() &&
          !chapter.summary.trim() &&
          !chapter.content?.trim() &&
          chapter.sceneIds.length === 0,
        );
      })
      .map((chapter) => chapter.id),
  );
  if (removableChapterIds.size === 0) return false;

  project.chapters = project.chapters.filter(
    (chapter) => !removableChapterIds.has(chapter.id),
  );
  project.chapterControlCards = project.chapterControlCards.filter(
    (card) => !removableChapterIds.has(card.chapterId),
  );
  return true;
}

export default async function PlotTreePage({
  params,
  searchParams,
}: PlotTreePageProps) {
  const { projectId } = await params;
  const { actId: requestedActId, mode } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);
  if (!project) notFound();

  const recoveryTime = new Date();
  const prunedUnstartedSkeletons = pruneUnstartedActChapterSkeletons(project);
  const recoveredProseGeneration = recoverStalePlotTreeProseGenerations(
    project.plotTree,
    recoveryTime,
  );
  const recoveredGenerationRecords = recoverStaleChapterGenerationRecords(
    project,
    recoveryTime,
  );
  if (
    prunedUnstartedSkeletons ||
    recoveredProseGeneration ||
    recoveredGenerationRecords
  ) {
    project.modifiedAt = recoveryTime.toISOString();
    await storage.saveProject(project);
  }

  // These are server-to-client DTOs only. Disk storage remains split by feature,
  // with plot-tree metadata in index.json and one file per act.
  const plotTreeProject = JSON.parse(
    JSON.stringify({
      description: project.description,
      genre: project.genre,
      genreCapabilityPackIds: project.genreCapabilityPackIds,
      id: project.id,
      name: project.name,
      chapters: project.chapters,
      characters: project.characters,
      locations: project.locations,
      plotTree: project.plotTree,
      worldbuilding: project.worldbuilding,
      novelAgentResults: project.novelAgentResults,
      novelAgentTasks: project.novelAgentTasks,
      chapterGenerationRecords: project.chapterGenerationRecords,
      artifactPatchHistory: project.artifactPatchHistory,
      chapterControlCards: project.chapterControlCards,
      narrativeThreads: project.narrativeThreads,
      currentStateEntries: project.currentStateEntries,
      storySystem: project.storySystem,
      status: project.status,
    }),
  );
  const genreCapabilityPacks = listGenreCapabilityPacks();
  const editingProjectTags = mode === "starter";
  const projectGenreTags = genreTagList(project.genre);
  const projectGenreTagOptions = Array.from(
    new Set([
      ...PROJECT_GENRE_TAG_OPTIONS,
      ...genreCapabilityPacks.flatMap((pack) => pack.genreHints),
      ...projectGenreTags,
    ]),
  );
  const sidebarProject = JSON.parse(
    JSON.stringify({
      id: project.id,
      name: project.name,
      chapters: project.chapters,
      scenes: project.scenes,
      characters: project.characters,
      locations: project.locations,
      writingStyles: project.writingStyles,
      writingStrategies: project.writingStrategies,
      workspaceItems: project.workspaceItems,
    }),
  );

  async function createFirstActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const opening = textValue(formData.get("opening"));
    const recommendationTitle = textValue(formData.get("recommendationTitle"));
    const recommendationSummary = textValue(
      formData.get("recommendationSummary"),
    );
    const recommendationChapterCount = optionChapterCount(
      textValue(formData.get("recommendationChapterCount")),
    );
    const recommendationBeats = recommendationBeatsValue(
      formData.get("recommendationBeats"),
    );
    const recommendationId = textValue(formData.get("recommendationId"));
    const recommendationTaskId = textValue(
      formData.get("recommendationTaskId"),
    );
    const summary = recommendationText(recommendationSummary || opening);
    const title = recommendationText(recommendationTitle);
    if (summary.length < 5 || summary.length > 5000)
      return { error: "请先选择起步建议，或填写至少 5 个字的开篇构想。" };

    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };
    const genreTags = textValue(formData.get("genreTags"));
    if (genreTags) {
      nextProject.genre = genreTags.slice(0, 240);
      nextProject.genreCapabilityPackIds = automaticGenreCapabilityPackIds(
        nextProject.genre,
      );
    }
    const now = new Date().toISOString();
    const volume =
      [...nextProject.plotTree.volumes].sort(
        (left, right) => left.order - right.order,
      )[0] ?? createDefaultPlotTreeVolume(1);
    if (!nextProject.plotTree.volumes.some((entry) => entry.id === volume.id))
      nextProject.plotTree.volumes.push(volume);
    const selectedOption =
      recommendationId && recommendationTaskId
        ? nextProject.novelAgentResults
            .find((result) => result.taskId === recommendationTaskId)
            ?.options.find((option) => option.id === recommendationId)
        : undefined;
    const hadProtagonistDossier = nextProject.characters.some(
      isCharacterProtagonist,
    );
    const autoCreated = autoCreateAdoptedDirectionArtifacts(
      nextProject,
      recommendationTaskId,
      recommendationId,
    );
    const hasProtagonistDossier = nextProject.characters.some(
      isCharacterProtagonist,
    );
    const protagonistName =
      nextProject.characters
        .filter(isCharacterProtagonist)
        .map(getCharacterNarrativeName)
        .find(Boolean) || "主角";
    const chapterCount =
      optionChapterCount(selectedOption?.chapterCount) ??
      recommendationChapterCount ??
      estimateChapterCount(title, summary);
    const act: PlotTreeAct = {
      id: createId("plot_act"),
      volumeId: volume.id,
      title: title
        ? titleFromRecommendation(title, summary, 1)
        : `第一幕 · ${
            summary
              .slice(0, 18)
              .replace(/[。！？\n]/gu, "")
              .trim() || "异变的开端"
          }`,
      summary: summary.slice(0, 5000),
      chapterStart: 1,
      chapterEnd: chapterCount,
      beats: generatedBeatsOrFallback(
        selectedOption?.beats ?? recommendationBeats,
        () => beatsFromOpeningRecommendation(summary, title, protagonistName),
      ),
      storyPhase: "opening",
      longLineChanges: selectedOption?.longLineChanges ?? [],
      outlineConfirmed: false,
      createdAt: now,
      updatedAt: now,
    };
    nextProject.plotTree.acts.push(act);
    nextProject.status = advanceProjectStatus(nextProject.status, "outlining");
    nextProject.modifiedAt = now;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: act.id,
      beats: act.beats,
      content: `已按起步建议生成第一卷第一幕（规划 ${chapterCount} 章）。${autoCreatedArtifactNotice(autoCreated)}${!hadProtagonistDossier && !hasProtagonistDossier ? "尚未建立主角档案；请在生成正文前到“角色档案”创建或确认一名标注为“主角”的角色。" : ""}`,
    };
  }

  async function saveGenreTagsAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };

    const tags = genreTagList(formData.get("genreTags"));
    nextProject.genre = tags.join("、");
    nextProject.genreCapabilityPackIds = automaticGenreCapabilityPackIds(
      nextProject.genre,
    );
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: tags.length
        ? `已保存作品标签：${tags.join("、")}。`
        : "已清空作品标签；后续可随时在起步建议中重新添加。",
    };
  }

  async function createVolumeAction() {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };

    const now = new Date().toISOString();
    const nextOrder =
      Math.max(
        0,
        ...nextProject.plotTree.volumes.map((volume) => volume.order),
      ) + 1;
    const volume = createDefaultPlotTreeVolume(nextOrder);

    nextProject.plotTree.volumes.push(volume);
    nextProject.modifiedAt = now;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: `已新增${volume.title}。确认下一幕方向后，第一幕会在此卷中创建。`,
    };
  }

  async function deleteActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const nextProject = await actionStorage.loadProject(projectId);
    const act = nextProject?.plotTree.acts.find((entry) => entry.id === actId);
    if (!nextProject || !act) return { error: "要删除的幕不存在。" };

    nextProject.plotTree.acts = nextProject.plotTree.acts.filter(
      (entry) => entry.id !== actId,
    );
    if (nextProject.plotTree.storyContract.finalActId === actId) {
      nextProject.plotTree.storyContract.finalActId = undefined;
      nextProject.plotTree.storyContract.endingStatus = "active";
    }
    nextProject.chapters = nextProject.chapters.filter(
      (chapter) => chapter.plotTreeActId !== actId,
    );
    removeGeneratedActContinuity(nextProject, actId);
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: nextProject.plotTree.acts[0]?.id,
      content: `已删除${act.title}。`,
    };
  }

  async function deleteVolumeAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const volumeId = textValue(formData.get("volumeId"));
    const nextProject = await actionStorage.loadProject(projectId);
    const volume = nextProject?.plotTree.volumes.find(
      (entry) => entry.id === volumeId,
    );
    if (!nextProject || !volume) return { error: "要删除的卷不存在。" };

    const deletedActIds = new Set(
      nextProject.plotTree.acts
        .filter((act) => act.volumeId === volumeId)
        .map((act) => act.id),
    );
    nextProject.plotTree.volumes = nextProject.plotTree.volumes.filter(
      (entry) => entry.id !== volumeId,
    );
    nextProject.plotTree.acts = nextProject.plotTree.acts.filter(
      (act) => !deletedActIds.has(act.id),
    );
    if (
      nextProject.plotTree.storyContract.finalActId &&
      deletedActIds.has(nextProject.plotTree.storyContract.finalActId)
    ) {
      nextProject.plotTree.storyContract.finalActId = undefined;
      nextProject.plotTree.storyContract.endingStatus = "active";
    }
    nextProject.chapters = nextProject.chapters.filter(
      (chapter) =>
        !chapter.plotTreeActId || !deletedActIds.has(chapter.plotTreeActId),
    );
    for (const actId of deletedActIds)
      removeGeneratedActContinuity(nextProject, actId);
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: nextProject.plotTree.acts[0]?.id,
      content: `已删除${volume.title}。`,
    };
  }

  async function saveActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const title = textValue(formData.get("title"));
    const summary = textValue(formData.get("summary"));
    const chapterStart = numberValue(formData.get("chapterStart"), 1);
    const chapterEnd = numberValue(formData.get("chapterEnd"), chapterStart);
    if (!actId || !title || !summary)
      return { error: "请填写幕标题和剧情描述。" };
    if (chapterEnd < chapterStart)
      return { error: "章节范围的结束章不能小于起始章。" };

    const nextProject = await actionStorage.loadProject(projectId);
    const act = nextProject?.plotTree.acts.find((entry) => entry.id === actId);
    if (!nextProject || !act) return { error: "要编辑的幕不存在。" };
    act.title = title.slice(0, 120);
    act.summary = summary.slice(0, 5000);
    act.chapterStart = chapterStart;
    act.chapterEnd = chapterEnd;
    act.beats = beatsValue(formData.get("beats"), act.beats);
    // Once an outline has passed confirmation, ordinary metadata edits do not
    // revoke its ability to generate chapters. Authors can still run quality
    // checks again whenever they want a new report.
    act.updatedAt = new Date().toISOString();
    nextProject.modifiedAt = act.updatedAt;
    syncActChapterControlCards(nextProject, act, act.updatedAt);
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return { saved: true };
  }

  async function applyQualityRecommendationsAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const title = textValue(formData.get("title"));
    const summary = textValue(formData.get("summary"));
    const recommendedBeats = categorizedStructuralBeats(
      recommendationBeatsValue(formData.get("beats")),
    );
    if (!actId || !title || !summary)
      return { error: "AI 未返回完整的幕标题或剧情概述。" };
    if (recommendedBeats.length < 3)
      return {
        error:
          "AI 修订至少需要三个结构段，且每段类别只能是建置、触发、冲突、转折、高潮或收束。",
      };

    const nextProject = await actionStorage.loadProject(projectId);
    const currentIndex =
      nextProject?.plotTree.acts.findIndex((entry) => entry.id === actId) ?? -1;
    const act =
      currentIndex >= 0 ? nextProject?.plotTree.acts[currentIndex] : undefined;
    if (!nextProject || !act) return { error: "要按推荐修改的幕不存在。" };

    const chapterCount =
      optionChapterCount(textValue(formData.get("chapterCount"))) ??
      Math.max(1, act.chapterEnd - act.chapterStart + 1);
    const previous =
      currentIndex > 0
        ? nextProject.plotTree.acts[currentIndex - 1]
        : undefined;
    const now = new Date().toISOString();

    act.title = title.slice(0, 120);
    act.summary = summary.slice(0, 5000);
    act.beats = recommendedBeats;
    act.chapterStart = previous ? previous.chapterEnd + 1 : 1;
    act.chapterEnd = act.chapterStart + chapterCount - 1;
    // Quality recommendations refine an already reviewed outline. Preserve its
    // confirmation state so existing chapter-generation and regeneration work
    // remains available after applying the revision.
    act.updatedAt = now;

    // A changed chapter count shifts later planned acts. Preserve each later
    // act's own length while restoring a continuous, non-overlapping range.
    for (
      let index = currentIndex + 1;
      index < nextProject.plotTree.acts.length;
      index += 1
    ) {
      const preceding = nextProject.plotTree.acts[index - 1]!;
      const following = nextProject.plotTree.acts[index]!;
      const followingLength = Math.max(
        1,
        following.chapterEnd - following.chapterStart + 1,
      );
      following.chapterStart = preceding.chapterEnd + 1;
      following.chapterEnd = following.chapterStart + followingLength - 1;
      following.updatedAt = now;
    }

    for (const entry of nextProject.plotTree.acts) {
      syncActChapterControlCards(nextProject, entry, now);
    }
    nextProject.modifiedAt = now;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: act.id,
      beats: act.beats,
      content: "已按 AI 质检建议修改本幕，并重新计算章节范围。",
      revisedAct: {
        chapterEnd: act.chapterEnd,
        chapterStart: act.chapterStart,
        summary: act.summary,
        title: act.title,
      },
      saved: true,
    };
  }

  async function confirmActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const nextProject = await actionStorage.loadProject(projectId);
    const act = nextProject?.plotTree.acts.find((entry) => entry.id === actId);
    if (!nextProject || !act) return { error: "要确认的幕不存在。" };
    if (act.beats.length < 3)
      return { error: "请至少保留三个结构段后再确认本幕大纲。" };
    act.outlineConfirmed = true;
    if (
      act.id === nextProject.plotTree.storyContract.finalActId ||
      act.storyPhase === "finale"
    ) {
      nextProject.plotTree.storyContract.finalActId = act.id;
      nextProject.plotTree.storyContract.endingStatus = "finale-confirmed";
    }
    nextProject.status = advanceProjectStatus(nextProject.status, "outlining");
    act.updatedAt = new Date().toISOString();
    nextProject.modifiedAt = act.updatedAt;
    const profileSync = applyConfirmedOutlineProfiles(nextProject, act.id);
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: `大纲已确认。点击“生成章节正文”后才会创建章节工作区并草拟章节节奏计划。${profileSync.characterCount ? ` 已新增 ${profileSync.characterCount} 个角色档案。` : ""}${profileSync.locationCount ? ` 已新增 ${profileSync.locationCount} 个地点档案。` : ""}`,
      saved: true,
    };
  }

  async function fineTuneActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const instruction = textValue(formData.get("instruction"));
    if (!actId || !instruction) return { error: "请写下要调整的剧情方向。" };
    const title = textValue(formData.get("title"));
    const summary = textValue(formData.get("summary"));
    const revisedBeats = categorizedStructuralBeats(
      recommendationBeatsValue(formData.get("beats")),
    );
    if (!title || !summary || revisedBeats.length < 3)
      return { error: "AI 未返回可保存的完整幕微调结果。" };
    const nextProject = await actionStorage.loadProject(projectId);
    const act = nextProject?.plotTree.acts.find((entry) => entry.id === actId);
    if (!nextProject || !act) return { error: "要微调的幕不存在。" };
    act.title = title.slice(0, 120);
    act.summary = summary.slice(0, 5000);
    act.beats = revisedBeats;
    act.updatedAt = new Date().toISOString();
    nextProject.modifiedAt = act.updatedAt;
    syncActChapterControlCards(nextProject, act, act.updatedAt);
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: act.id,
      beats: act.beats,
      content: "已按你的要求微调并保存本幕；可按需重新质检。",
      revisedAct: {
        chapterEnd: act.chapterEnd,
        chapterStart: act.chapterStart,
        summary: act.summary,
        title: act.title,
      },
      saved: true,
    };
  }

  async function saveStoryContractAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };

    const lengthMode = textValue(
      formData.get("lengthMode"),
    ) as PlotTreeStoryLengthMode;
    const endingMode = textValue(
      formData.get("endingMode"),
    ) as PlotTreeEndingMode;
    if (!(["open", "target-range"] as const).includes(lengthMode))
      return { error: "篇幅模式无效。" };
    if (
      !(["author-decides", "closed", "open", "series"] as const).includes(
        endingMode,
      )
    )
      return { error: "结局形态无效。" };
    const targetChapterMin = numberValue(formData.get("targetChapterMin"), 0);
    const targetChapterMax = numberValue(formData.get("targetChapterMax"), 0);
    if (
      lengthMode === "target-range" &&
      targetChapterMin > 0 &&
      targetChapterMax > 0 &&
      targetChapterMax < targetChapterMin
    ) {
      return { error: "目标章节上限不能小于下限。" };
    }

    const knownThreadIds = new Set(
      nextProject.narrativeThreads
        .map((thread) => thread.id)
        .filter((threadId) => !isGeneratedActProgressThread(threadId)),
    );
    const mustResolveThreadIds = idListValue(
      formData.get("mustResolveThreadIds"),
    ).filter((id) => knownThreadIds.has(id));
    const sequelThreadIds = idListValue(formData.get("sequelThreadIds")).filter(
      (id) => knownThreadIds.has(id) && !mustResolveThreadIds.includes(id),
    );
    const contract = nextProject.plotTree.storyContract;
    contract.lengthMode = lengthMode;
    contract.targetChapterMin =
      lengthMode === "target-range" && targetChapterMin > 0
        ? targetChapterMin
        : undefined;
    contract.targetChapterMax =
      lengthMode === "target-range" && targetChapterMax > 0
        ? targetChapterMax
        : undefined;
    contract.endingMode = endingMode;
    contract.mainOutcome = textValue(formData.get("mainOutcome")).slice(
      0,
      2000,
    );
    contract.protagonistDestination = textValue(
      formData.get("protagonistDestination"),
    ).slice(0, 2000);
    contract.mustResolveThreadIds = mustResolveThreadIds;
    contract.sequelThreadIds = sequelThreadIds;
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: "故事目标已保存；后续剧情推荐会按篇幅预算和终局承诺生成。",
      saved: true,
    };
  }

  async function acceptActStoryFactsAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };

    const actId = textValue(formData.get("actId"));
    const commitIds = idListValue(formData.get("commitIds"));
    if (!actId || commitIds.length === 0)
      return { error: "没有可接收的本幕连续性事实。" };

    const commits = nextProject.storySystem.commits.filter(
      (commit) =>
        commitIds.includes(commit.id) &&
        commit.actId === actId &&
        commit.status === "proposed",
    );
    if (commits.length === 0)
      return { error: "这些事实已被处理或不属于当前幕。" };
    if (commits.some((commit) => commit.review.status === "blocked")) {
      return { error: "本幕存在阻断性连续性问题，请先在连续性工作台处理。" };
    }

    const acceptedAt = new Date().toISOString();
    for (const commit of commits) {
      acceptStoryFactCommit(nextProject, commit.id, acceptedAt);
    }
    nextProject.modifiedAt = acceptedAt;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: `已接收并同步 ${commits.length} 条本幕事实：叙事线、当前状态、长期记忆与检索索引已更新。`,
      saved: true,
    };
  }

  async function retryStoryFactProjectionsAction() {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };
    const now = new Date().toISOString();
    const count = synchronizeAcceptedStoryFactProjections(nextProject, now);
    nextProject.modifiedAt = now;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: `已重试 ${count} 条已接收事实的当前状态、长期记忆与检索索引同步。`,
      saved: true,
    };
  }

  async function markStoryCompletedAction() {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    const finalActId = nextProject?.plotTree.storyContract.finalActId;
    const finalAct = finalActId
      ? nextProject?.plotTree.acts.find((act) => act.id === finalActId)
      : undefined;
    if (!nextProject || !finalAct) return { error: "请先确认一幕为终幕。" };
    if (!finalAct.outlineConfirmed) return { error: "请先确认终幕大纲。" };
    if (finalAct.proseGeneration?.status !== "complete")
      return { error: "请先完成终幕章节正文，再标记全书完结。" };

    nextProject.plotTree.storyContract.endingStatus = "completed";
    nextProject.status = "completed";
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: "全书已标记完结；如需继续创作，可重新开启故事。",
      saved: true,
    };
  }

  async function reopenStoryAction() {
    "use server";
    const actionStorage = getStorage();
    const nextProject = await actionStorage.loadProject(projectId);
    if (!nextProject) return { error: "项目不存在。" };
    nextProject.plotTree.storyContract.finalActId = undefined;
    nextProject.plotTree.storyContract.endingStatus = "active";
    if (nextProject.status === "completed") nextProject.status = "drafting";
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      content: "故事已重新开启；请调整篇幅目标后再生成下一幕。",
      saved: true,
    };
  }

  async function generateNextActAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const recommendationId = textValue(formData.get("recommendationId"));
    const recommendationTaskId = textValue(
      formData.get("recommendationTaskId"),
    );
    if (!actId || !recommendationId || !recommendationTaskId) {
      return { error: "请先选择一条下一幕推荐。" };
    }
    const nextProject = await actionStorage.loadProject(projectId);
    const current = nextProject?.plotTree.acts.find(
      (entry) => entry.id === actId,
    );
    if (!nextProject || !current) return { error: "当前幕不存在。" };
    const storyProgress = getPlotTreeStoryProgress({
      plotTree: nextProject.plotTree,
      narrativeThreads: nextProject.narrativeThreads,
    });
    if (nextProject.status === "completed" || storyProgress.blocksNextAct) {
      return {
        error: "终幕已确认或全书已完结。请重新开启故事后再生成新的普通幕。",
      };
    }
    const continuityHealth = getPlotTreeContinuityHealth(nextProject);
    const hardContinuityIssue = continuityHealth.checks.find(
      (check) => check.severity === "blocking",
    );
    if (hardContinuityIssue) {
      return {
        error: `生成前连续性检查未通过：${hardContinuityIssue.message}`,
      };
    }
    const currentActProseChapters = nextProject.chapters.filter(
      (chapter) =>
        chapter.plotTreeActId === current.id &&
        Boolean(chapter.content?.trim()),
    );
    const currentActNeedsFactAcceptance = currentActProseChapters.some(
      (chapter) =>
        !nextProject.storySystem.commits.some(
          (commit) =>
            commit.chapterId === chapter.id && commit.status === "accepted",
        ),
    );
    if (currentActNeedsFactAcceptance) {
      return {
        error:
          "当前幕正文尚有未接收的连续性事实。请先在剧情树快捷接受事实，再重新生成推荐；否则下一幕无法可靠继承人物、动物、物品和地点状态。",
      };
    }
    if (nextProject.plotTree.storyContract.finalActId === current.id) {
      return {
        error:
          "当前幕已被规划为终幕。请确认终幕、生成正文，或重新开启故事后再继续扩展。",
      };
    }
    const now = new Date().toISOString();
    const currentIndex = nextProject.plotTree.acts.findIndex(
      (act) => act.id === current.id,
    );
    const immediateNext =
      currentIndex >= 0
        ? nextProject.plotTree.acts[currentIndex + 1]
        : undefined;
    const currentVolume = nextProject.plotTree.volumes.find(
      (volume) => volume.id === current.volumeId,
    );
    const nextEmptyVolume = [...nextProject.plotTree.volumes]
      .filter((volume) =>
        currentVolume ? volume.order > currentVolume.order : true,
      )
      .filter(
        (volume) =>
          !nextProject.plotTree.acts.some((act) => act.volumeId === volume.id),
      )
      .sort((left, right) => left.order - right.order)[0];
    // "下一幕" is relative to the current act. Deriving this from the current
    // end keeps its range continuous even when earlier acts were edited later.
    const selectedOption = nextProject.novelAgentResults
      .find((result) => result.taskId === recommendationTaskId)
      ?.options.find((option) => option.id === recommendationId);
    if (!selectedOption) {
      return { error: "所选推荐已失效，请重新生成并选择一条推荐。" };
    }
    const summary = recommendationText(selectedOption.summary);
    const title = recommendationText(selectedOption.title);
    if (!summary) {
      return { error: "所选推荐缺少有效内容，请重新生成。" };
    }
    const nextStart = current.chapterEnd + 1;
    const chapterCount =
      optionChapterCount(selectedOption.chapterCount) ??
      estimateChapterCount(title, summary);
    const storyPhase = storyPhaseForTrajectory(
      selectedOption.trajectory,
      current,
    );
    const nextAct: PlotTreeAct = immediateNext
      ? {
          ...immediateNext,
          title: titleFromRecommendation(title, summary, currentIndex + 2),
          summary: summary.slice(0, 5000),
          chapterStart: nextStart,
          chapterEnd: nextStart + chapterCount - 1,
          beats: generatedBeatsOrFallback(selectedOption.beats, () =>
            beatsFromRecommendation(summary, title, current),
          ),
          storyPhase,
          longLineChanges: selectedOption.longLineChanges ?? [],
          outlineConfirmed: false,
          updatedAt: now,
        }
      : {
          id: createId("plot_act"),
          // A newly added volume intentionally starts empty. The first
          // generated next act populates the nearest later empty volume.
          volumeId: nextEmptyVolume?.id ?? current.volumeId,
          title: titleFromRecommendation(
            title,
            summary,
            nextProject.plotTree.acts.length + 1,
          ),
          summary: summary.slice(0, 5000),
          chapterStart: nextStart,
          chapterEnd: nextStart + chapterCount - 1,
          beats: generatedBeatsOrFallback(selectedOption.beats, () =>
            beatsFromRecommendation(summary, title, current),
          ),
          storyPhase,
          longLineChanges: selectedOption.longLineChanges ?? [],
          outlineConfirmed: false,
          createdAt: now,
          updatedAt: now,
        };
    if (immediateNext && currentIndex >= 0)
      nextProject.plotTree.acts[currentIndex + 1] = nextAct;
    else nextProject.plotTree.acts.push(nextAct);
    // Changing the length of the immediate next act also changes where all
    // later planned acts start. Preserve each later act's own length while
    // keeping the entire plot tree's chapter ranges continuous.
    for (
      let index = currentIndex + 2;
      index < nextProject.plotTree.acts.length;
      index += 1
    ) {
      const previous = nextProject.plotTree.acts[index - 1]!;
      const following = nextProject.plotTree.acts[index]!;
      const followingLength = Math.max(
        1,
        following.chapterEnd - following.chapterStart + 1,
      );
      following.chapterStart = previous.chapterEnd + 1;
      following.chapterEnd = following.chapterStart + followingLength - 1;
      following.updatedAt = now;
    }
    for (const act of nextProject.plotTree.acts)
      syncActChapterControlCards(nextProject, act, now);
    if (selectedOption.trajectory === "finale") {
      nextProject.plotTree.storyContract.finalActId = nextAct.id;
      nextProject.plotTree.storyContract.endingStatus = "finale-planned";
    }
    const autoCreated = autoCreateAdoptedDirectionArtifacts(
      nextProject,
      recommendationTaskId,
      recommendationId,
    );
    nextProject.modifiedAt = now;
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      actId: nextAct.id,
      beats: nextAct.beats,
      content: `${immediateNext ? `已重新生成${titleFromRecommendation(title, summary, currentIndex + 2)}的大纲。` : "已生成下一幕大纲。"} 本幕自动规划为 ${chapterCount} 章。${selectedOption.trajectory === "finale" ? "已标记为终幕，确认大纲后将停止追加普通幕。" : ""}${autoCreatedArtifactNotice(autoCreated)}`,
    };
  }

  async function createChapterDraftsAction(formData: FormData) {
    "use server";
    const actionStorage = getStorage();
    const actId = textValue(formData.get("actId"));
    const nextProject = await actionStorage.loadProject(projectId);
    const act = nextProject?.plotTree.acts.find((entry) => entry.id === actId);
    if (!nextProject || !act) return { error: "要生成章节的幕不存在。" };
    if (!hasConfirmedPlotTreeOutline(nextProject, act))
      return { error: "请先确认本幕大纲，再生成对应章节。" };
    // Persist the legacy quality-review fallback so the next render no longer
    // depends on historical task data to keep the chapter action available.
    if (!act.outlineConfirmed) act.outlineConfirmed = true;
    const chapterCount = act.chapterEnd - act.chapterStart + 1;
    const existingActChapters = nextProject.chapters.filter(
      (chapter) => chapter.plotTreeActId === act.id,
    );
    const actChapters = existingActChapters.slice(0, chapterCount);

    while (actChapters.length < chapterCount) {
      actChapters.push({
        id: createId("chapter"),
        title: "",
        summary: "",
        plotTreeActId: act.id,
        sceneIds: [],
      });
    }

    const chapterTargets: Array<{
      chapterId: string;
      chapterNumber: number;
      sceneId: string;
    }> = [];
    for (const [index, chapter] of actChapters.entries()) {
      const existingScene = nextProject.scenes.find(
        (scene) => scene.chapterId === chapter.id,
      );
      if (existingScene) {
        if (!existingScene.richContent?.trim()) existingScene.richContent = "";
        if (!chapter.sceneIds.includes(existingScene.id))
          chapter.sceneIds.push(existingScene.id);
        chapterTargets.push({
          chapterId: chapter.id,
          chapterNumber: act.chapterStart + index,
          sceneId: existingScene.id,
        });
        continue;
      }

      const sceneId = createId("scene");
      nextProject.scenes.push({
        id: sceneId,
        title: chapter.title || `第 ${act.chapterStart + index} 章`,
        chapterId: chapter.id,
        locationId: "",
        characters: [],
        context: "",
        richContent: "",
        conflict: "",
        dialogueMode: "guided",
        dialogueScript: "",
        granularity: "chapter",
        dialogueHistory: [],
        draftCandidates: [],
        connections: [],
      });
      chapter.sceneIds = Array.from(new Set([...chapter.sceneIds, sceneId]));
      chapterTargets.push({
        chapterId: chapter.id,
        chapterNumber: act.chapterStart + index,
        sceneId,
      });
    }

    // A plot-tree range denotes the book order. Keep these chapters at that
    // exact position instead of appending them after unrelated existing work.
    const actChapterIds = new Set(actChapters.map((chapter) => chapter.id));
    const otherChapters = nextProject.chapters.filter(
      (chapter) => !actChapterIds.has(chapter.id),
    );
    const insertionIndex = Math.min(
      Math.max(0, act.chapterStart - 1),
      otherChapters.length,
    );
    nextProject.chapters = [
      ...otherChapters.slice(0, insertionIndex),
      ...actChapters,
      ...otherChapters.slice(insertionIndex),
    ];
    syncActChapterControlCards(nextProject, act, new Date().toISOString());
    draftActChapterRhythmPlans(nextProject, act, new Date().toISOString());
    nextProject.status = advanceProjectStatus(nextProject.status, "drafting");
    nextProject.modifiedAt = new Date().toISOString();
    await actionStorage.saveProject(nextProject);
    refreshPlotTree(projectId);
    return {
      chapters: chapterTargets,
      content: `已准备第 ${act.chapterStart}–${act.chapterEnd} 章，将按整幕走向逐章生成完整正文。`,
    };
  }

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      contentClassName="kv-plot-tree-stage"
      description={
        editingProjectTags
          ? "调整作品题材标签，后续起步建议与剧情推荐将据此更新。"
          : "围绕每一幕的大纲、推荐、检查与世界观更新，逐步确认故事走向。"
      }
      eyebrow={editingProjectTags ? "起步建议" : "剧情树"}
      leftRail={
        editingProjectTags ? undefined : (
          <KunProjectSidebar activeArea="plot-tree" project={sidebarProject} />
        )
      }
      title={
        editingProjectTags
          ? `${project.name} · 修改作品标签`
          : `${project.name} · 剧情树`
      }
      variant="editor"
    >
      {editingProjectTags ? (
        <section className="kv-project-genre-tags-page">
          <ProjectGenreTagsEditor
            initialTags={projectGenreTags}
            options={projectGenreTagOptions}
            projectId={project.id}
            saveGenreTagsAction={saveGenreTagsAction}
          />
        </section>
      ) : (
        <section className="kv-plot-tree-page">
          <PlotTreeWorkspace
            project={plotTreeProject}
            genreCapabilityPacks={genreCapabilityPacks}
            initialSelectedActId={
              project.plotTree.acts.some((act) => act.id === requestedActId)
                ? requestedActId
                : undefined
            }
            createFirstActAction={createFirstActAction}
            createVolumeAction={createVolumeAction}
            deleteActAction={deleteActAction}
            deleteVolumeAction={deleteVolumeAction}
            confirmActAction={confirmActAction}
            fineTuneActAction={fineTuneActAction}
            generateNextActAction={generateNextActAction}
            createChapterDraftsAction={createChapterDraftsAction}
            applyQualityRecommendationsAction={
              applyQualityRecommendationsAction
            }
            saveActAction={saveActAction}
            saveStoryContractAction={saveStoryContractAction}
            saveGenreTagsAction={saveGenreTagsAction}
            acceptActStoryFactsAction={acceptActStoryFactsAction}
            retryStoryFactProjectionsAction={retryStoryFactProjectionsAction}
            markStoryCompletedAction={markStoryCompletedAction}
            reopenStoryAction={reopenStoryAction}
          />
        </section>
      )}
    </WorkbenchShell>
  );
}
