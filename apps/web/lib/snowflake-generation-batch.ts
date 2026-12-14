import { createId } from "@kaminoval/common";
import {
  normalizeTargetChapterCount,
  resolveActiveWritingGuidance,
  type Chapter,
  type ProjectData,
  type Scene,
  type SceneCharacter,
  type SnowflakeGeneratedChapterPreview,
  type SnowflakeGeneratedScenePreview,
  type SnowflakeGenerationBatch,
  type Stage6SynopsisSection,
  type Stage7SceneCard,
} from "@kaminoval/domain";

interface BuildSnowflakeGenerationBatchPreviewOptions {
  createIdFn?: (prefix: string) => string;
  includeDraftProse?: boolean;
  now?: string;
}

interface SourceSceneCard extends Stage7SceneCard {
  source: "fallback" | "stage6" | "stage7";
}

interface CommitSnowflakeGenerationBatchPreviewOptions {
  batchId?: string;
  createIdFn?: (prefix: string) => string;
}

export interface CommitSnowflakeGenerationBatchPreviewResult {
  batchId: string;
  chapterIds: string[];
  sceneIds: string[];
}

function cleanText(value: string | undefined, fallback: string) {
  const normalized = value?.trim().replace(/\s+/g, " ") ?? "";

  return normalized || fallback;
}

function createFallbackSceneCard(project: ProjectData): SourceSceneCard {
  return {
    characterIds: [],
    conflict: cleanText(
      project.snowflake.stage1OneSentence,
      "核心冲突尚未填写。",
    ),
    id: "snowflake-fallback-scene",
    outcome: "等待在雪花步骤中继续细化。",
    source: "fallback",
    sourceStage6SectionId: "",
    summary: cleanText(
      project.snowflake.stage2OneParagraph || project.description,
      "先补充雪花概要，再生成更完整的章节预览。",
    ),
    title: cleanText(project.name, "未命名故事"),
  };
}

function sceneCardFromStage6(section: Stage6SynopsisSection): SourceSceneCard {
  return {
    characterIds: section.characterIds,
    conflict: section.beats[0] ?? section.summary,
    id: `preview-card-${section.id}`,
    outcome: section.outcome,
    source: "stage6",
    sourceStage6SectionId: section.id,
    summary: section.summary,
    title: section.title,
  };
}

function resolveSourceSceneCards(project: ProjectData): SourceSceneCard[] {
  if (project.snowflake.stage7SceneList.length > 0) {
    return project.snowflake.stage7SceneList.map((card) => ({
      ...card,
      source: "stage7",
    }));
  }

  if (project.snowflake.stage6SynopsisSections.length > 0) {
    return project.snowflake.stage6SynopsisSections.map(sceneCardFromStage6);
  }

  return [createFallbackSceneCard(project)];
}

function sceneCardsForChapter(
  sceneCards: SourceSceneCard[],
  chapterIndex: number,
  targetChapterCount: number,
) {
  return sceneCards.filter(
    (_, index) => index % targetChapterCount === chapterIndex,
  );
}

function createSceneDraft(
  card: SourceSceneCard,
  sceneIndex: number,
  project: ProjectData,
) {
  const guidance = resolveActiveWritingGuidance(
    project.writingGuidance,
    project.writingStrategies,
    project.activeWritingStrategyId,
  );
  return [
    `场景 ${sceneIndex + 1}：${cleanText(card.title, "未命名场景")}`,
    "",
    cleanText(card.summary, "这个场景需要补充事件、人物行动和情绪转折。"),
    card.conflict ? `冲突：${card.conflict}` : "",
    card.outcome ? `落点：${card.outcome}` : "",
    "",
    `写作指引：${guidance.pacing}节奏 · ${guidance.narrativeOrder} · ${guidance.sceneSummaryBalance} · ${guidance.sceneDensity}场景密度 · ${guidance.turnDensity}转折`,
    guidance.techniques.length > 0 ? `建议技法：${guidance.techniques.join("、")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function createChapterSummary(scenePreviews: SnowflakeGeneratedScenePreview[]) {
  const summaries = scenePreviews
    .map((scene) => scene.summary)
    .filter((summary) => summary.trim())
    .slice(0, 4);

  return summaries.length > 0
    ? summaries.join(" / ")
    : "这一章等待从雪花步骤中继续细化。";
}

export function buildSnowflakeGenerationBatchPreview(
  project: ProjectData,
  options: BuildSnowflakeGenerationBatchPreviewOptions = {},
): SnowflakeGenerationBatch {
  const idFactory = options.createIdFn ?? createId;
  const now = options.now ?? new Date().toISOString();
  const targetChapterCount = normalizeTargetChapterCount(
    project.snowflake.targetChapterCount,
  );
  const sourceSceneCards = resolveSourceSceneCards(project);
  const guidance = resolveActiveWritingGuidance(
    project.writingGuidance,
    project.writingStrategies,
    project.activeWritingStrategyId,
  );
  const activeStrategy = project.writingStrategies.find(
    (strategy) => strategy.id === project.activeWritingStrategyId,
  );
  const chapterPreviews: SnowflakeGeneratedChapterPreview[] = Array.from(
    { length: targetChapterCount },
    (_, chapterIndex) => {
      const chapterSceneCards = sceneCardsForChapter(
        sourceSceneCards,
        chapterIndex,
        targetChapterCount,
      );
      const effectiveCards =
        chapterSceneCards.length > 0
          ? chapterSceneCards
          : [sourceSceneCards[chapterIndex % sourceSceneCards.length]];
      const scenePreviews: SnowflakeGeneratedScenePreview[] =
        effectiveCards.map((card, sceneIndex) => ({
          draftText:
            options.includeDraftProse === false
              ? ""
              : createSceneDraft(card, sceneIndex, project),
          id: idFactory("snowflake_scene_preview"),
          index: sceneIndex,
          sceneCard: card.source === "fallback" ? undefined : card,
          status: "completed",
          summary: cleanText(card.summary, "待补充场景摘要。"),
          title: cleanText(card.title, `场景 ${sceneIndex + 1}`),
        }));
      const title = `第 ${chapterIndex + 1} 章 · ${
        scenePreviews[0]?.title ?? cleanText(project.name, "未命名故事")
      }`;

      return {
        draftText:
          options.includeDraftProse === false
            ? ""
            : scenePreviews.map((scene) => scene.draftText).join("\n\n"),
        id: idFactory("snowflake_chapter_preview"),
        index: chapterIndex,
        scenePreviews,
        status: "completed",
        summary: createChapterSummary(scenePreviews),
        title,
      };
    },
  );

  return {
    chapterPreviews,
    chapterSlots: chapterPreviews.map((preview) => ({
      chapterIndex: preview.index,
      previewChapterId: preview.id,
      status: preview.status,
      updatedAt: now,
    })),
    createdAt: now,
    id: idFactory("snowflake_batch"),
    options: {
      includeDraftProse: options.includeDraftProse !== false,
      overwriteExisting: false,
      sourceStageIds: ["segmented_synopsis", "scene_cards"],
    },
    result: {
      notes: [
        "Generated as a preview batch. Review and commit chapters/scenes in a later step.",
        `Writing guidance prepared: ${guidance.pacing} pacing, ${guidance.narrativeOrder} order, ${guidance.sceneDensity} scene density, ${guidance.turnDensity} turns.${activeStrategy ? ` Strategy: ${activeStrategy.name}.` : " Default project guidance."}`,
      ],
    },
    status: "completed",
    targetChapterCount,
    updatedAt: now,
  };
}

function sceneCharactersFromPreview(
  preview: SnowflakeGeneratedScenePreview,
): SceneCharacter[] {
  const characterIds = preview.sceneCard?.characterIds ?? [];

  return characterIds.map((characterId) => ({
    activePeriod: "",
    characterId,
    constraints: [],
    emotionalState: "",
    goals: [],
  }));
}

function sceneFromPreview(
  preview: SnowflakeGeneratedScenePreview,
  chapterId: string,
  idFactory: (prefix: string) => string,
): Scene {
  return {
    chapterId,
    characters: sceneCharactersFromPreview(preview),
    conflict: preview.sceneCard?.conflict ?? "",
    connections: [],
    context: preview.draftText || preview.summary,
    dialogueHistory: [],
    dialogueMode: "guided",
    dialogueScript: "",
    draftCandidates: [],
    granularity: "scene",
    id: idFactory("scene"),
    locationId: "",
    richContent: preview.draftText,
    title: preview.title,
  };
}

function chapterFromPreview(
  preview: SnowflakeGeneratedChapterPreview,
  sceneIds: string[],
  idFactory: (prefix: string) => string,
): Chapter {
  return {
    id: idFactory("chapter"),
    sceneIds,
    summary: preview.summary,
    title: preview.title,
  };
}

export function commitSnowflakeGenerationBatchPreview(
  project: ProjectData,
  options: CommitSnowflakeGenerationBatchPreviewOptions = {},
): CommitSnowflakeGenerationBatchPreviewResult | null {
  const idFactory = options.createIdFn ?? createId;
  const targetBatch =
    (options.batchId
      ? project.snowflake.generationBatches.find(
          (batch) => batch.id === options.batchId,
        )
      : project.snowflake.generationBatches.at(-1)) ?? null;

  if (!targetBatch || targetBatch.chapterPreviews.length === 0) {
    return null;
  }

  const chapterIds: string[] = [];
  const sceneIds: string[] = [];
  const now = new Date().toISOString();

  targetBatch.chapterPreviews = targetBatch.chapterPreviews.map(
    (chapterPreview) => {
      if (
        chapterPreview.status === "committed" &&
        chapterPreview.committedChapterId
      ) {
        chapterIds.push(chapterPreview.committedChapterId);
        sceneIds.push(
          ...chapterPreview.scenePreviews
            .map((scenePreview) => scenePreview.committedSceneId)
            .filter((sceneId): sceneId is string => Boolean(sceneId)),
        );
        return chapterPreview;
      }

      const nextSceneIds: string[] = [];
      const scenePreviews = chapterPreview.scenePreviews.map((scenePreview) => {
        if (
          scenePreview.status === "committed" &&
          scenePreview.committedSceneId
        ) {
          nextSceneIds.push(scenePreview.committedSceneId);
          return scenePreview;
        }

        const scene = sceneFromPreview(scenePreview, "", idFactory);
        nextSceneIds.push(scene.id);
        project.scenes.push(scene);

        return {
          ...scenePreview,
          committedSceneId: scene.id,
          status: "committed" as const,
        };
      });
      const chapter = chapterFromPreview(
        chapterPreview,
        nextSceneIds,
        idFactory,
      );

      project.chapters.push(chapter);
      project.scenes = project.scenes.map((scene) =>
        nextSceneIds.includes(scene.id)
          ? { ...scene, chapterId: chapter.id }
          : scene,
      );
      chapterIds.push(chapter.id);
      sceneIds.push(...nextSceneIds);

      return {
        ...chapterPreview,
        committedChapterId: chapter.id,
        scenePreviews,
        status: "committed" as const,
      };
    },
  );
  targetBatch.chapterSlots = targetBatch.chapterPreviews.map((preview) => ({
    chapterIndex: preview.index,
    committedChapterId: preview.committedChapterId,
    previewChapterId: preview.id,
    status: preview.status,
    updatedAt: now,
  }));
  targetBatch.result = {
    ...(targetBatch.result ?? {}),
    generatedChapterIds: chapterIds,
    generatedSceneIds: sceneIds,
    notes: [
      ...(targetBatch.result?.notes ?? []),
      "Preview batch committed to project chapters and scenes.",
    ],
  };
  targetBatch.updatedAt = now;
  project.narrative.sceneOrder = [...project.narrative.sceneOrder, ...sceneIds];

  return {
    batchId: targetBatch.id,
    chapterIds,
    sceneIds,
  };
}
