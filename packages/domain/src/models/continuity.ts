export type NarrativeThreadKind =
  | "clue"
  | "promise"
  | "relationship"
  | "resource"
  | "rule"
  | "other";

export type NarrativeThreadStatus =
  | "seeded"
  | "active"
  | "partially-resolved"
  | "resolved"
  | "retired";

/** An author-owned line that should survive across chapters and drafts. */
export interface NarrativeThread {
  id: string;
  title: string;
  kind: NarrativeThreadKind;
  statement: string;
  status: NarrativeThreadStatus;
  introducedIn?: string;
  expectedWindow?: string;
  evidence: string[];
  resolutionNote?: string;
  authorDecision?: string;
  updatedAt: string;
}

export type CurrentStateKind = "character" | "relationship" | "world" | "chapter";

/** A compact, editable statement of what is currently true in the story. */
export interface CurrentStateEntry {
  id: string;
  kind: CurrentStateKind;
  subject: string;
  state: string;
  facts: string[];
  openQuestions: string[];
  sourceChapterId?: string;
  updatedAt: string;
}

export type ChapterEndingMode =
  | "event-hook"
  | "information-gap"
  | "consequence"
  | "relationship-afterglow"
  | "quiet"
  | "resolution";

export type ReaderKnowledgeState =
  | "hinted"
  | "suspected"
  | "believed"
  | "confirmed"
  | "misdirected"
  | "reframed";

/** A generation-time intent, never a story fact until confirmed from saved prose. */
export interface PlannedReaderKnowledgeChange {
  id: string;
  subject: string;
  from?: ReaderKnowledgeState;
  to: ReaderKnowledgeState;
  delivery: "action" | "dialogue" | "evidence" | "consequence" | "omission";
  authorIntent: string;
  required: boolean;
  relatedThreadIds: string[];
}

/** Extra planning data that the existing chapter control card cannot express. */
export interface ChapterPlanningMeta {
  version: number;
  status: "draft" | "confirmed" | "superseded";
  /** Schema validates the author-facing scale as an integer from 1 through 5. */
  openingPressure?: number;
  /** Schema validates the author-facing scale as an integer from 1 through 5. */
  closingPressure?: number;
  endingMode?: ChapterEndingMode;
  bannedRepetition: string[];
  readerKnowledgeChanges: PlannedReaderKnowledgeChange[];
  updatedAt: string;
}

export interface ChapterControlCard {
  id: string;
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
  relatedThreadIds: string[];
  authorConfirmed: boolean;
  /** Optional, author-controlled generation metadata; core card fields remain the sole plan source. */
  planning?: ChapterPlanningMeta;
  updatedAt: string;
}
