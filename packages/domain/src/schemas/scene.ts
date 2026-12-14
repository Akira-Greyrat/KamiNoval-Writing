import { z } from "zod";
import { novelAgentQualityReviewSchema } from "./novel-agent";
import { writingGuidanceOverrideSchema } from "./writing-guidance";

export const dialogueModeSchema = z.enum(["free", "guided", "hybrid"]);
export const sceneGranularitySchema = z.enum(["paragraph", "scene", "chapter"]);
export const sceneConnectionTypeSchema = z.enum([
  "sequential",
  "parallel",
  "branch",
  "convergence",
]);

export const sceneCharacterSchema = z.object({
  characterId: z.string(),
  activePeriod: z.string(),
  emotionalState: z.string(),
  goals: z.array(z.string()),
  constraints: z.array(z.string()),
});

export const dialogueLineSchema = z.object({
  characterId: z.string(),
  content: z.string(),
  emotion: z.string(),
  action: z.string().optional(),
});

export const dialoguePlanNodeSchema = z.object({
  id: z.string().min(1),
  characterId: z.string().min(1),
  intent: z.string(),
  subtext: z.string(),
  emotionalShift: z.string(),
  information: z.string(),
  exampleLine: z.string(),
});

export const dialoguePlanSchema = z.object({
  objective: z.string(),
  pacing: z.string(),
  nodes: z.array(dialoguePlanNodeSchema).min(1),
  notes: z.array(z.string()),
});

export const dialogueCandidateSchema = z.object({
  id: z.string().min(1),
  sourceSkillId: z.string(),
  provider: z.string(),
  model: z.string(),
  lines: z.array(dialogueLineSchema),
  notes: z.array(z.string()),
  plan: dialoguePlanSchema.optional(),
  createdAt: z.string().datetime(),
});

export const sceneConnectionSchema = z.object({
  targetSceneId: z.string(),
  type: sceneConnectionTypeSchema,
  condition: z.string(),
  label: z.string(),
});

export const sceneEnrichmentSchema = z.object({
  goal: z.string(),
  obstacle: z.string(),
  turn: z.string(),
  outcome: z.string(),
});

const sceneProseQualitySignalSchema = z.object({
  evidence: z.array(z.string()),
  id: z.enum([
    "answer-corridor",
    "character-formation-gap",
    "formulaic-contrast",
    "repeated-explanation",
    "shared-author-voice",
    "simile-density",
    "templated-ending",
    "literal-repetition",
  ]),
  recommendation: z.string(),
  title: z.string(),
});

const sceneWritingRiskCardSchema = z.object({
  id: z.enum([
    "answer-must-change-the-scene",
    "character-interest-before-consensus",
    "formation-needs-a-process",
    "ending-follows-chapter-need",
    "rule-explained-once",
  ]),
  instruction: z.string(),
  title: z.string(),
});

export const sceneProseQualityReviewSchema = z.object({
  analysis: z
    .object({
      riskCards: z.array(sceneWritingRiskCardSchema),
      signals: z.array(sceneProseQualitySignalSchema),
      trendSummary: z.string(),
    })
    .optional(),
  checkedContent: z.string(),
  completedAt: z.string().datetime(),
  review: novelAgentQualityReviewSchema,
  warningsVisible: z.boolean(),
});

export const sceneSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  chapterId: z.string().optional(),
  locationId: z.string(),
  characters: z.array(sceneCharacterSchema),
  context: z.string(),
  richContent: z.string().optional(),
  proseQualityReview: sceneProseQualityReviewSchema.optional(),
  conflict: z.string(),
  enrichment: sceneEnrichmentSchema.optional(),
  dialoguePlan: dialoguePlanSchema.optional(),
  dialogueMode: dialogueModeSchema,
  dialogueScript: z.string(),
  granularity: sceneGranularitySchema,
  dialogueHistory: z.array(dialogueLineSchema),
  draftCandidates: z.array(dialogueCandidateSchema),
  connections: z.array(sceneConnectionSchema),
  writingGuidance: writingGuidanceOverrideSchema.optional(),
});
