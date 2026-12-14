export const SNOWFLAKE_STAGE_DEFINITIONS = [
  {
    id: "one_sentence",
    order: 1,
    label: "一句话",
    valueKey: "stage1OneSentence",
  },
  {
    id: "one_paragraph",
    order: 2,
    label: "概要",
    valueKey: "stage2OneParagraph",
  },
  {
    id: "characters",
    order: 3,
    label: "角色",
    valueKey: "stage3CharacterSummaries",
  },
  {
    id: "expanded_paragraphs",
    order: 4,
    label: "扩写",
    valueKey: "stage4ExpandedParagraphs",
  },
  {
    id: "character_cards",
    order: 5,
    label: "详情卡",
    valueKey: "stage5CharacterDetails",
  },
  {
    id: "segmented_synopsis",
    order: 6,
    label: "分段",
    valueKey: "stage6SynopsisSections",
  },
  {
    id: "scene_cards",
    order: 7,
    label: "场景",
    valueKey: "stage7SceneList",
  },
] as const;

export const SNOWFLAKE_STAGE_IDS = SNOWFLAKE_STAGE_DEFINITIONS.map(
  (stage) => stage.id,
);

export const SNOWFLAKE_STAGE_ORDERS = SNOWFLAKE_STAGE_DEFINITIONS.map(
  (stage) => stage.order,
);

export type SnowflakeStageDefinition =
  (typeof SNOWFLAKE_STAGE_DEFINITIONS)[number];
export type SnowflakeStageId = SnowflakeStageDefinition["id"];
export type SnowflakeStageOrder = SnowflakeStageDefinition["order"];
export type SnowflakeStageValueKey = SnowflakeStageDefinition["valueKey"];

export interface CharacterSummary {
  name: string;
  role: string;
  oneLine: string;
}

export interface Stage3CharacterSummary {
  id: string;
  name: string;
  role: string;
  motivation: string;
  conflict: string;
  summary: string;
  linkedCharacterId?: string;
}

export interface Stage4ExpandedParagraph {
  id: string;
  title: string;
  content: string;
  coreConflict: string;
  outcome: string;
}

export interface CharacterDetail {
  id: string;
  sourceStage3SummaryId?: string;
  linkedCharacterId?: string;
  name: string;
  role: string;
  motivation: string;
  conflict: string;
  backstory: string;
  arc: string;
}

export interface Stage6SynopsisSection {
  id: string;
  sourceStage4ParagraphId: string;
  title: string;
  summary: string;
  beats: string[];
  characterIds: string[];
  outcome: string;
}

export interface Stage7SceneCard {
  id: string;
  sourceStage6SectionId: string;
  title: string;
  summary: string;
  characterIds: string[];
  conflict: string;
  outcome: string;
}

export type SnowflakeAdviceSource = "assistant" | "system" | "user";

export interface SnowflakeStageAdviceRecord {
  id: string;
  stageId: SnowflakeStageId;
  content: string;
  source: SnowflakeAdviceSource;
  createdAt: string;
}

export type SnowflakeGenerationBatchStatus =
  "queued" | "running" | "completed" | "failed" | "cancelled";

export type SnowflakeGenerationPreviewStatus =
  "pending" | "generating" | "completed" | "failed" | "committed";

export interface SnowflakeGenerationBatchOptions {
  includeDraftProse?: boolean;
  overwriteExisting?: boolean;
  sourceStageIds?: SnowflakeStageId[];
}

export interface SnowflakeGeneratedScenePreview {
  id: string;
  index: number;
  title: string;
  summary: string;
  sceneCard?: Stage7SceneCard;
  draftText: string;
  status: SnowflakeGenerationPreviewStatus;
  error?: string;
  committedSceneId?: string;
}

export interface SnowflakeGeneratedChapterPreview {
  id: string;
  index: number;
  title: string;
  summary: string;
  scenePreviews: SnowflakeGeneratedScenePreview[];
  draftText: string;
  status: SnowflakeGenerationPreviewStatus;
  error?: string;
  committedChapterId?: string;
}

export interface SnowflakeChapterGenerationSlot {
  chapterIndex: number;
  status: SnowflakeGenerationPreviewStatus;
  previewChapterId?: string;
  committedChapterId?: string;
  error?: string;
  updatedAt?: string;
}

export interface SnowflakeGenerationBatchResult {
  generatedChapterIds?: string[];
  generatedSceneIds?: string[];
  draftSceneIds?: string[];
  notes?: string[];
}

export interface SnowflakeGenerationBatch {
  id: string;
  status: SnowflakeGenerationBatchStatus;
  targetChapterCount: number;
  options: SnowflakeGenerationBatchOptions;
  chapterSlots: SnowflakeChapterGenerationSlot[];
  chapterPreviews: SnowflakeGeneratedChapterPreview[];
  result?: SnowflakeGenerationBatchResult;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SnowflakeData {
  currentStage: SnowflakeStageOrder;
  stage1OneSentence: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries: Stage3CharacterSummary[];
  stage4ExpandedParagraphs: Stage4ExpandedParagraph[];
  stage5CharacterDetails: CharacterDetail[];
  stage6SynopsisSections: Stage6SynopsisSection[];
  stage6FullSynopsis: string;
  stage7SceneList: Stage7SceneCard[];
  stageAdviceHistory: SnowflakeStageAdviceRecord[];
  targetChapterCount: number;
  generationBatches: SnowflakeGenerationBatch[];
}

const SNOWFLAKE_STAGE_ORDER_SET = new Set<number>(SNOWFLAKE_STAGE_ORDERS);
const SNOWFLAKE_STAGE_ID_SET = new Set<string>(SNOWFLAKE_STAGE_IDS);
const SNOWFLAKE_BATCH_STATUS_SET = new Set<string>([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
]);
const SNOWFLAKE_PREVIEW_STATUS_SET = new Set<string>([
  "pending",
  "generating",
  "completed",
  "failed",
  "committed",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function readOptionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function readIndex(value: unknown) {
  const numericValue = typeof value === "number" ? value : Number(value);
  const index = Math.trunc(numericValue);

  return Number.isFinite(index) && index >= 0 ? index : 0;
}

export function isSnowflakeStageId(value: unknown): value is SnowflakeStageId {
  return typeof value === "string" && SNOWFLAKE_STAGE_ID_SET.has(value);
}

export function normalizeSnowflakeStageOrder(
  value: unknown,
): SnowflakeStageOrder {
  const numericValue = typeof value === "number" ? value : Number(value);
  const order = Math.trunc(numericValue);

  return SNOWFLAKE_STAGE_ORDER_SET.has(order)
    ? (order as SnowflakeStageOrder)
    : 1;
}

export function normalizeTargetChapterCount(value: unknown): number {
  const numericValue = typeof value === "number" ? value : Number(value);
  const count = Math.trunc(numericValue);

  if (!Number.isFinite(count)) {
    return 1;
  }

  return Math.min(Math.max(count, 1), 20);
}

export function createDefaultSnowflakeData(): SnowflakeData {
  return {
    currentStage: 1,
    stage1OneSentence: "",
    stage2OneParagraph: "",
    stage3CharacterSummaries: [],
    stage4ExpandedParagraphs: [],
    stage5CharacterDetails: [],
    stage6SynopsisSections: [],
    stage6FullSynopsis: "",
    stage7SceneList: [],
    stageAdviceHistory: [],
    targetChapterCount: 1,
    generationBatches: [],
  };
}

export function normalizeSnowflakeGenerationPreviewStatus(
  value: unknown,
): SnowflakeGenerationPreviewStatus {
  const status = readString(value);

  return SNOWFLAKE_PREVIEW_STATUS_SET.has(status)
    ? (status as SnowflakeGenerationPreviewStatus)
    : "pending";
}

export function normalizeSnowflakeGeneratedScenePreview(
  input: unknown,
): SnowflakeGeneratedScenePreview | null {
  if (!isRecord(input)) {
    return null;
  }

  const id = readString(input.id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    index: readIndex(input.index),
    title: readString(input.title),
    summary: readString(input.summary),
    sceneCard: isRecord(input.sceneCard)
      ? (input.sceneCard as unknown as Stage7SceneCard)
      : undefined,
    draftText: readString(input.draftText),
    status: normalizeSnowflakeGenerationPreviewStatus(input.status),
    error: readOptionalString(input.error),
    committedSceneId: readOptionalString(input.committedSceneId),
  };
}

export function normalizeSnowflakeGeneratedChapterPreview(
  input: unknown,
): SnowflakeGeneratedChapterPreview | null {
  if (!isRecord(input)) {
    return null;
  }

  const id = readString(input.id).trim();

  if (!id) {
    return null;
  }

  return {
    id,
    index: readIndex(input.index),
    title: readString(input.title),
    summary: readString(input.summary),
    scenePreviews: Array.isArray(input.scenePreviews)
      ? input.scenePreviews
          .map((entry) => normalizeSnowflakeGeneratedScenePreview(entry))
          .filter(
            (entry): entry is SnowflakeGeneratedScenePreview => entry !== null,
          )
      : [],
    draftText: readString(input.draftText),
    status: normalizeSnowflakeGenerationPreviewStatus(input.status),
    error: readOptionalString(input.error),
    committedChapterId: readOptionalString(input.committedChapterId),
  };
}

export function normalizeSnowflakeChapterGenerationSlot(
  input: unknown,
): SnowflakeChapterGenerationSlot | null {
  if (!isRecord(input)) {
    return null;
  }

  return {
    chapterIndex: readIndex(input.chapterIndex),
    status: normalizeSnowflakeGenerationPreviewStatus(input.status),
    previewChapterId: readOptionalString(input.previewChapterId),
    committedChapterId: readOptionalString(input.committedChapterId),
    error: readOptionalString(input.error),
    updatedAt: readOptionalString(input.updatedAt),
  };
}

export function normalizeSnowflakeGenerationBatch(
  input: unknown,
): SnowflakeGenerationBatch | null {
  if (!isRecord(input)) {
    return null;
  }

  const id = readString(input.id).trim();
  const createdAt = readString(input.createdAt).trim();
  const updatedAt = readString(input.updatedAt).trim();

  if (!id || !createdAt || !updatedAt) {
    return null;
  }

  const optionsInput = isRecord(input.options) ? input.options : {};
  const resultInput = isRecord(input.result) ? input.result : null;
  const sourceStageIds = readStringArray(optionsInput.sourceStageIds).filter(
    isSnowflakeStageId,
  );
  const result = resultInput
    ? {
        generatedChapterIds: readStringArray(resultInput.generatedChapterIds),
        generatedSceneIds: readStringArray(resultInput.generatedSceneIds),
        draftSceneIds: readStringArray(resultInput.draftSceneIds),
        notes: readStringArray(resultInput.notes),
      }
    : undefined;
  const status = readString(input.status);

  return {
    id,
    status: SNOWFLAKE_BATCH_STATUS_SET.has(status)
      ? (status as SnowflakeGenerationBatchStatus)
      : "queued",
    targetChapterCount: normalizeTargetChapterCount(input.targetChapterCount),
    options: {
      includeDraftProse:
        typeof optionsInput.includeDraftProse === "boolean"
          ? optionsInput.includeDraftProse
          : undefined,
      overwriteExisting:
        typeof optionsInput.overwriteExisting === "boolean"
          ? optionsInput.overwriteExisting
          : undefined,
      sourceStageIds,
    },
    chapterSlots: Array.isArray(input.chapterSlots)
      ? input.chapterSlots
          .map((entry) => normalizeSnowflakeChapterGenerationSlot(entry))
          .filter(
            (entry): entry is SnowflakeChapterGenerationSlot => entry !== null,
          )
      : [],
    chapterPreviews: Array.isArray(input.chapterPreviews)
      ? input.chapterPreviews
          .map((entry) => normalizeSnowflakeGeneratedChapterPreview(entry))
          .filter(
            (entry): entry is SnowflakeGeneratedChapterPreview =>
              entry !== null,
          )
      : [],
    ...(result ? { result } : {}),
    error: readOptionalString(input.error),
    createdAt,
    updatedAt,
  };
}

export function normalizeSnowflakeData(input: unknown): SnowflakeData {
  const source = isRecord(input) ? input : {};

  return {
    currentStage: normalizeSnowflakeStageOrder(source.currentStage),
    stage1OneSentence: readString(source.stage1OneSentence),
    stage2OneParagraph: readString(source.stage2OneParagraph),
    stage3CharacterSummaries: Array.isArray(source.stage3CharacterSummaries)
      ? (source.stage3CharacterSummaries as Stage3CharacterSummary[])
      : [],
    stage4ExpandedParagraphs: Array.isArray(source.stage4ExpandedParagraphs)
      ? (source.stage4ExpandedParagraphs as Stage4ExpandedParagraph[])
      : [],
    stage5CharacterDetails: Array.isArray(source.stage5CharacterDetails)
      ? (source.stage5CharacterDetails as CharacterDetail[])
      : [],
    stage6SynopsisSections: Array.isArray(source.stage6SynopsisSections)
      ? (source.stage6SynopsisSections as Stage6SynopsisSection[])
      : [],
    stage6FullSynopsis: readString(source.stage6FullSynopsis),
    stage7SceneList: Array.isArray(source.stage7SceneList)
      ? (source.stage7SceneList as Stage7SceneCard[])
      : [],
    stageAdviceHistory: Array.isArray(source.stageAdviceHistory)
      ? (source.stageAdviceHistory as SnowflakeStageAdviceRecord[]).filter(
          (entry) => isSnowflakeStageId(entry.stageId),
        )
      : [],
    targetChapterCount: normalizeTargetChapterCount(source.targetChapterCount),
    generationBatches: Array.isArray(source.generationBatches)
      ? source.generationBatches
          .map((entry) => normalizeSnowflakeGenerationBatch(entry))
          .filter((entry): entry is SnowflakeGenerationBatch => entry !== null)
      : [],
  };
}
