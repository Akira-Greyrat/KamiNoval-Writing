import type {
  PlotTreeLongLineChange,
  PlotTreeRecommendationTrajectory,
} from "./plot-tree";
import type {
  StoryFactReaderKnowledgeUpdate,
  StoryFactThreadUpdate,
} from "./story-system";
import type {
  CurrentStateKind,
  NarrativeThreadKind,
  NarrativeThreadStatus,
} from "./continuity";

export type NovelAgentTaskType =
  | "continue-scene"
  | "generate-chapter"
  | "shape-story"
  | "plot-branches"
  | "review-draft"
  | "revise-draft"
  | "summarize-draft"
  | "polish-selection";

export type NovelAgentAutomationMode =
  "confirm-artifacts" | "auto-safe-artifacts";

export type NovelAgentArtifactKind =
  | "character"
  | "chapter"
  | "scene"
  | "timeline"
  | "location"
  | "relationship-graph"
  | "chapter-canvas"
  | "writing-style"
  | "worldbuilding";

export type NovelAgentPatchRisk = "low" | "medium" | "high";

export interface NovelAgentSettings {
  enabled: boolean;
  automationMode: NovelAgentAutomationMode;
  autoMaintainProject: boolean;
  maxContextCharacters: number;
  defaultOptionCount: number;
}

export interface NovelAgentTaskRecord {
  id: string;
  type: NovelAgentTaskType;
  sceneId?: string;
  chapterId?: string;
  /** The plot-tree act that initiated this task, when the task is run from the outline workspace. */
  plotTreeActId?: string;
  selectedText?: string;
  prompt: string;
  contextManifest: string[];
  modelProvider?: string;
  modelId?: string;
  createdAt: string;
}

export interface NovelAgentOptionRecord {
  id: string;
  title: string;
  summary: string;
  /** Suggested only for plot branches; the plot tree verifies and applies it. */
  chapterCount?: number;
  /** Ordered, option-specific act beats supplied for plot-branch recommendations. */
  beats?: Array<{ label: string; content: string }>;
  /** Long-running story lines that materially change in this recommended act. */
  longLineChanges?: PlotTreeLongLineChange[];
  /** Narrative direction selected for this next-act recommendation. */
  trajectory?: PlotTreeRecommendationTrajectory;
  draftText?: string;
  rationale: string;
  risks: string[];
  /** Short, direction-specific labels supplied with branching recommendations. */
  tags?: string[];
  artifactPatchIds: string[];
}

export interface NovelAgentQualityReviewItem {
  criteria: string[];
  evidence: string[];
  label: string;
  recommendations: string[];
  score: number;
}

export interface NovelAgentQualityReview {
  items: NovelAgentQualityReviewItem[];
  overallSummary: string;
}

/** Facts extracted from generated prose; they remain proposals until a story commit is accepted. */
export interface NovelAgentStoryFacts {
  summary: string;
  threadUpdates: Array<
    Pick<StoryFactThreadUpdate, "threadId" | "kind" | "evidence">
  >;
  /** What the prose actually lets a reader infer; remains a proposal until accepted. */
  readerKnowledgeUpdates?: StoryFactReaderKnowledgeUpdate[];
}

/** Prose-derived, editable continuity changes proposed alongside a chapter draft. */
export interface NovelAgentChapterControlUpdate {
  chapterId: string;
  responsibility: string;
  openingState: string;
  closingState: string;
  protagonistGoal: string;
  protagonistMotive: string;
  protagonistPlan: string;
  obstacle: string;
  sceneUnits: string[];
  informationPlan: string;
  payoff: string;
  unresolved: string[];
  relatedThreadTitles: string[];
}

export interface NovelAgentCurrentStateUpdate {
  kind: CurrentStateKind;
  subject: string;
  state: string;
  facts: string[];
  openQuestions: string[];
  sourceChapterId?: string;
}

export interface NovelAgentNarrativeThreadUpdate {
  title: string;
  kind: NarrativeThreadKind;
  statement: string;
  status: NarrativeThreadStatus;
  evidence: string[];
  introducedIn?: string;
  expectedWindow?: string;
}

export interface NovelAgentContinuity {
  chapterControls: NovelAgentChapterControlUpdate[];
  currentStates: NovelAgentCurrentStateUpdate[];
  narrativeThreads: NovelAgentNarrativeThreadUpdate[];
}

export interface NovelAgentResultRecord {
  id: string;
  taskId: string;
  options: NovelAgentOptionRecord[];
  qualityReview?: NovelAgentQualityReview;
  storyFacts?: NovelAgentStoryFacts;
  continuity?: NovelAgentContinuity;
  reviewMarkdown?: string;
  revisionMarkdown?: string;
  createdAt: string;
}

export interface ArtifactPatchRecord {
  id: string;
  taskId: string;
  optionId?: string;
  kind: NovelAgentArtifactKind;
  targetId?: string;
  risk: NovelAgentPatchRisk;
  summary: string;
  operationsJson: string;
  status: "proposed" | "applied" | "rejected" | "skipped";
  createdAt: string;
  appliedAt?: string;
}
