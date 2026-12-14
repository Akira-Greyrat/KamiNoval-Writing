import { z } from "zod";

import { readerKnowledgeStateSchema } from "./continuity";
import { plotTreeLongLineChangeSchema } from "./plot-tree";

export const novelAgentTaskTypeSchema = z.enum([
  "continue-scene",
  "generate-chapter",
  "shape-story",
  "plot-branches",
  "review-draft",
  "revise-draft",
  "summarize-draft",
  "polish-selection",
]);

export const novelAgentAutomationModeSchema = z.enum([
  "confirm-artifacts",
  "auto-safe-artifacts",
]);

export const novelAgentArtifactKindSchema = z.enum([
  "character",
  "chapter",
  "scene",
  "timeline",
  "location",
  "relationship-graph",
  "chapter-canvas",
  "writing-style",
  "worldbuilding",
]);

export const novelAgentPatchRiskSchema = z.enum(["low", "medium", "high"]);

export const novelAgentSettingsSchema = z.object({
  enabled: z.boolean(),
  automationMode: novelAgentAutomationModeSchema,
  autoMaintainProject: z.boolean(),
  maxContextCharacters: z.number().int().positive(),
  defaultOptionCount: z.number().int().positive(),
});

export const novelAgentTaskRecordSchema = z.object({
  id: z.string().min(1),
  type: novelAgentTaskTypeSchema,
  sceneId: z.string().min(1).optional(),
  chapterId: z.string().min(1).optional(),
  plotTreeActId: z.string().min(1).optional(),
  selectedText: z.string().optional(),
  prompt: z.string(),
  contextManifest: z.array(z.string()),
  modelProvider: z.string().optional(),
  modelId: z.string().optional(),
  createdAt: z.string().datetime(),
});

export const novelAgentOptionRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  chapterCount: z.number().int().min(1).max(12).optional(),
  beats: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        content: z.string().min(1).max(5000),
      }),
    )
    .min(3)
    .max(12)
    .optional(),
  longLineChanges: z.array(plotTreeLongLineChangeSchema).max(8).optional(),
  trajectory: z.enum(["continue", "converge", "finale", "epilogue"]).optional(),
  draftText: z.string().optional(),
  rationale: z.string(),
  risks: z.array(z.string()),
  tags: z.array(z.string()).optional(),
  artifactPatchIds: z.array(z.string()),
});

export const novelAgentQualityReviewItemSchema = z.object({
  label: z.string(),
  score: z.number().min(0).max(100),
  criteria: z.array(z.string()),
  evidence: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export const novelAgentQualityReviewSchema = z.object({
  overallSummary: z.string(),
  items: z.array(novelAgentQualityReviewItemSchema),
});

const novelAgentStoryFactsSchema = z.object({
  summary: z.string().max(5000),
  threadUpdates: z
    .array(
      z.object({
        threadId: z.string().min(1),
        kind: z.enum(["advance", "resolve"]),
        evidence: z.string().max(2000),
      }),
    )
    .max(24),
  readerKnowledgeUpdates: z
    .array(
      z.object({
        threadId: z.string().min(1).optional(),
        subject: z.string().min(1).max(600),
        readerState: readerKnowledgeStateSchema,
        characterKnowledge: z
          .array(
            z.object({
              characterId: z.string().min(1),
              state: z.enum(["unknown", "suspects", "knows"]),
            }),
          )
          .max(24)
          .default([]),
        evidence: z.string().min(1).max(2000),
        delivery: z.enum([
          "action",
          "dialogue",
          "evidence",
          "consequence",
          "omission",
        ]),
      }),
    )
    .max(24)
    .default([]),
});

export const novelAgentResultRecordSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  options: z.array(novelAgentOptionRecordSchema),
  qualityReview: novelAgentQualityReviewSchema.optional(),
  storyFacts: novelAgentStoryFactsSchema.optional(),
  reviewMarkdown: z.string().optional(),
  revisionMarkdown: z.string().optional(),
  createdAt: z.string().datetime(),
});

export const artifactPatchRecordSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  optionId: z.string().min(1).optional(),
  kind: novelAgentArtifactKindSchema,
  targetId: z.string().min(1).optional(),
  risk: novelAgentPatchRiskSchema,
  summary: z.string(),
  operationsJson: z.string(),
  status: z.enum(["proposed", "applied", "rejected", "skipped"]),
  createdAt: z.string().datetime(),
  appliedAt: z.string().datetime().optional(),
});
