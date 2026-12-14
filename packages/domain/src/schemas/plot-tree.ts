import { z } from "zod";

export const plotTreeBeatSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(60),
  content: z.string().max(5000),
});

export const plotTreeLongLineChangeSchema = z.object({
  kind: z.enum(["main", "growth", "suspense", "truth", "relationship"]),
  title: z.string().min(1).max(60),
  change: z.string().min(1).max(800),
  threadIds: z.array(z.string().min(1)).max(8).default([]),
});

export const plotTreeStoryContractSchema = z
  .object({
    lengthMode: z.enum(["open", "target-range"]).default("target-range"),
    targetChapterMin: z.number().int().positive().max(10000).optional(),
    targetChapterMax: z.number().int().positive().max(10000).optional(),
    endingMode: z
      .enum(["author-decides", "closed", "open", "series"])
      .default("author-decides"),
    mainOutcome: z.string().max(2000).default(""),
    protagonistDestination: z.string().max(2000).default(""),
    mustResolveThreadIds: z.array(z.string().min(1)).max(100).default([]),
    sequelThreadIds: z.array(z.string().min(1)).max(100).default([]),
    endingStatus: z
      .enum(["active", "finale-planned", "finale-confirmed", "completed"])
      .default("active"),
    finalActId: z.string().min(1).optional(),
  })
  .superRefine((value, context) => {
    if (value.lengthMode !== "target-range") return;
    if (
      value.targetChapterMin !== undefined &&
      value.targetChapterMax !== undefined &&
      value.targetChapterMax < value.targetChapterMin
    ) {
      context.addIssue({
        code: "custom",
        message: "目标章节上限不能小于下限。",
      });
    }
  });

export const plotTreeVolumeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  order: z.number().int().positive(),
});

export const plotTreeActSchema = z
  .object({
    id: z.string().min(1),
    volumeId: z.string().min(1),
    title: z.string().min(1).max(120),
    summary: z.string().max(5000),
    chapterStart: z.number().int().positive(),
    chapterEnd: z.number().int().positive(),
    beats: z.array(plotTreeBeatSchema).min(3).max(12),
    storyPhase: z
      .enum([
        "opening",
        "development",
        "escalation",
        "convergence",
        "finale",
        "epilogue",
      ])
      .default("development"),
    longLineChanges: z.array(plotTreeLongLineChangeSchema).max(8).default([]),
    outlineConfirmed: z.boolean(),
    proseGeneration: z
      .object({
        completedChapterIds: z.array(z.string().min(1)).default([]),
        currentChapterId: z.string().min(1).optional(),
        currentChapterNumber: z.number().int().positive().optional(),
        error: z.string().max(2000).optional(),
        stage: z
          .enum([
            "complete",
            "generating",
            "preparing",
            "reviewing",
            "revising",
            "saving",
          ])
          .optional(),
        startedAt: z.string().datetime(),
        status: z.enum(["complete", "failed", "running"]),
        statusMessage: z.string().max(500).optional(),
        updatedAt: z.string().datetime(),
      })
      .optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .superRefine((value, context) => {
    if (value.chapterEnd < value.chapterStart) {
      context.addIssue({
        code: "custom",
        message: "章节范围结束章不能小于起始章。",
      });
    }
  });

export const plotTreeRecommendationBatchSchema = z.object({
  actId: z.string().min(1),
  taskId: z.string().min(1),
  createdAt: z.string().datetime(),
});

export const plotTreeDataSchema = z.object({
  version: z.literal(1),
  volumes: z.array(plotTreeVolumeSchema).default([]),
  acts: z.array(plotTreeActSchema).default([]),
  recommendationBatches: z.array(plotTreeRecommendationBatchSchema).default([]),
  storyContract: plotTreeStoryContractSchema.default({
    lengthMode: "target-range",
    endingMode: "author-decides",
    mainOutcome: "",
    protagonistDestination: "",
    mustResolveThreadIds: [],
    sequelThreadIds: [],
    endingStatus: "active",
  }),
});
