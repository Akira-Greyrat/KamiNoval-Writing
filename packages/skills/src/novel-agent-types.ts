import type { NovelAgentTaskType } from "@kaminoval/domain";

export interface NovelAgentSelectionContext {
  text: string;
  from?: number;
  to?: number;
}

export interface NovelAgentTaskInput {
  taskType: NovelAgentTaskType;
  userPrompt: string;
  projectId: string;
  projectName: string;
  sceneId?: string;
  chapterId?: string;
  plotTreeActId?: string;
  currentDraft: string;
  /** Fresh chapter regeneration must not reuse persisted prose as prompt context. */
  excludeExistingProse?: boolean;
  selection?: NovelAgentSelectionContext;
  optionCount: number;
}

export interface NovelAgentPromptBundle {
  system: string;
  user: string;
  contextManifest: string[];
}

export interface NovelAgentContextEntry {
  id: string;
  title: string;
  content: string;
  priority: number;
}
