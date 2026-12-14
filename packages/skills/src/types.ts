import type { ProjectData } from "@kaminoval/domain";
import type { SupportedAiProvider } from "@kaminoval/providers";

export type WritingAssistantSkillId =
  | "continue-scene"
  | "outline-scene"
  | "polish-selection"
  | "summarize-scene"
  | "web-access";

export type WritingAssistantToolId =
  | "assistant-history"
  | "chapter-context"
  | "project-overview"
  | "scene-characters"
  | "scene-context"
  | "scene-location"
  | "web-access"
  | "worldbuilding";

export interface WritingAssistantSkill {
  action: "continue" | "outline" | "polish" | "research" | "summarize";
  description: string;
  id: WritingAssistantSkillId;
  instruction: string;
  label: string;
  toolIds: WritingAssistantToolId[];
}

export interface WritingAssistantRuntimeContext {
  attachedCharacters: ProjectData["characters"];
  chapter: ProjectData["chapters"][number] | null;
  contextText: string;
  location: ProjectData["locations"][number] | null;
  project: ProjectData;
  prompt: string;
  scene: ProjectData["scenes"][number] | null;
  sessionMessages?: Array<{
    content: string;
    createdAt?: string;
    meta?: string;
    role: "assistant" | "error" | "user";
  }>;
  title: string;
}

export interface SkillToolExecutionRecord {
  id: string;
  label: string;
  output: string;
  summary: string;
  toolId: WritingAssistantToolId;
  warnings: string[];
}

export interface PreparedWritingAssistantPrompt {
  prompt: string;
  skill: WritingAssistantSkill | null;
  toolRuns: SkillToolExecutionRecord[];
  userPrompt: string;
}

export interface SkillExecutionAuditInput {
  model: string;
  output: string;
  prompt: string;
  provider: SupportedAiProvider;
  sceneId: string;
  skillId: string;
  title: string;
  toolRuns?: SkillToolExecutionRecord[];
}
