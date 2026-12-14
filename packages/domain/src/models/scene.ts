import type { WritingGuidanceOverride } from "./writing-guidance";
import type { NovelAgentQualityReview } from "./novel-agent";

export type DialogueMode = "free" | "guided" | "hybrid";
export type SceneGranularity = "paragraph" | "scene" | "chapter";
export type SceneConnectionType =
  | "sequential"
  | "parallel"
  | "branch"
  | "convergence";

export interface SceneCharacter {
  characterId: string;
  activePeriod: string;
  emotionalState: string;
  goals: string[];
  constraints: string[];
}

export interface DialogueLine {
  characterId: string;
  content: string;
  emotion: string;
  action?: string;
}

export interface DialoguePlanNode {
  id: string;
  characterId: string;
  intent: string;
  subtext: string;
  emotionalShift: string;
  information: string;
  exampleLine: string;
}

export interface DialoguePlan {
  objective: string;
  pacing: string;
  nodes: DialoguePlanNode[];
  notes: string[];
}

export interface DialogueCandidate {
  id: string;
  sourceSkillId: string;
  provider: string;
  model: string;
  lines: DialogueLine[];
  notes: string[];
  plan?: DialoguePlan;
  createdAt: string;
}

export interface SceneConnection {
  targetSceneId: string;
  type: SceneConnectionType;
  condition: string;
  label: string;
}

export interface SceneEnrichment {
  goal: string;
  obstacle: string;
  turn: string;
  outcome: string;
}

/** Deterministic signals accompanying a prose quality review. */
export interface SceneProseQualitySignal {
  evidence: string[];
  id:
    | "answer-corridor"
    | "character-formation-gap"
    | "formulaic-contrast"
    | "repeated-explanation"
    | "shared-author-voice"
    | "simile-density"
    | "templated-ending"
    | "literal-repetition";
  recommendation: string;
  title: string;
}

export interface SceneWritingRiskCard {
  id:
    | "answer-must-change-the-scene"
    | "character-interest-before-consensus"
    | "formation-needs-a-process"
    | "ending-follows-chapter-need"
    | "rule-explained-once";
  instruction: string;
  title: string;
}

export interface SceneProseQualityAnalysis {
  riskCards: SceneWritingRiskCard[];
  signals: SceneProseQualitySignal[];
  trendSummary: string;
}

/**
 * A completed prose review belongs to the scene, not to the browser session.
 * `checkedContent` makes restoration safe: an edited draft must be reviewed
 * again instead of displaying an obsolete report.
 */
export interface SceneProseQualityReview {
  analysis?: SceneProseQualityAnalysis;
  checkedContent: string;
  completedAt: string;
  review: NovelAgentQualityReview;
  warningsVisible: boolean;
}

export interface Scene {
  id: string;
  title: string;
  chapterId?: string;
  locationId: string;
  characters: SceneCharacter[];
  context: string;
  richContent?: string;
  proseQualityReview?: SceneProseQualityReview;
  conflict: string;
  enrichment?: SceneEnrichment;
  dialoguePlan?: DialoguePlan;
  dialogueMode: DialogueMode;
  dialogueScript: string;
  granularity: SceneGranularity;
  dialogueHistory: DialogueLine[];
  draftCandidates: DialogueCandidate[];
  connections: SceneConnection[];
  writingGuidance?: WritingGuidanceOverride;
}
