import { z } from "zod";

export const narrativeThreadKindSchema = z.enum([
  "clue",
  "promise",
  "relationship",
  "resource",
  "rule",
  "other",
]);

export const narrativeThreadStatusSchema = z.enum([
  "seeded",
  "active",
  "partially-resolved",
  "resolved",
  "retired",
]);

export const narrativeThreadSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  kind: narrativeThreadKindSchema,
  statement: z.string(),
  status: narrativeThreadStatusSchema,
  introducedIn: z.string().optional(),
  expectedWindow: z.string().optional(),
  evidence: z.array(z.string()).default([]),
  resolutionNote: z.string().optional(),
  authorDecision: z.string().optional(),
  updatedAt: z.string().datetime(),
});

export const currentStateKindSchema = z.enum([
  "character",
  "relationship",
  "world",
  "chapter",
]);

export const currentStateEntrySchema = z.object({
  id: z.string().min(1),
  kind: currentStateKindSchema,
  subject: z.string(),
  state: z.string(),
  facts: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  sourceChapterId: z.string().optional(),
  updatedAt: z.string().datetime(),
});

export const readerKnowledgeStateSchema = z.enum([
  "hinted",
  "suspected",
  "believed",
  "confirmed",
  "misdirected",
  "reframed",
]);

const plannedReaderKnowledgeChangeSchema = z.object({
  id: z.string().min(1),
  subject: z.string().min(1).max(600),
  from: readerKnowledgeStateSchema.optional(),
  to: readerKnowledgeStateSchema,
  delivery: z.enum(["action", "dialogue", "evidence", "consequence", "omission"]),
  authorIntent: z.string().max(1200),
  required: z.boolean(),
  relatedThreadIds: z.array(z.string().min(1)).max(12).default([]),
});

const chapterPlanningMetaSchema = z.object({
  version: z.number().int().nonnegative(),
  status: z.enum(["draft", "confirmed", "superseded"]),
  openingPressure: z.number().int().min(1).max(5).optional(),
  closingPressure: z.number().int().min(1).max(5).optional(),
  endingMode: z.enum(["event-hook", "information-gap", "consequence", "relationship-afterglow", "quiet", "resolution"]).optional(),
  bannedRepetition: z.array(z.string().min(1).max(240)).max(12).default([]),
  readerKnowledgeChanges: z.array(plannedReaderKnowledgeChangeSchema).max(12).default([]),
  updatedAt: z.string().datetime(),
});

export const chapterControlCardSchema = z.object({
  id: z.string().min(1),
  chapterId: z.string().min(1),
  responsibility: z.string(),
  openingState: z.string(),
  closingState: z.string(),
  protagonistGoal: z.string(),
  protagonistMotive: z.string(),
  protagonistPlan: z.string(),
  obstacle: z.string(),
  sceneUnits: z.array(z.string()).default([]),
  informationPlan: z.string(),
  payoff: z.string(),
  unresolved: z.array(z.string()).default([]),
  relatedThreadIds: z.array(z.string()).default([]),
  authorConfirmed: z.boolean().default(false),
  planning: chapterPlanningMetaSchema.optional(),
  updatedAt: z.string().datetime(),
});
