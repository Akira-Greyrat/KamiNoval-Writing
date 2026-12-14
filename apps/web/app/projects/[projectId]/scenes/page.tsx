import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createId } from "@kaminoval/common";
import {
  SCENE_SUMMARY_BALANCE_OPTIONS,
  TURN_DENSITY_OPTIONS,
  WRITING_PACING_OPTIONS,
  WRITING_TECHNIQUE_OPTIONS,
  syncChapterContentFromScenes,
  type DialoguePlan,
  type Scene,
  type SceneEnrichment,
} from "@kaminoval/domain";
import {
  GlassPanel,
  ParchmentCard,
  ProgressRail,
  SectionLabel,
  StoryPanel,
  WorkbenchShell,
} from "@kaminoval/ui";

import { generateStage8SceneEnrichment } from "../../../../lib/stage8-scene-enrichment";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { formatChapterDisplayTitle } from "../../../../lib/chapter-display";
import {
  buildScenesModeHref,
  normalizeScenesWorkbenchState,
} from "../../../../lib/inline-snowflake-workbench";
import {
  generateStage9DialogueCandidate,
  parseDialoguePlanJson,
  validateDialoguePlanSpeakers,
} from "../../../../lib/stage9-dialogue-planning";
import { getProjectProgressLabel } from "../../../../lib/project-summary";
import { resolveCharacterPortrait } from "../../../../lib/character-portrait";
import { advanceProjectStatus } from "../../../../lib/writing-workflow";
import { getActiveChapter } from "../../../../lib/project-sidebar";
import { getStorage } from "../../../../lib/storage";
import { loadEffectiveAiSettings } from "../../../../lib/effective-ai-settings";
import { loadWorkspaceAiSettings } from "../../../../lib/workspace-ai-settings";
import { parseWritingGuidanceOverride } from "../../../../lib/writing-guidance-form";
import { resolveSceneProseQualityReview } from "../../../../lib/scene-quality-review";
import { ImmersiveWritingForm } from "./immersive-writing-form";
import { InlineSnowflakeChapterBinding } from "./inline-snowflake-chapter-binding";
import { InlineSnowflakeProgress } from "./inline-snowflake-progress";
import { InlineSnowflakeStagePanel } from "./inline-snowflake-stage-panel";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { SceneTitleInlineEditForm } from "./scene-title-inline-edit-form";
import { ProjectOutlineCanvas } from "./project-outline-canvas";
import { WorkbenchToolrail, WorkbenchToolrailItem } from "./workbench-toolrail";
import { WritingHeaderInspectors } from "./writing-header-inspectors";
import { WritingFocusButton } from "./writing-focus-button";
import {
  finishSnowflakeCycleAction,
  generateSnowflakeSuggestionsAction,
  generateStage3Action,
  generateStage4Action,
  generateStage5AllAction,
  generateStage6AllAction,
  generateStage7AllAction,
  importStage3Action,
  regenerateStage5OneAction,
  regenerateStage6OneAction,
  regenerateStage7OneAction,
  saveSnowflakeStageAction,
  saveStage3Action,
  saveStage4Action,
  saveStage5Action,
  saveStage6Action,
  saveStage7Action,
} from "../snowflake/actions";

interface FormalScenesPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    chapter?: string;
    scene?: string;
    saved?: string;
    mode?: string;
    review?: string;
    stage?: string;
  }>;
}

const primaryLinkClassName =
  "inline-flex items-center justify-center rounded-[12px] bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500";
const secondaryLinkClassName =
  "inline-flex items-center justify-center rounded-[12px] border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-white";

const SNOWFLAKE_STAGE_LABELS: Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string> = {
  1: "一句话种子",
  2: "一段式概要",
  3: "角色摘要",
  4: "扩写段落",
  5: "角色详卡",
  6: "完整概要",
  7: "场景列表",
};

const SNOWFLAKE_STAGE_HINTS: Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string> = {
  1: "先钉住故事种子，再决定要写哪一章。",
  2: "把故事升级路线补齐，后续篇章才会更稳。",
  3: "确认本章要用到的关键角色与张力来源。",
  4: "把结构扩成可落笔的段落骨架。",
  5: "把核心角色补成长期可复用的正式档案。",
  6: "整理完整分段概要，为章节生成做准备。",
  7: "把场景卡保存进项目，然后继续进入篇章画布。",
};

const SCENE_AI_GENERATION_TIMEOUT_MS = 300_000;

function createAiRuntimeOptions(
  aiSettings: Awaited<ReturnType<typeof loadEffectiveAiSettings>>,
) {
  return {
    proxyEnabled: aiSettings.proxyEnabled,
    proxyUrl: aiSettings.proxyUrl,
    reasoningEffort: aiSettings.reasoningEffort,
    reasoningProtocol: aiSettings.reasoningProtocol,
    timeoutMs: Math.max(
      aiSettings.streamIdleTimeoutMs,
      SCENE_AI_GENERATION_TIMEOUT_MS,
    ),
  };
}

function createSceneCharacter(characterId: string) {
  return {
    characterId,
    activePeriod: "",
    emotionalState: "",
    goals: [],
    constraints: [],
  };
}

function preview(value: string) {
  const normalized = value.trim();

  if (!normalized) {
    return "\u8fd8\u6ca1\u6709\u573a\u666f\u4e0a\u4e0b\u6587\u3002";
  }

  return normalized.length > 120
    ? `${normalized.slice(0, 117)}...`
    : normalized;
}

function pickLeadingGlyph(value: string, fallback: string) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return Array.from(normalized)[0] ?? fallback;
}

function cloneDialoguePlan(plan: DialoguePlan): DialoguePlan {
  return {
    objective: plan.objective,
    pacing: plan.pacing,
    nodes: plan.nodes.map((node) => ({ ...node })),
    notes: [...plan.notes],
  };
}

async function saveSceneAction(formData: FormData) {
  "use server";

  const sceneId = String(formData.get("sceneId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();
  const context = String(formData.get("context") ?? "").trim();
  const richContent = String(formData.get("richContent") ?? "").trim();
  const conflict = String(formData.get("conflict") ?? "").trim();
  const enrichment = parseSceneEnrichment(formData);
  const characters = parseSceneCharacters(formData);
  const writingGuidance = parseWritingGuidanceOverride(formData, "scene");
  const projectId = String(formData.get("projectId") ?? "");

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return { error: "未找到项目。" };
  }

  const sceneIndex = project.scenes.findIndex((entry) => entry.id === sceneId);

  if (sceneIndex === -1) {
    return { error: "未找到场景。" };
  }

  const currentScene = project.scenes[sceneIndex];
  const now = new Date().toISOString();
  if (
    currentScene.chapterId &&
    currentScene.context.trim() &&
    currentScene.context.trim() !== context
  ) {
    project.chapterRevisionHistory.push({
      chapterId: currentScene.chapterId,
      content: currentScene.context,
      createdAt: now,
      richContent: currentScene.richContent,
      sceneId: currentScene.id,
      source: "manual-save",
      title: currentScene.title,
    });
    project.chapterRevisionHistory = project.chapterRevisionHistory.slice(-160);
  }

  project.scenes[sceneIndex] = {
    ...currentScene,
    title,
    locationId,
    context,
    richContent,
    conflict,
    enrichment,
    characters,
    writingGuidance,
  };
  if (currentScene.chapterId) {
    syncChapterContentFromScenes(project, currentScene.chapterId);
  }
  if (richContent || context || conflict) {
    project.status = advanceProjectStatus(project.status, "drafting");
  }
  project.modifiedAt = now;

  await storage.saveProject(project);

  return {
    scene: project.scenes[sceneIndex],
    saved: true,
  };
}

function createEmptySceneEnrichment(): SceneEnrichment {
  return {
    goal: "",
    obstacle: "",
    turn: "",
    outcome: "",
  };
}

function parseSceneEnrichment(formData: FormData): SceneEnrichment | undefined {
  const enrichment = {
    goal: String(formData.get("goal") ?? "").trim(),
    obstacle: String(formData.get("obstacle") ?? "").trim(),
    turn: String(formData.get("turn") ?? "").trim(),
    outcome: String(formData.get("outcome") ?? "").trim(),
  };

  if (
    !enrichment.goal &&
    !enrichment.obstacle &&
    !enrichment.turn &&
    !enrichment.outcome
  ) {
    return undefined;
  }

  return enrichment;
}

function parseSceneCharacters(formData: FormData) {
  const raw = String(formData.get("characters") ?? "[]");

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("场景角色数据无法解析。");
  }

  if (!Array.isArray(parsed)) {
    throw new Error("场景角色数据必须是数组。");
  }

  return parsed
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object",
    )
    .map((entry) => ({
      characterId:
        typeof entry.characterId === "string" ? entry.characterId.trim() : "",
      activePeriod:
        typeof entry.activePeriod === "string" ? entry.activePeriod.trim() : "",
      emotionalState:
        typeof entry.emotionalState === "string"
          ? entry.emotionalState.trim()
          : "",
      goals: Array.isArray(entry.goals)
        ? entry.goals
            .filter((value): value is string => typeof value === "string")
            .map((value) => value.trim())
            .filter((value) => value.length > 0)
        : [],
      constraints: Array.isArray(entry.constraints)
        ? entry.constraints
            .filter((value): value is string => typeof value === "string")
            .map((value) => value.trim())
            .filter((value) => value.length > 0)
        : [],
    }))
    .filter((entry) => entry.characterId.length > 0);
}

async function generateSceneEnrichmentAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const sceneId = String(formData.get("sceneId") ?? "");
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const currentScene = project.scenes.find((entry) => entry.id === sceneId);

    if (!currentScene) {
      return { error: "未找到场景。" };
    }

    const draftScene: Scene = {
      ...currentScene,
      title: String(formData.get("title") ?? "").trim(),
      locationId: String(formData.get("locationId") ?? "").trim(),
      context: String(formData.get("context") ?? "").trim(),
      conflict: String(formData.get("conflict") ?? "").trim(),
      enrichment:
        parseSceneEnrichment(formData) ?? createEmptySceneEnrichment(),
    };

    const attachedCharacterIds = new Set(
      draftScene.characters.map((entry) => entry.characterId),
    );
    const aiSettings = await loadEffectiveAiSettings(storage);
    const enrichment = await generateStage8SceneEnrichment({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      scene: draftScene,
      characters: project.characters.filter((entry) =>
        attachedCharacterIds.has(entry.id),
      ),
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    return { enrichment };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "\u751f\u6210\u7b2c 8 \u9636\u6bb5\u573a\u666f\u8865\u5f3a\u5931\u8d25\u3002",
    };
  }
}

async function generateDialogueCandidateAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const sceneId = String(formData.get("sceneId") ?? "");
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const sceneIndex = project.scenes.findIndex(
      (scene) => scene.id === sceneId,
    );

    if (sceneIndex === -1) {
      return { error: "未找到场景。" };
    }

    const scene = project.scenes[sceneIndex];
    const attachedIds = new Set(
      scene.characters.map((entry) => entry.characterId),
    );
    const aiSettings = await loadEffectiveAiSettings(storage);
    const candidate = await generateStage9DialogueCandidate({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      scene,
      characters: project.characters.filter((entry) =>
        attachedIds.has(entry.id),
      ),
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
      createId: () => createId("dialogue_candidate"),
    });

    project.scenes[sceneIndex] = {
      ...scene,
      draftCandidates: [...scene.draftCandidates, candidate],
    };
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { candidate };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "\u751f\u6210\u5bf9\u8bdd\u65b9\u6848\u5931\u8d25\u3002",
    };
  }
}

async function applyDialogueCandidateAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const sceneId = String(formData.get("sceneId") ?? "");
    const candidateId = String(formData.get("candidateId") ?? "");
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const sceneIndex = project.scenes.findIndex(
      (scene) => scene.id === sceneId,
    );

    if (sceneIndex === -1) {
      return { error: "未找到场景。" };
    }

    const scene = project.scenes[sceneIndex];
    const candidate = scene.draftCandidates.find(
      (entry) => entry.id === candidateId,
    );

    if (!candidate?.plan) {
      return { error: "未找到对话候选方案。" };
    }

    const attachedIds = scene.characters.map((entry) => entry.characterId);
    const plan = cloneDialoguePlan(
      validateDialoguePlanSpeakers(candidate.plan, attachedIds),
    );

    project.scenes[sceneIndex] = { ...scene, dialoguePlan: plan };
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { plan };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "\u5e94\u7528\u5bf9\u8bdd\u65b9\u6848\u5931\u8d25\u3002",
    };
  }
}

async function saveDialoguePlanAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const sceneId = String(formData.get("sceneId") ?? "");
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const sceneIndex = project.scenes.findIndex(
      (scene) => scene.id === sceneId,
    );

    if (sceneIndex === -1) {
      return { error: "未找到场景。" };
    }

    const scene = project.scenes[sceneIndex];
    const attachedIds = scene.characters.map((entry) => entry.characterId);
    const plan = parseDialoguePlanJson(
      String(formData.get("dialoguePlan") ?? ""),
      attachedIds,
    );
    const savedPlan = cloneDialoguePlan(plan);

    project.scenes[sceneIndex] = { ...scene, dialoguePlan: savedPlan };
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { plan: cloneDialoguePlan(savedPlan) };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "\u4fdd\u5b58\u5bf9\u8bdd\u5927\u7eb2\u5931\u8d25\u3002",
    };
  }
}

async function deleteDialogueCandidateAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const sceneId = String(formData.get("sceneId") ?? "");
    const candidateId = String(formData.get("candidateId") ?? "");
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const sceneIndex = project.scenes.findIndex(
      (scene) => scene.id === sceneId,
    );

    if (sceneIndex === -1) {
      return { error: "未找到场景。" };
    }

    const scene = project.scenes[sceneIndex];

    if (!scene.draftCandidates.some((entry) => entry.id === candidateId)) {
      return { error: "未找到对话候选方案。" };
    }

    project.scenes[sceneIndex] = {
      ...scene,
      draftCandidates: scene.draftCandidates.filter(
        (entry) => entry.id !== candidateId,
      ),
    };
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { candidateId };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "\u5220\u9664\u5bf9\u8bdd\u65b9\u6848\u5931\u8d25\u3002",
    };
  }
}

async function addSceneCharacterAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "");
  const sceneId = String(formData.get("sceneId") ?? "");
  const chapterId = String(formData.get("chapterId") ?? "").trim();
  const characterId = String(formData.get("characterId") ?? "").trim();

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const sceneIndex = project.scenes.findIndex((entry) => entry.id === sceneId);

  if (sceneIndex === -1) {
    notFound();
  }

  const currentScene = project.scenes[sceneIndex];
  const redirectBase = `/projects/${projectId}/scenes?chapter=${chapterId || currentScene.chapterId || ""}&scene=${sceneId}`;

  if (!characterId) {
    redirect(redirectBase);
  }

  const characterExists = project.characters.some(
    (entry) => entry.id === characterId,
  );

  if (!characterExists) {
    redirect(redirectBase);
  }

  const hasCharacter = currentScene.characters.some(
    (entry) => entry.characterId === characterId,
  );

  if (!hasCharacter) {
    project.scenes[sceneIndex] = {
      ...currentScene,
      characters: [
        ...currentScene.characters,
        createSceneCharacter(characterId),
      ],
    };
    project.modifiedAt = new Date().toISOString();

    await storage.saveProject(project);
  }

  redirect(`${redirectBase}&saved=1`);
}

async function removeSceneCharacterAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "");
  const sceneId = String(formData.get("sceneId") ?? "");
  const chapterId = String(formData.get("chapterId") ?? "").trim();
  const characterId = String(formData.get("characterId") ?? "").trim();

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const sceneIndex = project.scenes.findIndex((entry) => entry.id === sceneId);

  if (sceneIndex === -1) {
    notFound();
  }

  const currentScene = project.scenes[sceneIndex];

  project.scenes[sceneIndex] = {
    ...currentScene,
    characters: currentScene.characters.filter(
      (entry) => entry.characterId !== characterId,
    ),
  };
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(
    `/projects/${projectId}/scenes?chapter=${chapterId || currentScene.chapterId || ""}&scene=${sceneId}&saved=1`,
  );
}

async function updateSceneLocationAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "");
  const sceneId = String(formData.get("sceneId") ?? "");
  const chapterId = String(formData.get("chapterId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const sceneIndex = project.scenes.findIndex((entry) => entry.id === sceneId);

  if (sceneIndex === -1) {
    notFound();
  }

  const currentScene = project.scenes[sceneIndex];
  project.scenes[sceneIndex] = {
    ...currentScene,
    locationId,
  };
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(
    `/projects/${projectId}/scenes?chapter=${chapterId || currentScene.chapterId || ""}&scene=${sceneId}&saved=1`,
  );
}

export default async function FormalScenesPage({
  params,
  searchParams,
}: FormalScenesPageProps) {
  const { projectId } = await params;
  const {
    chapter: requestedChapterId,
    scene: sceneId,
    mode: requestedMode,
    review,
    stage: requestedStage,
  } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const workspaceAiSettings = await loadWorkspaceAiSettings(storage);
  const initialActiveChapter = getActiveChapter(
    project,
    requestedChapterId,
    sceneId,
  );
  const workbenchState = normalizeScenesWorkbenchState(
    {
      chapter: requestedChapterId,
      mode: requestedMode,
      stage: requestedStage,
    },
    {
      currentStage: project.snowflake.currentStage,
      defaultChapterId: initialActiveChapter?.id ?? project.chapters[0]?.id,
    },
  );
  const currentStageLabel = getProjectProgressLabel(
    project.snowflake.currentStage,
  );
  const activeChapter = getActiveChapter(
    project,
    workbenchState.chapterId,
    sceneId,
  );

  async function generateStage3BoundAction() {
    "use server";

    return generateStage3Action(project!.id);
  }

  async function generateStage4BoundAction() {
    "use server";

    return generateStage4Action(project!.id);
  }

  async function generateStage5BoundAction() {
    "use server";

    return generateStage5AllAction(project!.id);
  }

  async function generateStage6BoundAction() {
    "use server";

    return generateStage6AllAction(project!.id);
  }

  async function regenerateStage6BoundAction(formData: FormData) {
    "use server";

    return regenerateStage6OneAction(project!.id, formData);
  }

  async function saveStage6BoundAction(formData: FormData) {
    "use server";

    return saveStage6Action(project!.id, formData);
  }

  async function generateStage7BoundAction() {
    "use server";

    return generateStage7AllAction(project!.id);
  }

  async function regenerateStage7BoundAction(formData: FormData) {
    "use server";

    return regenerateStage7OneAction(project!.id, formData);
  }

  async function saveStage7BoundAction(formData: FormData) {
    "use server";

    return saveStage7Action(project!.id, formData);
  }

  async function finishSnowflakeCycleBoundAction(formData: FormData) {
    "use server";

    return finishSnowflakeCycleAction(project!.id, formData);
  }

  async function createEmptyChapterAction(formData: FormData) {
    "use server";

    const projectId = String(formData.get("projectId") ?? "").trim();
    const stage = Number(
      formData.get("stage") ?? project!.snowflake.currentStage,
    );
    const storage = getStorage();
    const nextProject = await storage.loadProject(projectId);

    if (!nextProject) {
      notFound();
    }

    const chapterIndex = nextProject.chapters.length + 1;
    const chapterId = createId("chapter");

    nextProject.chapters.push({
      id: chapterId,
      title: `第${chapterIndex}章`,
      summary: "",
      sceneIds: [],
    });
    nextProject.modifiedAt = new Date().toISOString();

    await storage.saveProject(nextProject);

    redirect(
      buildScenesModeHref({
        projectId,
        chapterId,
        mode: "snowflake",
        stage,
      }),
    );
  }

  async function createWritingDraftAction(formData: FormData) {
    "use server";

    const projectId = String(formData.get("projectId") ?? "").trim();
    const chapterId = String(formData.get("chapterId") ?? "").trim();
    const storage = getStorage();
    const nextProject = await storage.loadProject(projectId);

    if (!nextProject) {
      notFound();
    }

    const fallbackChapter = nextProject.chapters[0] ?? null;
    const targetChapter =
      nextProject.chapters.find((chapter) => chapter.id === chapterId) ??
      fallbackChapter;
    const sceneId = createId("scene");
    const chapterSceneCount = targetChapter
      ? nextProject.scenes.filter(
          (scene) => scene.chapterId === targetChapter.id,
        ).length
      : nextProject.scenes.length;

    nextProject.scenes.push({
      id: sceneId,
      title: `未命名草稿 ${chapterSceneCount + 1}`,
      chapterId: targetChapter?.id,
      locationId: "",
      characters: [],
      context: "",
      richContent: "",
      conflict: "",
      dialogueMode: "guided",
      dialogueScript: "",
      granularity: "scene",
      dialogueHistory: [],
      draftCandidates: [],
      connections: [],
    });

    if (targetChapter && !targetChapter.sceneIds.includes(sceneId)) {
      targetChapter.sceneIds.push(sceneId);
    }

    nextProject.modifiedAt = new Date().toISOString();
    await storage.saveProject(nextProject);

    redirect(
      `/projects/${projectId}/scenes?chapter=${targetChapter?.id ?? ""}&scene=${sceneId}&mode=edit`,
    );
  }

  if (
    project.scenes.length === 0 &&
    project.chapters.length === 0 &&
    workbenchState.mode === "chapter"
  ) {
    return (
      <WorkbenchShell
        className="kv-project-workbench kv-project-workbench--kun"
        description={
          "\u5f53\u96ea\u82b1\u7b2c 7 \u9636\u6bb5\u628a\u9996\u6279\u7bc7\u7ae0\u573a\u666f\u9aa8\u67b6\u540c\u6b65\u8fdb\u6b63\u6587\u540e\uff0c\u7bc7\u7ae0\u753b\u5e03\u624d\u4f1a\u5728\u8fd9\u91cc\u542f\u52a8\u3002"
        }
        eyebrow={"\u7bc7\u7ae0\u5de5\u4f5c\u53f0"}
        headerActions={[
          <Link
            key="projects"
            href="/projects"
            className={secondaryLinkClassName}
          >
            {"\u9879\u76ee\u5e93"}
          </Link>,
        ]}
        leftRail={
          <KunProjectSidebar
            activeArea="scenes"
            activeChapterId={workbenchState.chapterId}
            project={project}
          />
        }
        title={`${project.name} \u00b7 ${"\u7bc7\u7ae0"}`}
        variant="editor"
      >
        <div className="grid gap-5 relative">
          <WorkbenchToolrail>
            <details className="kv-workbench-toolrail__item" open>
              <summary
                className="kv-workbench-toolrail__icon"
                aria-label="下一步"
              >
                阶
              </summary>
              <GlassPanel className="kv-workbench-toolrail__panel">
                <SectionLabel>下一步</SectionLabel>
                <p className="mt-4 text-sm leading-7 text-slate-300">
                  请先完成雪花第 7
                  阶段，再回到这里继续打磨上下文、冲突、补强与对话规划。
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={buildScenesModeHref({
                      projectId: project.id,
                      chapterId: workbenchState.chapterId,
                      mode: "snowflake",
                      stage: 7,
                    })}
                    className={primaryLinkClassName}
                  >
                    打开第 7 阶段
                  </Link>
                </div>
              </GlassPanel>
            </details>
          </WorkbenchToolrail>

          <StoryPanel
            description={
              "\u5728\u7b2c 7 \u9636\u6bb5\u6709\u8db3\u591f\u7ed3\u6784\u540c\u6b65\u4e3a\u53ef\u7f16\u8f91\u7684\u573a\u666f\u8bb0\u5f55\u4e4b\u524d\uff0c\u8fd9\u5757\u6b63\u5f0f\u573a\u666f\u9762\u677f\u4f1a\u6682\u65f6\u4fdd\u6301\u7a7a\u767d\u3002"
            }
            title={"\u573a\u666f\u9762\u677f\u7b49\u5f85\u9aa8\u67b6"}
            variant="editor"
          >
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_320px]">
              <div className="rounded-[24px] border border-dashed border-slate-700 bg-slate-950/35 p-5">
                <SectionLabel>{"\u6b63\u5f0f\u573a\u666f"}</SectionLabel>
                <h2 className="mt-2 font-[family-name:var(--font-kv-display)] text-3xl font-medium text-slate-50">
                  {"\u8fd8\u6ca1\u6709\u6b63\u5f0f\u573a\u666f"}
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">
                  {
                    "\u8bf7\u5148\u5b8c\u6210\u96ea\u82b1\u7b2c 7 \u9636\u6bb5\uff0c\u7cfb\u7edf\u624d\u80fd\u4e3a\u6b63\u5f0f\u7f16\u8f91\u751f\u6210\u9996\u6279\u573a\u666f\u9aa8\u67b6\u3002"
                  }
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={buildScenesModeHref({
                      projectId: project.id,
                      chapterId: workbenchState.chapterId,
                      mode: "snowflake",
                      stage: 7,
                    })}
                    className={primaryLinkClassName}
                  >
                    {"\u6253\u5f00\u96ea\u82b1\u7b2c 7 \u9636\u6bb5"}
                  </Link>
                  <Link
                    href={`/projects/${project.id}`}
                    className={secondaryLinkClassName}
                  >
                    {"\u8fd4\u56de\u9879\u76ee"}
                  </Link>
                </div>
              </div>

              <ParchmentCard>
                <SectionLabel className="text-stone-500">
                  {"\u8fdb\u5ea6\u8109\u640f"}
                </SectionLabel>
                <p className="font-[family-name:var(--font-kv-display)] text-2xl font-medium text-stone-800">
                  {currentStageLabel}
                </p>
                <p className="mt-3 text-sm leading-7 text-stone-700">
                  {
                    "\u5f53\u7b2c 7 \u9636\u6bb5\u7684\u573a\u666f\u5361\u88ab\u4fdd\u5b58\u540e\uff0c\u8fd9\u91cc\u5c31\u4f1a\u6210\u4e3a\u6b63\u6587\u7684\u6b63\u5f0f\u573a\u666f\u7f16\u8f91\u8f68\u9053\u3002"
                  }
                </p>
                <ProgressRail
                  className="mt-6"
                  current={Math.min(project.snowflake.currentStage, 7)}
                  label={"\u96ea\u82b1\u8fdb\u5ea6"}
                  max={7}
                />
              </ParchmentCard>
            </div>
          </StoryPanel>
        </div>
      </WorkbenchShell>
    );
  }

  const currentChapterScenes = activeChapter
    ? project.scenes.filter((entry) => entry.chapterId === activeChapter.id)
    : project.scenes;
  const selectedScene = sceneId
    ? (currentChapterScenes.find((entry) => entry.id === sceneId) ??
      project.scenes.find((entry) => entry.id === sceneId) ??
      null)
    : null;
  const fallbackScene = currentChapterScenes[0] ?? project.scenes[0] ?? null;
  const activeScene =
    selectedScene ?? (requestedMode === "edit" ? null : fallbackScene);
  const attachedCharacterIds = new Set(
    (activeScene?.characters ?? []).map((entry) => entry.characterId),
  );
  const attachedCharacters = (activeScene?.characters ?? [])
    .map((entry) =>
      project.characters.find(
        (character) => character.id === entry.characterId,
      ),
    )
    .filter((entry): entry is (typeof project.characters)[number] =>
      Boolean(entry),
    );
  const availableCharacters = project.characters.filter(
    (entry) => !attachedCharacterIds.has(entry.id),
  );
  const activeSceneIndex = activeScene
    ? currentChapterScenes.findIndex((entry) => entry.id === activeScene.id)
    : -1;
  const previousScene =
    activeSceneIndex > 0
      ? {
          id: currentChapterScenes[activeSceneIndex - 1]!.id,
          href: `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? currentChapterScenes[activeSceneIndex - 1]!.chapterId ?? ""}&scene=${currentChapterScenes[activeSceneIndex - 1]!.id}`,
          title:
            currentChapterScenes[activeSceneIndex - 1]!.title.trim() ||
            `\u573a\u666f ${activeSceneIndex}`,
          summary: preview(currentChapterScenes[activeSceneIndex - 1]!.context),
        }
      : undefined;
  const nextScene =
    activeSceneIndex >= 0 && activeSceneIndex < currentChapterScenes.length - 1
      ? {
          id: currentChapterScenes[activeSceneIndex + 1]!.id,
          href: `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? currentChapterScenes[activeSceneIndex + 1]!.chapterId ?? ""}&scene=${currentChapterScenes[activeSceneIndex + 1]!.id}`,
          title:
            currentChapterScenes[activeSceneIndex + 1]!.title.trim() ||
            `\u573a\u666f ${activeSceneIndex + 2}`,
          summary: preview(currentChapterScenes[activeSceneIndex + 1]!.context),
        }
      : undefined;
  const activeChapterIndex = activeChapter
    ? project.chapters.findIndex((chapter) => chapter.id === activeChapter.id)
    : -1;
  const activeChapterTitle = activeChapter
    ? formatChapterDisplayTitle(
        activeChapter.title,
        activeChapterIndex >= 0 ? activeChapterIndex : 0,
      )
    : formatChapterDisplayTitle("", 0);
  const chapterCharacterIds = Array.from(
    new Set(
      currentChapterScenes.flatMap((scene) =>
        scene.characters.map((entry) => entry.characterId),
      ),
    ),
  );
  const chapterCharacters = chapterCharacterIds
    .map((characterId) =>
      project.characters.find((character) => character.id === characterId),
    )
    .filter((entry): entry is (typeof project.characters)[number] =>
      Boolean(entry),
    );
  const chapterLocationIds = Array.from(
    new Set(
      currentChapterScenes
        .map((scene) => scene.locationId?.trim())
        .filter((locationId): locationId is string => Boolean(locationId)),
    ),
  );
  const chapterLocations = chapterLocationIds
    .map((locationId) =>
      project.locations.find((location) => location.id === locationId),
    )
    .filter((entry): entry is (typeof project.locations)[number] =>
      Boolean(entry),
    );
  const libraryCharacters =
    chapterCharacters.length > 0
      ? chapterCharacters.map((character, index) => ({
          href: `/projects/${project.id}/characters?characterId=${character.id}`,
          glyph: pickLeadingGlyph(character.name, String(index + 1)),
          title: character.name.trim() || `角色 ${index + 1}`,
          meta:
            character.personality.trim() ||
            character.motivation.trim() ||
            character.appearance.trim() ||
            "章节关联角色",
        }))
      : [
          {
            href: `/projects/${project.id}/characters`,
            glyph: "主",
            title: "补入主视角",
            meta: "章节主角",
          },
          {
            href: `/projects/${project.id}/characters`,
            glyph: "对",
            title: "补入对抗角色",
            meta: "冲突来源",
          },
          {
            href: `/projects/${project.id}/characters`,
            glyph: "见",
            title: "补入观察角色",
            meta: "视角补充",
          },
        ];
  const atlasCards =
    chapterLocations.length > 0
      ? chapterLocations.slice(0, 2).map((location, index) => ({
          href: `/projects/${project.id}/locations?locationId=${location.id}`,
          title: location.name.trim() || `场地 ${index + 1}`,
          meta: location.atmosphere.trim() || "章节场地",
          summary:
            location.description.trim() ||
            "补上一个核心场地，会让这一章更像正式写作舞台。",
          secondary: index % 2 === 1,
        }))
      : [
          {
            href: `/projects/${project.id}/locations`,
            title: "补入主场地",
            meta: "章节舞台",
            summary: "先补入本章主场地，正文舞台会更完整。",
            secondary: false,
          },
          {
            href: `/projects/${project.id}/locations`,
            title: "补入转场场地",
            meta: "转场支点",
            summary: "再补一个转场节点，方便串联冲突与节奏变化。",
            secondary: true,
          },
        ];
  const chapterWorkbenchHref = buildScenesModeHref({
    projectId: project.id,
    mode: "chapter",
  });
  const snowflakeWorkbenchHref = buildScenesModeHref({
    projectId: project.id,
    chapterId: workbenchState.chapterId || activeChapter?.id,
    mode: "snowflake",
    stage: workbenchState.stage,
  });
  const currentSnowflakeStage = Math.min(
    Math.max(project.snowflake.currentStage, 1),
    7,
  ) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
  const sceneForNavigation = selectedScene ?? fallbackScene;
  const sceneEditHref = sceneForNavigation
    ? `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? sceneForNavigation.chapterId ?? ""}&scene=${sceneForNavigation.id}&mode=edit`
    : buildScenesModeHref({
        projectId: project.id,
        chapterId: activeChapter?.id,
        mode: "chapter",
        stage: workbenchState.stage,
      });
  const activeLocation = activeScene
    ? (project.locations.find(
        (location) => location.id === activeScene.locationId,
      ) ?? null)
    : null;
  const chapterBindingItems = project.chapters.map((chapter, index) => ({
    id: chapter.id,
    title: formatChapterDisplayTitle(chapter.title, index),
    summary: chapter.summary.trim(),
    sceneCount: project.scenes.filter((scene) => scene.chapterId === chapter.id)
      .length,
  }));
  const selectedStageLabel = SNOWFLAKE_STAGE_LABELS[workbenchState.stage];
  const selectedStageHint = SNOWFLAKE_STAGE_HINTS[workbenchState.stage];
  const activeChapterSceneCount = activeChapter
    ? project.scenes.filter((scene) => scene.chapterId === activeChapter.id)
        .length
    : 0;
  const writingFormId = activeScene
    ? `kv-writing-form-${activeScene.id}`
    : "kv-writing-form";

  async function saveChapterWritingGuidanceAction(formData: FormData) {
    "use server";

    const projectId = String(formData.get("projectId") ?? "").trim();
    const chapterId = String(formData.get("chapterId") ?? "").trim();
    const storage = getStorage();
    const nextProject = await storage.loadProject(projectId);
    if (!nextProject) notFound();

    const chapter = nextProject.chapters.find(
      (entry) => entry.id === chapterId,
    );
    if (!chapter) notFound();

    chapter.writingGuidance = parseWritingGuidanceOverride(formData, "chapter");
    nextProject.modifiedAt = new Date().toISOString();
    await storage.saveProject(nextProject);
    redirect(
      `/projects/${projectId}/scenes?chapter=${chapterId}&scene=${encodeURIComponent(String(formData.get("sceneId") ?? ""))}&mode=edit`,
    );
  }

  if (
    !requestedMode ||
    (requestedMode !== "edit" &&
      requestedMode !== "chapter" &&
      requestedMode !== "snowflake")
  ) {
    const firstScene = selectedScene ?? fallbackScene;

    redirect(
      firstScene
        ? `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? firstScene.chapterId ?? ""}&scene=${firstScene.id}&mode=edit`
        : `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? ""}&mode=edit`,
    );
  }

  if (requestedMode === "edit" && sceneId && !selectedScene) {
    redirect(
      `/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? ""}&mode=edit`,
    );
  }

  if (workbenchState.mode === "preview" && requestedMode !== "edit") {
    const firstScene = currentChapterScenes[0] ?? null;

    return (
      <WorkbenchShell
        className="kv-project-workbench kv-project-workbench--chapter kv-project-workbench--writing kv-project-workbench--chapter-preview"
        contentClassName="kv-kun-writing-stage"
        description={`${activeChapterTitle} · ${currentChapterScenes.length} 个草稿`}
        headerActions={
          <div className="kv-scene-header-actions">
            {firstScene ? (
              <Link
                href={`/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? firstScene.chapterId ?? ""}&scene=${firstScene.id}&mode=edit`}
                className="kv-kun-topbar-pill"
                aria-label="编辑当前章节第一份草稿"
              >
                ✎
              </Link>
            ) : null}
            <span className="kv-kun-topbar-pill kv-kun-topbar-pill--saved">
              已保存
            </span>
          </div>
        }
        leftRail={
          <KunProjectSidebar
            activeArea="scenes"
            activeChapterId={activeChapter?.id}
            project={project}
          />
        }
        title={activeChapterTitle}
        variant="editor"
      >
        <div className="kv-chapter-preview">
          <header className="kv-chapter-preview__header">
            <div>
              <SectionLabel>章节预览</SectionLabel>
              <h1>{activeChapterTitle}</h1>
              <p>
                {activeChapter?.summary ||
                  "这一章还没有章节摘要，先从草稿或雪花结构补起。"}
              </p>
            </div>
            <form action={createWritingDraftAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <input
                type="hidden"
                name="chapterId"
                value={activeChapter?.id ?? ""}
              />
              <button type="submit">新建草稿</button>
            </form>
          </header>

          {currentChapterScenes.length > 0 ? (
            <div className="kv-chapter-preview__list">
              {currentChapterScenes.map((scene, sceneIndex) => (
                <article key={scene.id} className="kv-chapter-preview__card">
                  <div>
                    <span>{`场景 ${sceneIndex + 1}`}</span>
                    <h2>{scene.title || `scene-${sceneIndex + 1}.md`}</h2>
                    <p>
                      {preview(
                        scene.context ||
                          scene.conflict ||
                          "这份草稿还没有正文。",
                      )}
                    </p>
                  </div>
                  <Link
                    href={`/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? scene.chapterId ?? ""}&scene=${scene.id}&mode=edit`}
                    className="kv-chapter-preview__edit"
                    aria-label={`编辑 ${scene.title || `scene-${sceneIndex + 1}.md`}`}
                  >
                    ✎
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <div className="kv-chapter-preview__empty">
              <strong>这一章还没有草稿</strong>
              <p>先创建一份正文草稿，之后章节点击会优先进入这里预览。</p>
            </div>
          )}
        </div>
      </WorkbenchShell>
    );
  }

  if (requestedMode === "edit" && !selectedScene) {
    const firstScene = fallbackScene;
    const firstSceneHref = firstScene
      ? `/projects/${project.id}/scenes?chapter=${firstScene.chapterId ?? activeChapter?.id ?? ""}&scene=${firstScene.id}&mode=edit`
      : buildScenesModeHref({
          projectId: project.id,
          chapterId: activeChapter?.id,
          mode: "snowflake",
          stage: 7,
        });
    const activeChapterSceneCount = activeChapter
      ? project.scenes.filter((scene) => scene.chapterId === activeChapter.id)
          .length
      : project.scenes.length;

    return (
      <WorkbenchShell
        className="kv-project-workbench kv-project-workbench--chapter kv-project-workbench--writing kv-project-workbench--writing-start"
        contentClassName="kv-kun-writing-stage"
        description="尚未打开文件"
        headerActions={
          <div className="kv-scene-header-actions">
            <WritingFocusButton />
            <span className="kv-kun-topbar-pill kv-kun-topbar-pill--saved">
              已保存
            </span>
          </div>
        }
        leftRail={
          <KunProjectSidebar
            activeArea="scenes"
            activeChapterId={activeChapter?.id}
            project={project}
          />
        }
        title="写作台"
        variant="editor"
      >
        <div className="kv-writing-start">
          <section
            className="kv-writing-start__hero"
            aria-labelledby="kv-writing-start-title"
          >
            <span className="kv-writing-start__badge">尚未打开文件</span>
            <h1 id="kv-writing-start-title">从一张清爽的写作桌面开始。</h1>
            <p>
              草稿、资料和助手都收在当前写作空间里。先创建一份
              Markdown，再慢慢把标题、 段落和引用推出去。
            </p>
            <div className="kv-writing-start__actions">
              <form action={createWritingDraftAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input
                  type="hidden"
                  name="chapterId"
                  value={activeChapter?.id ?? ""}
                />
                <button type="submit">新建草稿</button>
              </form>
              <Link href={snowflakeWorkbenchHref}>让 AI 拟大纲</Link>
              {firstScene ? (
                <Link href={firstSceneHref}>打开第一份草稿</Link>
              ) : null}
            </div>
          </section>

          <section
            className="kv-writing-start__quick-grid"
            aria-label="写作空间操作"
          >
            <Link
              href={`/projects/${project.id}/scenes?chapter=${activeChapter?.id ?? ""}&mode=edit`}
              className="kv-writing-start__quick-card"
            >
              <span>刷新文件树</span>
              <strong>{activeChapterSceneCount} 个草稿</strong>
              <em>重新载入当前写作空间</em>
            </Link>
            <Link
              href="/settings/ai?section=projects"
              className="kv-writing-start__quick-card"
            >
              <span>切换空间</span>
              <strong>{project.name.trim() || "默认写作空间"}</strong>
              <em>在统一设置里管理项目导入导出</em>
            </Link>
          </section>

          <section
            className="kv-writing-start__space-card"
            aria-label="当前写作空间"
          >
            <div>
              <span>当前空间</span>
              <strong>{project.name.trim() || "write_workspace"}</strong>
              <p>
                {activeChapterTitle} · {activeChapterSceneCount} 个文件
              </p>
            </div>
            <Link href={chapterWorkbenchHref}>查看章节画布</Link>
          </section>
        </div>
      </WorkbenchShell>
    );
  }

  if (requestedMode === "edit") {
    const editingScene = selectedScene;

    if (!editingScene) {
      redirect(chapterWorkbenchHref);
    }

    const sceneWithQualityReview = {
      ...editingScene,
      proseQualityReview: resolveSceneProseQualityReview(project, editingScene),
    };

    return (
      <WorkbenchShell
        className="kv-project-workbench kv-project-workbench--chapter kv-project-workbench--writing"
        contentClassName="kv-kun-writing-stage"
        headerActions={
          <div className="kv-scene-header-actions">
            <WritingHeaderInspectors
              characters={attachedCharacters}
              locations={chapterLocations}
              project={project}
            />
            <WritingFocusButton />
            <span className="kv-kun-topbar-pill kv-kun-topbar-pill--saved">
              已保存
            </span>
          </div>
        }
        leftRail={
          <KunProjectSidebar
            activeArea="scenes"
            activeChapterId={activeChapter?.id}
            activeLocationId={activeScene?.locationId}
            activeSceneId={activeScene?.id}
            project={project}
          />
        }
        title={activeChapterTitle}
        titleContent={
          activeScene ? (
            <SceneTitleInlineEditForm
              chapterId={activeChapter?.id ?? activeScene.chapterId}
              projectId={project.id}
              sceneId={activeScene.id}
              title={activeChapterTitle}
            />
          ) : null
        }
        variant="editor"
        tabTitle={activeChapterTitle}
      >
        <div className="kv-writing-workspace">
          <WorkbenchToolrail className="kv-writing-workspace__tools">
            <WorkbenchToolrailItem icon="角" label="本章角色" defaultOpen>
              <SectionLabel>本章角色</SectionLabel>
              <div className="mt-4 space-y-3">
                {attachedCharacters.length > 0 ? (
                  attachedCharacters.map((character) => (
                    <Link
                      key={character.id}
                      href={`/projects/${project.id}/characters?characterId=${character.id}`}
                      className="kv-writing-resource-card"
                    >
                      <img
                        src={resolveCharacterPortrait(character)}
                        alt=""
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{character.name || "新角色"}</strong>
                        <em>
                          {preview(
                            character.motivation || character.personality,
                          )}
                        </em>
                      </span>
                    </Link>
                  ))
                ) : (
                  <p className="text-sm leading-7 text-slate-300">
                    本场景还没有挂载角色。
                  </p>
                )}
              </div>
            </WorkbenchToolrailItem>

            <WorkbenchToolrailItem icon="地" label="篇章场地">
              <SectionLabel>篇章场地</SectionLabel>
              <div className="mt-4 space-y-3">
                {chapterLocations.length > 0 ? (
                  chapterLocations.map((location) => (
                    <Link
                      key={location.id}
                      href={`/projects/${project.id}/locations?locationId=${location.id}`}
                      className="kv-writing-resource-card kv-writing-resource-card--location"
                    >
                      {location.imagePath?.trim() ? (
                        <img
                          src={location.imagePath}
                          alt=""
                          aria-hidden="true"
                        />
                      ) : (
                        <span>{pickLeadingGlyph(location.name, "地")}</span>
                      )}
                      <span>
                        <strong>{location.name || "新场地"}</strong>
                        <em>
                          {preview(location.atmosphere || location.description)}
                        </em>
                      </span>
                    </Link>
                  ))
                ) : (
                  <p className="text-sm leading-7 text-slate-300">
                    本章还没有关联场地。
                  </p>
                )}
              </div>
            </WorkbenchToolrailItem>

            <WorkbenchToolrailItem icon="纲" label="场景纲要">
              <SectionLabel>场景纲要</SectionLabel>
              <div className="kv-toolrail-form mt-4">
                <label>
                  <span>核心冲突</span>
                  <textarea
                    defaultValue={activeScene!.conflict}
                    form={writingFormId}
                    name="conflict"
                    rows={4}
                  />
                </label>
                <div className="kv-toolrail-form__grid">
                  <label>
                    <span>目标</span>
                    <textarea
                      defaultValue={activeScene!.enrichment?.goal ?? ""}
                      form={writingFormId}
                      name="goal"
                      rows={3}
                    />
                  </label>
                  <label>
                    <span>阻碍</span>
                    <textarea
                      defaultValue={activeScene!.enrichment?.obstacle ?? ""}
                      form={writingFormId}
                      name="obstacle"
                      rows={3}
                    />
                  </label>
                  <label>
                    <span>转折</span>
                    <textarea
                      defaultValue={activeScene!.enrichment?.turn ?? ""}
                      form={writingFormId}
                      name="turn"
                      rows={3}
                    />
                  </label>
                  <label>
                    <span>结果</span>
                    <textarea
                      defaultValue={activeScene!.enrichment?.outcome ?? ""}
                      form={writingFormId}
                      name="outcome"
                      rows={3}
                    />
                  </label>
                </div>
                <div className="kv-toolrail-row">
                  <div>
                    <strong>上下场景</strong>
                    <p>
                      {previousScene?.title || "开篇"} /{" "}
                      {nextScene?.title || "收束"}
                    </p>
                  </div>
                </div>
              </div>
            </WorkbenchToolrailItem>

            <WorkbenchToolrailItem icon="律" label="节奏与技法">
              <SectionLabel>写作工艺</SectionLabel>
              <div className="kv-toolrail-form mt-4">
                <div className="kv-toolrail-row">
                  <div>
                    <strong>本场景覆盖</strong>
                    <p>留在“继承项目 / 章节”即沿用默认节奏；保存场景后生效。</p>
                  </div>
                </div>
                <label>
                  <span>整体节奏</span>
                  <select
                    form={writingFormId}
                    name="scenePacing"
                    defaultValue={
                      activeScene!.writingGuidance?.pacing ?? "inherit"
                    }
                  >
                    <option value="inherit">继承项目 / 章节</option>
                    {WRITING_PACING_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>场景 / 概述比例</span>
                  <select
                    form={writingFormId}
                    name="sceneSceneSummaryBalance"
                    defaultValue={
                      activeScene!.writingGuidance?.sceneSummaryBalance ??
                      "inherit"
                    }
                  >
                    <option value="inherit">继承项目 / 章节</option>
                    {SCENE_SUMMARY_BALANCE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>转折密度</span>
                  <select
                    form={writingFormId}
                    name="sceneTurnDensity"
                    defaultValue={
                      activeScene!.writingGuidance?.turnDensity ?? "inherit"
                    }
                  >
                    <option value="inherit">继承项目 / 章节</option>
                    {TURN_DENSITY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>技法</span>
                  <select
                    form={writingFormId}
                    name="sceneTechniqueMode"
                    defaultValue={
                      activeScene!.writingGuidance?.techniques
                        ? "replace"
                        : "inherit"
                    }
                  >
                    <option value="inherit">继承项目 / 章节</option>
                    <option value="replace">使用下方勾选项</option>
                  </select>
                </label>
                <div className="kv-toolrail-form__techniques">
                  {WRITING_TECHNIQUE_OPTIONS.map((technique) => (
                    <label key={technique}>
                      <input
                        form={writingFormId}
                        type="checkbox"
                        name="sceneTechnique"
                        value={technique}
                        defaultChecked={
                          activeScene!.writingGuidance?.techniques?.includes(
                            technique,
                          ) ?? false
                        }
                      />
                      <span>{technique}</span>
                    </label>
                  ))}
                </div>
                <label>
                  <span>额外写法</span>
                  <textarea
                    form={writingFormId}
                    name="sceneCustomDirective"
                    defaultValue={
                      activeScene!.writingGuidance?.customDirective ?? ""
                    }
                    rows={3}
                    placeholder="例如：这场用短句制造窒息感，转折留在结尾。"
                  />
                </label>
              </div>

              <form
                action={saveChapterWritingGuidanceAction}
                className="kv-toolrail-form mt-6"
              >
                <input type="hidden" name="projectId" value={project.id} />
                <input
                  type="hidden"
                  name="chapterId"
                  value={activeChapter?.id ?? ""}
                />
                <input type="hidden" name="sceneId" value={activeScene!.id} />
                <div className="kv-toolrail-row">
                  <div>
                    <strong>本章覆盖</strong>
                    <p>对本章全部场景生效；场景自身设置仍优先。</p>
                  </div>
                </div>
                <label>
                  <span>整体节奏</span>
                  <select
                    name="chapterPacing"
                    defaultValue={
                      activeChapter?.writingGuidance?.pacing ?? "inherit"
                    }
                  >
                    <option value="inherit">继承项目默认</option>
                    {WRITING_PACING_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>场景 / 概述比例</span>
                  <select
                    name="chapterSceneSummaryBalance"
                    defaultValue={
                      activeChapter?.writingGuidance?.sceneSummaryBalance ??
                      "inherit"
                    }
                  >
                    <option value="inherit">继承项目默认</option>
                    {SCENE_SUMMARY_BALANCE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>转折密度</span>
                  <select
                    name="chapterTurnDensity"
                    defaultValue={
                      activeChapter?.writingGuidance?.turnDensity ?? "inherit"
                    }
                  >
                    <option value="inherit">继承项目默认</option>
                    {TURN_DENSITY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>技法</span>
                  <select
                    name="chapterTechniqueMode"
                    defaultValue={
                      activeChapter?.writingGuidance?.techniques
                        ? "replace"
                        : "inherit"
                    }
                  >
                    <option value="inherit">继承项目默认</option>
                    <option value="replace">使用下方勾选项</option>
                  </select>
                </label>
                <div className="kv-toolrail-form__techniques">
                  {WRITING_TECHNIQUE_OPTIONS.map((technique) => (
                    <label key={technique}>
                      <input
                        type="checkbox"
                        name="chapterTechnique"
                        value={technique}
                        defaultChecked={
                          activeChapter?.writingGuidance?.techniques?.includes(
                            technique,
                          ) ?? false
                        }
                      />
                      <span>{technique}</span>
                    </label>
                  ))}
                </div>
                <label>
                  <span>额外写法</span>
                  <textarea
                    name="chapterCustomDirective"
                    defaultValue={
                      activeChapter?.writingGuidance?.customDirective ?? ""
                    }
                    rows={3}
                    placeholder="例如：本章每一节都要推动一次关系变化。"
                  />
                </label>
                <button type="submit">保存本章覆盖</button>
              </form>
            </WorkbenchToolrailItem>
          </WorkbenchToolrail>

          <ImmersiveWritingForm
            assistantEndpoint={`/api/projects/${project.id}/writing-assistant`}
            assistantInitialModel={workspaceAiSettings.activeModel}
            assistantInitialProvider={workspaceAiSettings.activeProvider}
            assistantSessionEndpoint={`/api/projects/${project.id}/writing-assistant/session?scope=project`}
            key={activeScene!.id}
            charactersJson={JSON.stringify(activeScene!.characters)}
            formId={writingFormId}
            initialScene={sceneWithQualityReview}
            novelAgentEnabled={project.novelAgentSettings.enabled}
            projectId={project.id}
            reviewMode={review === "1"}
            saveAction={async (formData) => {
              "use server";

              formData.set("projectId", project.id);
              return saveSceneAction(formData);
            }}
          />
        </div>
      </WorkbenchShell>
    );
  }

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--chapter kv-project-workbench--kun"
      eyebrow="项目画布"
      headerActions={[
        <details key="source" className="kv-header-popover">
          <summary className={secondaryLinkClassName}>
            {"\u96ea\u82b1\u7ed3\u6784\u6765\u6e90"}
          </summary>
          <GlassPanel className="kv-header-popover__panel">
            <SectionLabel>Snowflake Method</SectionLabel>
            <div className="mt-4 space-y-3 text-sm leading-7 text-slate-200">
              <p>
                从一句话种子开始，逐步扩展成一段概要、角色弧线、篇章骨架，再进入正式正文。
              </p>
              <p>
                当前篇章页对应的是把雪花阶段里整理出的角色、场地与章节冲突，收束成可写作的主画布。
              </p>
              <p>
                如果你要回到结构来源继续补阶段 7，可直接进入
                <Link
                  href={buildScenesModeHref({
                    projectId: project.id,
                    chapterId: workbenchState.chapterId || activeChapter?.id,
                    mode: "snowflake",
                    stage: 7,
                  })}
                  className="ml-2 text-amber-300 underline underline-offset-4"
                >
                  雪花结构阶段
                </Link>
                。
              </p>
            </div>
          </GlassPanel>
        </details>,
      ]}
      leftRail={
        <KunProjectSidebar
          activeArea="scenes"
          activeChapterId={activeChapter?.id}
          activeLocationId={activeScene?.locationId}
          activeSceneId={activeScene?.id}
          project={project}
        />
      }
      tabTitle="项目画布"
      title={`${project.name} · 项目画布`}
      variant="editor"
    >
      <div className="grid gap-5 relative">
        <div className="kv-workbench-toolrail" aria-label="章节工具">
          {workbenchState.mode === "snowflake" ? (
            <>
              <details className="kv-workbench-toolrail__item">
                <summary
                  className="kv-workbench-toolrail__icon"
                  aria-label="阶段说明"
                >
                  阶
                </summary>
                <GlassPanel className="kv-workbench-toolrail__panel">
                  <SectionLabel>阶段说明</SectionLabel>
                  <div className="mt-4 space-y-3">
                    <div className="kv-toolrail-row">
                      <div>
                        <strong>{`第 ${workbenchState.stage} 阶段 · ${selectedStageLabel}`}</strong>
                        <p>{selectedStageHint}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-col gap-3">
                    {workbenchState.stage > 1 ? (
                      <Link
                        href={buildScenesModeHref({
                          projectId: project.id,
                          chapterId:
                            workbenchState.chapterId || activeChapter?.id,
                          mode: "snowflake",
                          stage: workbenchState.stage - 1,
                        })}
                        className={secondaryLinkClassName}
                      >
                        上一阶段
                      </Link>
                    ) : null}
                    {workbenchState.stage < 7 ? (
                      <Link
                        href={buildScenesModeHref({
                          projectId: project.id,
                          chapterId:
                            workbenchState.chapterId || activeChapter?.id,
                          mode: "snowflake",
                          stage: workbenchState.stage + 1,
                        })}
                        className={secondaryLinkClassName}
                      >
                        下一阶段
                      </Link>
                    ) : null}
                  </div>
                </GlassPanel>
              </details>

              <details className="kv-workbench-toolrail__item">
                <summary
                  className="kv-workbench-toolrail__icon"
                  aria-label="篇章详情"
                >
                  章
                </summary>
                <GlassPanel className="kv-workbench-toolrail__panel">
                  <SectionLabel>篇章详情</SectionLabel>
                  <div className="mt-4 space-y-3">
                    <div className="kv-toolrail-row">
                      <div>
                        <strong>{activeChapterTitle}</strong>
                        <p>
                          {activeChapter?.summary.trim() ||
                            "当前篇章还没有独立摘要，先从雪花阶段补结构。"}
                        </p>
                      </div>
                    </div>
                    <div className="kv-toolrail-row">
                      <div>
                        <strong>已绑定资源</strong>
                        <p>{`${chapterCharacters.length} 名角色 · ${chapterLocations.length} 个场地 · ${activeChapterSceneCount} 个场景`}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-col gap-3">
                    <a
                      href="#inline-snowflake-binding-panel"
                      className={secondaryLinkClassName}
                    >
                      绑定 / 切换篇章
                    </a>
                    <Link
                      href={chapterWorkbenchHref}
                      className={primaryLinkClassName}
                    >
                      返回篇章画布
                    </Link>
                  </div>
                </GlassPanel>
              </details>

              <details className="kv-workbench-toolrail__item">
                <summary
                  className="kv-workbench-toolrail__icon"
                  aria-label="生成入口"
                >
                  生
                </summary>
                <GlassPanel className="kv-workbench-toolrail__panel">
                  <SectionLabel>生成入口</SectionLabel>
                  <div className="mt-4 space-y-3">
                    <div className="kv-toolrail-row">
                      <div>
                        <strong>当前阶段编辑区</strong>
                        <p>
                          打开下方阶段面板，继续生成、保存或导入当前阶段内容。
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-col gap-3">
                    <a
                      href="#inline-snowflake-stage-panel"
                      className={primaryLinkClassName}
                    >
                      打开当前阶段面板
                    </a>
                    <a
                      href="#inline-snowflake-binding-panel"
                      className={secondaryLinkClassName}
                    >
                      打开篇章绑定
                    </a>
                    {workbenchState.stage === 7 ? (
                      <Link
                        href={chapterWorkbenchHref}
                        className={secondaryLinkClassName}
                      >
                        阶段已齐备，进入篇章画布
                      </Link>
                    ) : (
                      <Link
                        href={buildScenesModeHref({
                          projectId: project.id,
                          chapterId:
                            workbenchState.chapterId || activeChapter?.id,
                          mode: "snowflake",
                          stage: Math.min(workbenchState.stage + 1, 7),
                        })}
                        className={secondaryLinkClassName}
                      >
                        完成后前往下一阶段
                      </Link>
                    )}
                  </div>
                </GlassPanel>
              </details>
            </>
          ) : null}
        </div>

        <GlassPanel
          className={`kv-overview-workspace kv-hover-lift${workbenchState.mode === "snowflake" ? "" : " kv-overview-workspace--outline"}`}
        >
          <div className="kv-overview-workspace__topbar">
            <div className="kv-scenes-mode-shell">
              {workbenchState.mode === "snowflake" ? (
                <InlineSnowflakeProgress
                  currentStage={currentSnowflakeStage}
                  selectedStage={workbenchState.stage}
                  buildHref={(nextStage) =>
                    buildScenesModeHref({
                      projectId: project.id,
                      chapterId: workbenchState.chapterId || activeChapter?.id,
                      mode: "snowflake",
                      stage: nextStage,
                    })
                  }
                />
              ) : null}
            </div>
          </div>

          <div
            className={`kv-overview-workspace__stage${workbenchState.mode === "snowflake" ? "" : " kv-overview-workspace__stage--outline"}`}
          >
            {workbenchState.mode === "snowflake" ? (
              <div className="grid gap-5">
                <InlineSnowflakeStagePanel
                  id="inline-snowflake-stage-panel"
                  project={project}
                  stage={workbenchState.stage}
                  saveSnowflakeStageAction={saveSnowflakeStageAction}
                  generateSnowflakeSuggestionsAction={
                    generateSnowflakeSuggestionsAction
                  }
                  generateStage3Action={generateStage3BoundAction}
                  saveStage3Action={saveStage3Action}
                  importStage3Action={importStage3Action}
                  generateStage4Action={generateStage4BoundAction}
                  saveStage4Action={saveStage4Action}
                  generateStage5Action={generateStage5BoundAction}
                  regenerateStage5Action={regenerateStage5OneAction}
                  saveStage5Action={saveStage5Action}
                  generateStage6Action={generateStage6BoundAction}
                  regenerateStage6Action={regenerateStage6BoundAction}
                  saveStage6Action={saveStage6BoundAction}
                  generateStage7Action={generateStage7BoundAction}
                  regenerateStage7Action={regenerateStage7BoundAction}
                  saveStage7Action={saveStage7BoundAction}
                  finishSnowflakeCycleAction={finishSnowflakeCycleBoundAction}
                />

                <InlineSnowflakeChapterBinding
                  id="inline-snowflake-binding-panel"
                  projectId={project.id}
                  activeChapterId={
                    workbenchState.chapterId || activeChapter?.id
                  }
                  currentStage={workbenchState.stage}
                  chapters={chapterBindingItems}
                  createChapterAction={createEmptyChapterAction}
                  buildChapterHref={(chapterId) =>
                    buildScenesModeHref({
                      projectId: project.id,
                      chapterId,
                      mode: "snowflake",
                      stage: workbenchState.stage,
                    })
                  }
                />
              </div>
            ) : (
              <ProjectOutlineCanvas project={project} />
            )}
          </div>
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}
