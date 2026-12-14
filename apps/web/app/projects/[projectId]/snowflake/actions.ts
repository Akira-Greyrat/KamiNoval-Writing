import { notFound, redirect } from "next/navigation";

import { createId } from "@kaminoval/common";
import type {
  Character,
  CharacterDetail,
  Scene,
  Stage3CharacterSummary,
  Stage4ExpandedParagraph,
  Stage6SynopsisSection,
  Stage7SceneCard,
} from "@kaminoval/domain";
import { createDefaultSnowflakeData, normalizeTargetChapterCount } from "@kaminoval/domain";

import { generateSnowflakeStageSuggestions } from "../../../../lib/snowflake-suggestions";
import {
  buildSnowflakeGenerationBatchPreview,
  commitSnowflakeGenerationBatchPreview,
} from "../../../../lib/snowflake-generation-batch";
import { generateStage3CharacterSummaries } from "../../../../lib/stage3-character-summaries";
import { generateStage4ExpandedParagraphs } from "../../../../lib/stage4-expanded-paragraphs";
import {
  generateStage5CharacterCards,
  regenerateStage5CharacterCard,
} from "../../../../lib/stage5-character-cards";
import {
  generateStage6SegmentedSynopsis,
  regenerateStage6SynopsisSection,
} from "../../../../lib/stage6-segmented-synopsis";
import {
  generateStage7SceneCards,
  regenerateStage7SceneCard,
} from "../../../../lib/stage7-scene-cards";
import { loadEffectiveAiSettings } from "../../../../lib/effective-ai-settings";
import { getStorage } from "../../../../lib/storage";

const SNOWFLAKE_GENERATION_TIMEOUT_MS = 420_000;

function createAiRuntimeOptions(
  aiSettings: Awaited<ReturnType<typeof loadEffectiveAiSettings>>,
) {
  return {
    proxyEnabled: aiSettings.proxyEnabled,
    proxyUrl: aiSettings.proxyUrl,
    reasoningEffort: aiSettings.reasoningEffort,
    reasoningProtocol: aiSettings.reasoningProtocol,
    timeoutMs: Math.max(aiSettings.streamIdleTimeoutMs, SNOWFLAKE_GENERATION_TIMEOUT_MS),
  };
}

function parseStage(value?: string) {
  const parsed = Number(value);

  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 7) {
    return parsed as 1 | 2 | 3 | 4 | 5 | 6 | 7;
  }

  return 1 as const;
}

export function buildSnowflakePostSaveHref(input: {
  projectId: string;
  stage?: FormDataEntryValue | null;
}) {
  const projectId = input.projectId.trim();
  const stage = parseStage(
    typeof input.stage === "string" ? input.stage : undefined,
  );

  return `/projects/${encodeURIComponent(projectId)}/snowflake?stage=${stage}`;
}

function normalizeStage3SummaryEntry(
  entry: unknown,
): Stage3CharacterSummary | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;

  return {
    id:
      typeof object.id === "string" && object.id.trim().length > 0
        ? object.id.trim()
        : createId("stage3"),
    name: typeof object.name === "string" ? object.name.trim() : "",
    role: typeof object.role === "string" ? object.role.trim() : "",
    motivation:
      typeof object.motivation === "string" ? object.motivation.trim() : "",
    conflict: typeof object.conflict === "string" ? object.conflict.trim() : "",
    summary: typeof object.summary === "string" ? object.summary.trim() : "",
    linkedCharacterId:
      typeof object.linkedCharacterId === "string" &&
      object.linkedCharacterId.trim().length > 0
        ? object.linkedCharacterId.trim()
        : undefined,
  };
}

function parseStage3SummariesJson(raw: string): Stage3CharacterSummary[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Stage 3 data must be an array.");
  }

  return parsed
    .map((entry) => normalizeStage3SummaryEntry(entry))
    .filter((entry): entry is Stage3CharacterSummary => entry !== null);
}

function normalizeStage4ParagraphEntry(
  entry: unknown,
): Stage4ExpandedParagraph | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;

  return {
    id:
      typeof object.id === "string" && object.id.trim().length > 0
        ? object.id.trim()
        : createId("stage4"),
    title: typeof object.title === "string" ? object.title.trim() : "",
    content: typeof object.content === "string" ? object.content.trim() : "",
    coreConflict:
      typeof object.coreConflict === "string" ? object.coreConflict.trim() : "",
    outcome: typeof object.outcome === "string" ? object.outcome.trim() : "",
  };
}

function parseStage4ParagraphsJson(raw: string): Stage4ExpandedParagraph[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Stage 4 data must be an array.");
  }

  return parsed
    .map((entry) => normalizeStage4ParagraphEntry(entry))
    .filter((entry): entry is Stage4ExpandedParagraph => entry !== null);
}

function normalizeStage5CardEntry(entry: unknown): CharacterDetail | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;

  return {
    id:
      typeof object.id === "string" && object.id.trim().length > 0
        ? object.id.trim()
        : createId("stage5"),
    sourceStage3SummaryId:
      typeof object.sourceStage3SummaryId === "string" &&
      object.sourceStage3SummaryId.trim().length > 0
        ? object.sourceStage3SummaryId.trim()
        : undefined,
    linkedCharacterId:
      typeof object.linkedCharacterId === "string" &&
      object.linkedCharacterId.trim().length > 0
        ? object.linkedCharacterId.trim()
        : undefined,
    name: typeof object.name === "string" ? object.name.trim() : "",
    role: typeof object.role === "string" ? object.role.trim() : "",
    motivation:
      typeof object.motivation === "string" ? object.motivation.trim() : "",
    conflict: typeof object.conflict === "string" ? object.conflict.trim() : "",
    backstory:
      typeof object.backstory === "string" ? object.backstory.trim() : "",
    arc: typeof object.arc === "string" ? object.arc.trim() : "",
  };
}

function parseStage5CardsJson(raw: string): CharacterDetail[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Stage 5 data must be an array.");
  }

  return parsed
    .map((entry) => normalizeStage5CardEntry(entry))
    .filter((entry): entry is CharacterDetail => entry !== null);
}

function normalizeStage6SectionEntry(
  entry: unknown,
): Stage6SynopsisSection | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;

  return {
    id:
      typeof object.id === "string" && object.id.trim().length > 0
        ? object.id.trim()
        : createId("stage6"),
    sourceStage4ParagraphId:
      typeof object.sourceStage4ParagraphId === "string"
        ? object.sourceStage4ParagraphId.trim()
        : "",
    title: typeof object.title === "string" ? object.title.trim() : "",
    summary: typeof object.summary === "string" ? object.summary.trim() : "",
    beats: Array.isArray(object.beats)
      ? object.beats
          .filter((value): value is string => typeof value === "string")
          .map((value) => value.trim())
          .filter((value) => value.length > 0)
      : [],
    characterIds: Array.isArray(object.characterIds)
      ? object.characterIds
          .filter((value): value is string => typeof value === "string")
          .map((value) => value.trim())
          .filter((value) => value.length > 0)
      : [],
    outcome: typeof object.outcome === "string" ? object.outcome.trim() : "",
  };
}

function parseStage6SectionsJson(raw: string): Stage6SynopsisSection[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Stage 6 data must be an array.");
  }

  return parsed
    .map((entry) => normalizeStage6SectionEntry(entry))
    .filter((entry): entry is Stage6SynopsisSection => entry !== null);
}

function normalizeStage7SceneCardEntry(entry: unknown): Stage7SceneCard | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;

  return {
    id:
      typeof object.id === "string" && object.id.trim().length > 0
        ? object.id.trim()
        : createId("stage7"),
    sourceStage6SectionId:
      typeof object.sourceStage6SectionId === "string"
        ? object.sourceStage6SectionId.trim()
        : "",
    title: typeof object.title === "string" ? object.title.trim() : "",
    summary: typeof object.summary === "string" ? object.summary.trim() : "",
    characterIds: Array.isArray(object.characterIds)
      ? object.characterIds
          .filter((value): value is string => typeof value === "string")
          .map((value) => value.trim())
          .filter((value) => value.length > 0)
      : [],
    conflict: typeof object.conflict === "string" ? object.conflict.trim() : "",
    outcome: typeof object.outcome === "string" ? object.outcome.trim() : "",
  };
}

function parseStage7SceneCardsJson(raw: string): Stage7SceneCard[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Stage 7 data must be an array.");
  }

  return parsed
    .map((entry) => normalizeStage7SceneCardEntry(entry))
    .filter((entry): entry is Stage7SceneCard => entry !== null);
}

function buildStage6FullSynopsis(sections: Stage6SynopsisSection[]) {
  return sections
    .map((section, index) => {
      const beats =
        section.beats.length > 0
          ? section.beats
              .map((beat, beatIndex) => `${beatIndex + 1}. ${beat}`)
              .join("\n")
          : "";

      return [
        `第 ${index + 1} 段：${section.title || "未命名分段"}`,
        section.summary,
        beats ? `节拍：\n${beats}` : "",
        section.outcome ? `结果：${section.outcome}` : "",
      ]
        .filter((value) => value.trim().length > 0)
        .join("\n");
    })
    .filter((value) => value.trim().length > 0)
    .join("\n\n");
}

function mapStage5CardToCharacter(
  card: CharacterDetail,
  existingCharacter?: Character,
): Character {
  const personalityLines = [
    card.role ? `角色定位：${card.role}` : "",
    card.conflict ? `核心冲突：${card.conflict}` : "",
    existingCharacter?.personality ?? "",
  ].filter((value) => value.trim().length > 0);

  return {
    id:
      existingCharacter?.id ?? card.linkedCharacterId ?? createId("character"),
    name: card.name || existingCharacter?.name || "",
    appearance: existingCharacter?.appearance ?? "",
    personality: personalityLines.join("\n"),
    backstory: card.backstory || existingCharacter?.backstory || "",
    motivation: card.motivation || existingCharacter?.motivation || "",
    behaviorPatterns: existingCharacter?.behaviorPatterns ?? [],
    flavorTags: existingCharacter?.flavorTags ?? [],
    capabilities: existingCharacter?.capabilities ?? [],
    periods: existingCharacter?.periods ?? [],
    relationships: existingCharacter?.relationships ?? [],
    promptTemplate: existingCharacter?.promptTemplate,
  };
}

function createSceneCharacterReference(characterId: string) {
  return {
    characterId,
    activePeriod: "",
    emotionalState: "",
    goals: [],
    constraints: [],
  };
}

function mapStage7CardToScene(
  card: Stage7SceneCard,
  existingScene?: Scene,
): Scene {
  return {
    id: existingScene?.id ?? createId("scene"),
    title: card.title,
    locationId: existingScene?.locationId ?? "",
    characters: card.characterIds.map((characterId) =>
      createSceneCharacterReference(characterId),
    ),
    context: card.summary,
    conflict: card.conflict,
    enrichment: existingScene?.enrichment,
    dialoguePlan: existingScene?.dialoguePlan,
    dialogueMode: existingScene?.dialogueMode ?? "guided",
    dialogueScript: existingScene?.dialogueScript ?? "",
    granularity: existingScene?.granularity ?? "scene",
    dialogueHistory: existingScene?.dialogueHistory ?? [],
    draftCandidates: existingScene?.draftCandidates ?? [],
    connections: existingScene?.connections ?? [],
  };
}

export async function saveSnowflakeStageAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "");
  const stage = parseStage(String(formData.get("stage") ?? ""));
  const redirectTo = String(formData.get("redirectTo") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  if (stage === 1) {
    project.snowflake.stage1OneSentence = String(
      formData.get("stage1OneSentence") ?? "",
    ).trim();
    project.snowflake.currentStage = 1;
  }

  if (stage === 2) {
    project.snowflake.stage2OneParagraph = String(
      formData.get("stage2OneParagraph") ?? "",
    ).trim();
    project.snowflake.currentStage = 2;
  }

  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);

  if (redirectTo) {
    redirect(redirectTo);
  }
}

export async function generateSnowflakeSuggestionsAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const stage = parseStage(String(formData.get("stage") ?? ""));
    const draft = String(formData.get("draft") ?? "").trim();
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { suggestions: [], error: "Project not found." };
    }

    if (stage !== 1 && stage !== 2) {
      return {
        suggestions: [],
        error: "Suggestions are only available for Stage 1 and Stage 2.",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const result = await generateSnowflakeStageSuggestions({
      stage,
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      description: project.description,
      currentText: draft,
      stage1OneSentence:
        stage === 2
          ? project.snowflake.stage1OneSentence || draft
          : project.snowflake.stage1OneSentence,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    return { suggestions: result.suggestions };
  } catch (error) {
    return {
      suggestions: [],
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate suggestions.",
    };
  }
}

export async function saveSnowflakeTargetChapterCountAction(
  formData: FormData,
) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const redirectTo = buildSnowflakePostSaveHref({
    projectId,
    stage: formData.get("stage"),
  });
  const targetChapterCount = normalizeTargetChapterCount(
    formData.get("targetChapterCount"),
  );
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  project.snowflake.targetChapterCount = targetChapterCount;
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);

  redirect(redirectTo);
}

export async function saveSnowflakeGenerationStrategyAction(
  formData: FormData,
) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const strategyId = String(formData.get("strategyId") ?? "").trim();
  const redirectTo = buildSnowflakePostSaveHref({
    projectId,
    stage: formData.get("stage"),
  });
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }
  if (strategyId && !project.writingStrategies.some((item) => item.id === strategyId)) {
    notFound();
  }

  project.activeWritingStrategyId = strategyId || undefined;
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);
  redirect(redirectTo);
}

export async function createSnowflakeGenerationBatchAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const redirectTo = buildSnowflakePostSaveHref({
    projectId,
    stage: formData.get("stage"),
  });
  const includeDraftProse = formData.get("includeDraftProse") !== "0";
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const batch = buildSnowflakeGenerationBatchPreview(project, {
    includeDraftProse,
  });

  project.snowflake.generationBatches = [
    ...project.snowflake.generationBatches,
    batch,
  ].slice(-12);
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);

  redirect(`${redirectTo}&batch=${encodeURIComponent(batch.id)}`);
}

export async function commitSnowflakeGenerationBatchAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const batchId = String(formData.get("batchId") ?? "").trim();
  const redirectTo = buildSnowflakePostSaveHref({
    projectId,
    stage: formData.get("stage"),
  });
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const result = commitSnowflakeGenerationBatchPreview(project, {
    batchId: batchId || undefined,
  });

  if (result) {
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);
    redirect(
      `${redirectTo}&batch=${encodeURIComponent(result.batchId)}&committed=1`,
    );
  }

  redirect(redirectTo);
}

export async function generateStage3Action(projectId: string) {
  "use server";

  try {
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { summaries: [], error: "Project not found." };
    }

    if (
      !project.snowflake.stage1OneSentence.trim() ||
      !project.snowflake.stage2OneParagraph.trim()
    ) {
      return {
        summaries: project.snowflake.stage3CharacterSummaries,
        error: "Please complete Stage 1 and Stage 2 before generating Stage 3.",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const summaries = await generateStage3CharacterSummaries({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage1OneSentence: project.snowflake.stage1OneSentence,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    project.snowflake.stage3CharacterSummaries = summaries;
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      3,
    ) as 3 | 4 | 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { summaries };
  } catch (error) {
    return {
      summaries: [],
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate Stage 3 character summaries.",
    };
  }
}

export async function saveStage3Action(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const summaries = parseStage3SummariesJson(
      String(formData.get("summaries") ?? "[]"),
    );
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { summaries: [], error: "Project not found." };
    }

    project.snowflake.stage3CharacterSummaries = summaries;
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      3,
    ) as 3 | 4 | 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return {
      summaries: project.snowflake.stage3CharacterSummaries,
      saved: true,
    };
  } catch (error) {
    return {
      summaries: [],
      error: error instanceof Error ? error.message : "Failed to save Stage 3.",
    };
  }
}

export async function importStage3Action(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const summaries = parseStage3SummariesJson(
      String(formData.get("summaries") ?? "[]"),
    );
    const selectedIds = JSON.parse(
      String(formData.get("selectedIds") ?? "[]"),
    ) as unknown;
    const selectedIdSet = new Set(
      Array.isArray(selectedIds)
        ? selectedIds.filter(
            (value): value is string => typeof value === "string",
          )
        : [],
    );

    if (selectedIdSet.size === 0) {
      return { summaries, error: "Select at least one summary to import." };
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { summaries, error: "Project not found." };
    }

    const nextSummaries = summaries.map((entry) => ({ ...entry }));
    let importedCount = 0;

    for (const summary of nextSummaries) {
      if (
        !selectedIdSet.has(summary.id) ||
        summary.linkedCharacterId ||
        !summary.name.trim()
      ) {
        continue;
      }

      const characterId = createId("character");
      project.characters.push({
        id: characterId,
        name: summary.name,
        appearance: "",
        personality: [
          summary.role && `Role: ${summary.role}`,
          summary.conflict && `Conflict: ${summary.conflict}`,
        ]
          .filter(Boolean)
          .join("\n"),
        backstory: summary.summary,
        motivation: summary.motivation,
        behaviorPatterns: [],
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      });
      summary.linkedCharacterId = characterId;
      importedCount += 1;
    }

    project.snowflake.stage3CharacterSummaries = nextSummaries;
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      3,
    ) as 3 | 4 | 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { summaries: nextSummaries, importedCount };
  } catch (error) {
    return {
      summaries: [],
      error:
        error instanceof Error
          ? error.message
          : "Failed to import Stage 3 summaries.",
    };
  }
}

export async function generateStage4Action(projectId: string) {
  "use server";

  try {
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { paragraphs: [], error: "Project not found." };
    }

    if (!project.snowflake.stage2OneParagraph.trim()) {
      return {
        paragraphs: project.snowflake.stage4ExpandedParagraphs,
        error: "Please complete Stage 2 before generating Stage 4.",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const paragraphs = await generateStage4ExpandedParagraphs({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage3CharacterSummaries: project.snowflake.stage3CharacterSummaries.map(
        (entry) => ({
          name: entry.name,
          role: entry.role,
          summary: entry.summary,
        }),
      ),
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    project.snowflake.stage4ExpandedParagraphs = paragraphs;
    project.narrative.outlineParagraphs = paragraphs.map((entry) => ({
      ...entry,
    }));
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      4,
    ) as 4 | 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { paragraphs };
  } catch (error) {
    return {
      paragraphs: [],
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate Stage 4 expanded paragraphs.",
    };
  }
}

export async function saveStage4Action(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const paragraphs = parseStage4ParagraphsJson(
      String(formData.get("paragraphs") ?? "[]"),
    );
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { paragraphs: [], error: "Project not found." };
    }

    project.snowflake.stage4ExpandedParagraphs = paragraphs;
    project.narrative.outlineParagraphs = paragraphs.map((entry) => ({
      ...entry,
    }));
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      4,
    ) as 4 | 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return {
      paragraphs: project.snowflake.stage4ExpandedParagraphs,
      saved: true,
    };
  } catch (error) {
    return {
      paragraphs: [],
      error: error instanceof Error ? error.message : "Failed to save Stage 4.",
    };
  }
}

export async function generateStage5AllAction(projectId: string) {
  "use server";

  try {
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { cards: [], error: "未找到项目。" };
    }

    if (
      !project.snowflake.stage2OneParagraph.trim() ||
      project.snowflake.stage3CharacterSummaries.length === 0
    ) {
      return {
        cards: project.snowflake.stage5CharacterDetails,
        error: "请先完成第 2 阶段，并至少生成一组第 3 阶段角色摘要。",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const cards = await generateStage5CharacterCards({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage3CharacterSummaries: project.snowflake.stage3CharacterSummaries,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    project.snowflake.stage5CharacterDetails = cards;
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      5,
    ) as 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { cards };
  } catch (error) {
    return {
      cards: [],
      error: error instanceof Error ? error.message : "第 5 阶段生成失败。",
    };
  }
}

export async function regenerateStage5OneAction(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const activeCardId = String(formData.get("activeCardId") ?? "");
    const cards = parseStage5CardsJson(String(formData.get("cards") ?? "[]"));
    const currentCard =
      cards.find((entry) => entry.id === activeCardId) ?? cards[0];

    if (!currentCard) {
      return { error: "没有可重生成的角色卡。" };
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const card = await regenerateStage5CharacterCard({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      currentCard,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    return { card };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "当前角色卡重生成失败。",
    };
  }
}

export async function saveStage5Action(formData: FormData) {
  "use server";

  try {
    const projectId = String(formData.get("projectId") ?? "");
    const cards = parseStage5CardsJson(String(formData.get("cards") ?? "[]"));
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { cards: [], error: "未找到项目。" };
    }

    const nextCharacters = [...project.characters];
    const nextCards: CharacterDetail[] = [];

    for (const card of cards) {
      const stage3Summary = card.sourceStage3SummaryId
        ? project.snowflake.stage3CharacterSummaries.find(
            (entry) => entry.id === card.sourceStage3SummaryId,
          )
        : undefined;
      const linkedCharacterId =
        card.linkedCharacterId || stage3Summary?.linkedCharacterId;
      const existingCharacter = linkedCharacterId
        ? nextCharacters.find((entry) => entry.id === linkedCharacterId)
        : undefined;
      const normalizedCard: CharacterDetail = {
        ...card,
        linkedCharacterId:
          linkedCharacterId || existingCharacter?.id || createId("character"),
      };
      const nextCharacter = mapStage5CardToCharacter(
        normalizedCard,
        existingCharacter,
      );
      const existingCharacterIndex = nextCharacters.findIndex(
        (entry) => entry.id === nextCharacter.id,
      );

      if (existingCharacterIndex >= 0) {
        nextCharacters[existingCharacterIndex] = nextCharacter;
      } else {
        nextCharacters.push(nextCharacter);
      }

      nextCards.push({
        ...normalizedCard,
        linkedCharacterId: nextCharacter.id,
      });
    }

    project.characters = nextCharacters;
    project.snowflake.stage5CharacterDetails = nextCards;
    project.snowflake.stage3CharacterSummaries =
      project.snowflake.stage3CharacterSummaries.map((summary) => {
        const matchedCard = nextCards.find(
          (card) => card.sourceStage3SummaryId === summary.id,
        );

        return matchedCard
          ? { ...summary, linkedCharacterId: matchedCard.linkedCharacterId }
          : summary;
      });
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      5,
    ) as 5 | 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { cards: nextCards, saved: true };
  } catch (error) {
    return {
      cards: [],
      error: error instanceof Error ? error.message : "第 5 阶段保存失败。",
    };
  }
}

export async function generateStage6AllAction(projectId: string) {
  "use server";

  try {
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { sections: [], error: "未找到项目。" };
    }

    if (project.snowflake.stage4ExpandedParagraphs.length === 0) {
      return {
        sections: project.snowflake.stage6SynopsisSections,
        error: "请先完成第 4 阶段扩写段落。",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const sections = await generateStage6SegmentedSynopsis({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage1OneSentence: project.snowflake.stage1OneSentence,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage3CharacterSummaries: project.snowflake.stage3CharacterSummaries,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      stage5CharacterDetails: project.snowflake.stage5CharacterDetails,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    project.snowflake.stage6SynopsisSections = sections;
    project.snowflake.stage6FullSynopsis = buildStage6FullSynopsis(sections);
    project.narrative.synopsisSections = sections.map((entry) => ({
      ...entry,
    }));
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      6,
    ) as 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { sections };
  } catch (error) {
    return {
      sections: [],
      error: error instanceof Error ? error.message : "第 6 阶段生成失败。",
    };
  }
}

export async function regenerateStage6OneAction(
  projectId: string,
  formData: FormData,
) {
  "use server";

  try {
    const sections = parseStage6SectionsJson(
      String(formData.get("sections") ?? "[]"),
    );
    const activeSectionId = String(formData.get("activeSectionId") ?? "");
    const currentSection =
      sections.find((entry) => entry.id === activeSectionId) ?? sections[0];

    if (!currentSection) {
      return { error: "没有可重生成的概要分段。" };
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const currentStage4Paragraph =
      project.snowflake.stage4ExpandedParagraphs.find(
        (entry) => entry.id === currentSection.sourceStage4ParagraphId,
      ) ?? project.snowflake.stage4ExpandedParagraphs[0];

    if (!currentStage4Paragraph) {
      return { error: "缺少第 4 阶段扩写段落，无法重生成当前分段。" };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const section = await regenerateStage6SynopsisSection({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage1OneSentence: project.snowflake.stage1OneSentence,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage3CharacterSummaries: project.snowflake.stage3CharacterSummaries,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      stage5CharacterDetails: project.snowflake.stage5CharacterDetails,
      currentStage4Paragraph,
      currentSection,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    return { section };
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "当前概要分段重生成失败。",
    };
  }
}

export async function saveStage6Action(projectId: string, formData: FormData) {
  "use server";

  try {
    const sections = parseStage6SectionsJson(
      String(formData.get("sections") ?? "[]"),
    );
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { sections: [], error: "未找到项目。" };
    }

    project.snowflake.stage6SynopsisSections = sections;
    project.snowflake.stage6FullSynopsis = buildStage6FullSynopsis(sections);
    project.narrative.synopsisSections = sections.map((entry) => ({
      ...entry,
    }));
    project.snowflake.currentStage = Math.max(
      project.snowflake.currentStage,
      6,
    ) as 6 | 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { sections: project.snowflake.stage6SynopsisSections, saved: true };
  } catch (error) {
    return {
      sections: [],
      error: error instanceof Error ? error.message : "第 6 阶段保存失败。",
    };
  }
}

export async function generateStage7AllAction(projectId: string) {
  "use server";

  try {
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { cards: [], error: "未找到项目。" };
    }

    if (project.snowflake.stage6SynopsisSections.length === 0) {
      return {
        cards: project.snowflake.stage7SceneList,
        error: "请先完成第 6 阶段分段概要。",
      };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const cards = await generateStage7SceneCards({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      stage5CharacterDetails: project.snowflake.stage5CharacterDetails,
      stage6SynopsisSections: project.snowflake.stage6SynopsisSections,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    project.snowflake.stage7SceneList = cards;
    project.snowflake.currentStage = 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { cards };
  } catch (error) {
    return {
      cards: [],
      error: error instanceof Error ? error.message : "第 7 阶段生成失败。",
    };
  }
}

export async function regenerateStage7OneAction(
  projectId: string,
  formData: FormData,
) {
  "use server";

  try {
    const cards = parseStage7SceneCardsJson(
      String(formData.get("cards") ?? "[]"),
    );
    const activeCardId = String(formData.get("activeCardId") ?? "");
    const currentCard =
      cards.find((entry) => entry.id === activeCardId) ?? cards[0];

    if (!currentCard) {
      return { error: "没有可重生成的场景卡。" };
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { error: "未找到项目。" };
    }

    const currentStage6Section =
      project.snowflake.stage6SynopsisSections.find(
        (entry) => entry.id === currentCard.sourceStage6SectionId,
      ) ?? project.snowflake.stage6SynopsisSections[0];

    if (!currentStage6Section) {
      return { error: "缺少第 6 阶段分段概要，无法重生成当前场景卡。" };
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const card = await regenerateStage7SceneCard({
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      provider: aiSettings.provider,
      model: aiSettings.model,
      ...createAiRuntimeOptions(aiSettings),
      projectName: project.name,
      genre: project.genre,
      stage2OneParagraph: project.snowflake.stage2OneParagraph,
      stage4ExpandedParagraphs: project.snowflake.stage4ExpandedParagraphs,
      stage5CharacterDetails: project.snowflake.stage5CharacterDetails,
      currentStage6Section,
      currentCard,
      temperature: aiSettings.temperature,
      maxTokens: aiSettings.maxTokens,
    });

    return { card };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "当前场景卡重生成失败。",
    };
  }
}

export async function saveStage7Action(projectId: string, formData: FormData) {
  "use server";

  try {
    const cards = parseStage7SceneCardsJson(
      String(formData.get("cards") ?? "[]"),
    );
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { cards: [], error: "未找到项目。" };
    }

    const nextScenes = cards.map((card, index) =>
      mapStage7CardToScene(card, project.scenes[index]),
    );
    const nextSceneOrder = nextScenes.map((scene) => scene.id);
    const nextLayoutPositions = Object.fromEntries(
      nextScenes
        .map((scene) => [scene.id, project.narrative.layoutPositions[scene.id]])
        .filter((entry): entry is [string, { x: number; y: number }] =>
          Boolean(entry[1]),
        ),
    );

    project.snowflake.stage7SceneList = cards;
    project.scenes = nextScenes;
    project.narrative.sceneOrder = nextSceneOrder;
    project.narrative.layoutPositions = nextLayoutPositions;
    project.narrative.connections = nextScenes.flatMap(
      (scene) => scene.connections,
    );
    project.snowflake.currentStage = 7;
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { cards: project.snowflake.stage7SceneList, saved: true };
  } catch (error) {
    return {
      cards: [],
      error: error instanceof Error ? error.message : "第 7 阶段保存失败。",
    };
  }
}

export async function finishSnowflakeCycleAction(projectId: string, formData: FormData) {
  "use server";

  try {
    const cards = parseStage7SceneCardsJson(
      String(formData.get("cards") ?? "[]"),
    );
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return { cards: [], error: "未找到项目。", reset: false };
    }

    if (cards.length > 0) {
      const nextScenes = cards.map((card, index) =>
        mapStage7CardToScene(card, project.scenes[index]),
      );
      const nextSceneOrder = nextScenes.map((scene) => scene.id);
      const nextLayoutPositions = Object.fromEntries(
        nextScenes
          .map((scene) => [scene.id, project.narrative.layoutPositions[scene.id]])
          .filter((entry): entry is [string, { x: number; y: number }] =>
            Boolean(entry[1]),
          ),
      );

      project.snowflake.stage7SceneList = cards;
      project.scenes = nextScenes;
      project.narrative.sceneOrder = nextSceneOrder;
      project.narrative.layoutPositions = nextLayoutPositions;
      project.narrative.connections = nextScenes.flatMap(
        (scene) => scene.connections,
      );
    }

    const previousBatches = project.snowflake.generationBatches;
    project.snowflake = {
      ...createDefaultSnowflakeData(),
      generationBatches: previousBatches,
    };
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return { cards: [], reset: true, saved: true };
  } catch (error) {
    return {
      cards: [],
      error: error instanceof Error ? error.message : "雪花步骤结束失败。",
      reset: false,
    };
  }
}
