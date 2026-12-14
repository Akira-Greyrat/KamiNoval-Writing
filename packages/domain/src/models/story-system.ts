import type { NarrativeThreadStatus, ReaderKnowledgeState } from "./continuity";

/** A proposal extracted after prose exists. It is not canon until the author accepts it. */
export type StoryFactCommitStatus = "proposed" | "accepted" | "rejected";
export type StoryFactReviewStatus = "ready" | "needs-attention" | "blocked";
export type StoryFactThreadUpdateKind = "advance" | "resolve";

export interface StoryFactThreadUpdate {
  threadId: string;
  kind: StoryFactThreadUpdateKind;
  evidence: string;
  proposedStatus: NarrativeThreadStatus;
}

/** Prose-evidenced reader/character information delta proposed with a fact commit. */
export interface StoryFactReaderKnowledgeUpdate {
  threadId?: string;
  subject: string;
  readerState: ReaderKnowledgeState;
  characterKnowledge: Array<{
    characterId: string;
    state: "unknown" | "suspects" | "knows";
  }>;
  evidence: string;
  delivery: "action" | "dialogue" | "evidence" | "consequence" | "omission";
}

/** Derived only from an accepted fact commit; it is not an independent canon store. */
export interface ReaderKnowledgeProjection extends StoryFactReaderKnowledgeUpdate {
  id: string;
  commitId: string;
  chapterId: string;
  updatedAt: string;
}

export interface StoryFactReviewCheck {
  code: string;
  message: string;
  severity: "info" | "warning" | "blocking";
}

export interface StoryFactReview {
  status: StoryFactReviewStatus;
  checks: StoryFactReviewCheck[];
}

/**
 * Immutable-after-acceptance record of what a generated chapter establishes.
 * Derived views (continuity, search and memory) are rebuilt from accepted commits.
 */
export interface StoryFactCommit {
  id: string;
  chapterId: string;
  actId?: string;
  chapterTitle: string;
  summary: string;
  threadUpdates: StoryFactThreadUpdate[];
  readerKnowledgeUpdates: StoryFactReaderKnowledgeUpdate[];
  review: StoryFactReview;
  status: StoryFactCommitStatus;
  createdAt: string;
  acceptedAt?: string;
}

export interface StoryMemoryEntry {
  id: string;
  commitId: string;
  chapterId: string;
  content: string;
  threadIds: string[];
  createdAt: string;
}

/** A small derived read model for keyword and context retrieval. */
export interface StorySearchIndexEntry {
  id: string;
  commitId: string;
  chapterId: string;
  title: string;
  content: string;
  keywords: string[];
  updatedAt: string;
}

export interface StorySystemData {
  version: 1;
  commits: StoryFactCommit[];
  memory: StoryMemoryEntry[];
  searchIndex: StorySearchIndexEntry[];
  readerKnowledge: ReaderKnowledgeProjection[];
}

export function createDefaultStorySystemData(): StorySystemData {
  return { version: 1, commits: [], memory: [], searchIndex: [], readerKnowledge: [] };
}
