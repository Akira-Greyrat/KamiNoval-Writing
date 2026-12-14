import { z } from "zod";

import {
  createDefaultSnowflakeData,
  isSnowflakeStageId,
  normalizeSnowflakeChapterGenerationSlot,
  normalizeSnowflakeGenerationBatch,
  normalizeSnowflakeGeneratedChapterPreview,
  normalizeSnowflakeGeneratedScenePreview,
  normalizeSnowflakeGenerationPreviewStatus,
  normalizeSnowflakeStageOrder,
  normalizeTargetChapterCount,
  SNOWFLAKE_STAGE_IDS,
  SNOWFLAKE_STAGE_ORDERS,
} from "../models/snowflake";

export const snowflakeStageIdSchema = z.enum(
  SNOWFLAKE_STAGE_IDS as [string, ...string[]],
) as z.ZodType<(typeof SNOWFLAKE_STAGE_IDS)[number]>;

export const snowflakeStageOrderSchema = z.preprocess(
  normalizeSnowflakeStageOrder,
  z.union(
    SNOWFLAKE_STAGE_ORDERS.map((order) => z.literal(order)) as [
      z.ZodLiteral<1>,
      z.ZodLiteral<2>,
      z.ZodLiteral<3>,
      z.ZodLiteral<4>,
      z.ZodLiteral<5>,
      z.ZodLiteral<6>,
      z.ZodLiteral<7>,
    ],
  ),
);

export const targetChapterCountSchema = z.preprocess(
  normalizeTargetChapterCount,
  z.number().int().min(1).max(20).default(1),
);

export const characterSummarySchema = z.object({
  name: z.string(),
  role: z.string(),
  oneLine: z.string(),
});

export const stage3CharacterSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: z.string(),
  motivation: z.string(),
  conflict: z.string(),
  summary: z.string(),
  linkedCharacterId: z.string().min(1).optional(),
});

export const stage4ExpandedParagraphSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  coreConflict: z.string(),
  outcome: z.string(),
});

export const characterDetailSchema = z.object({
  id: z.string().min(1),
  sourceStage3SummaryId: z.string().min(1).optional(),
  linkedCharacterId: z.string().min(1).optional(),
  name: z.string(),
  role: z.string(),
  motivation: z.string(),
  conflict: z.string(),
  backstory: z.string(),
  arc: z.string(),
});

export const stage6SynopsisSectionSchema = z.object({
  id: z.string().min(1),
  sourceStage4ParagraphId: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  beats: z.array(z.string()),
  characterIds: z.array(z.string()),
  outcome: z.string(),
});

export const stage7SceneCardSchema = z.object({
  id: z.string().min(1),
  sourceStage6SectionId: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  characterIds: z.array(z.string()),
  conflict: z.string(),
  outcome: z.string(),
});

export const snowflakeStageAdviceRecordSchema = z.object({
  id: z.string().min(1),
  stageId: snowflakeStageIdSchema,
  content: z.string(),
  source: z.enum(["assistant", "system", "user"]).default("assistant"),
  createdAt: z.string().datetime(),
});

export const snowflakeGenerationBatchStatusSchema = z
  .enum(["queued", "running", "completed", "failed", "cancelled"])
  .catch("queued");

export const snowflakeGenerationPreviewStatusSchema = z.preprocess(
  normalizeSnowflakeGenerationPreviewStatus,
  z.enum(["pending", "generating", "completed", "failed", "committed"]),
);

export const snowflakeGenerationBatchOptionsSchema = z.object({
  includeDraftProse: z.boolean().optional(),
  overwriteExisting: z.boolean().optional(),
  sourceStageIds: z
    .array(z.string())
    .default([])
    .transform((stageIds) => stageIds.filter(isSnowflakeStageId)),
});

export const snowflakeGeneratedScenePreviewSchema = z.preprocess(
  (value) => normalizeSnowflakeGeneratedScenePreview(value) ?? value,
  z.object({
    id: z.string().min(1),
    index: z.number().int().min(0),
    title: z.string().default(""),
    summary: z.string().default(""),
    sceneCard: stage7SceneCardSchema.optional(),
    draftText: z.string().default(""),
    status: snowflakeGenerationPreviewStatusSchema.default("pending"),
    error: z.string().optional(),
    committedSceneId: z.string().min(1).optional(),
  }),
);

export const snowflakeGeneratedChapterPreviewSchema = z.preprocess(
  (value) => normalizeSnowflakeGeneratedChapterPreview(value) ?? value,
  z.object({
    id: z.string().min(1),
    index: z.number().int().min(0),
    title: z.string().default(""),
    summary: z.string().default(""),
    scenePreviews: z.array(snowflakeGeneratedScenePreviewSchema).default([]),
    draftText: z.string().default(""),
    status: snowflakeGenerationPreviewStatusSchema.default("pending"),
    error: z.string().optional(),
    committedChapterId: z.string().min(1).optional(),
  }),
);

export const snowflakeChapterGenerationSlotSchema = z.preprocess(
  (value) => normalizeSnowflakeChapterGenerationSlot(value) ?? value,
  z.object({
    chapterIndex: z.number().int().min(0),
    status: snowflakeGenerationPreviewStatusSchema.default("pending"),
    previewChapterId: z.string().min(1).optional(),
    committedChapterId: z.string().min(1).optional(),
    error: z.string().optional(),
    updatedAt: z.string().datetime().optional(),
  }),
);

export const snowflakeGenerationBatchResultSchema = z.object({
  generatedChapterIds: z.array(z.string()).default([]),
  generatedSceneIds: z.array(z.string()).default([]),
  draftSceneIds: z.array(z.string()).default([]),
  notes: z.array(z.string()).default([]),
});

export const snowflakeGenerationBatchSchema = z.preprocess(
  (value) => normalizeSnowflakeGenerationBatch(value) ?? value,
  z.object({
    id: z.string().min(1),
    status: snowflakeGenerationBatchStatusSchema.default("queued"),
    targetChapterCount: targetChapterCountSchema.default(1),
    options: snowflakeGenerationBatchOptionsSchema.default({
      sourceStageIds: [],
    }),
    chapterSlots: z.array(snowflakeChapterGenerationSlotSchema).default([]),
    chapterPreviews: z
      .array(snowflakeGeneratedChapterPreviewSchema)
      .default([]),
    result: snowflakeGenerationBatchResultSchema.optional(),
    error: z.string().optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  }),
);

export const snowflakeDataSchema = z
  .object({
    currentStage: snowflakeStageOrderSchema.default(1),
    stage1OneSentence: z.string().default(""),
    stage2OneParagraph: z.string().default(""),
    stage3CharacterSummaries: z.array(stage3CharacterSummarySchema).default([]),
    stage4ExpandedParagraphs: z
      .array(stage4ExpandedParagraphSchema)
      .default([]),
    stage5CharacterDetails: z.array(characterDetailSchema).default([]),
    stage6SynopsisSections: z.array(stage6SynopsisSectionSchema).default([]),
    stage6FullSynopsis: z.string().default(""),
    stage7SceneList: z.array(stage7SceneCardSchema).default([]),
    stageAdviceHistory: z.array(snowflakeStageAdviceRecordSchema).default([]),
    targetChapterCount: targetChapterCountSchema.default(1),
    generationBatches: z.array(snowflakeGenerationBatchSchema).default([]),
  })
  .default(createDefaultSnowflakeData);
