import type { NovelAgentTaskType } from "@kaminoval/domain";

import { loadMarkdownSkill } from "./markdown-skill-loader.server";

export interface NovelAgentSkillModule {
  id: string;
  label: string;
  taskType: NovelAgentTaskType;
  instructions: string;
}

const TASK_TYPES: readonly NovelAgentTaskType[] = [
  "continue-scene",
  "generate-chapter",
  "shape-story",
  "plot-branches",
  "review-draft",
  "revise-draft",
  "summarize-draft",
  "polish-selection",
];

const SKILL_FILES = [
  "agent/continue-scene.md",
  "agent/generate-chapter.md",
  "agent/shape-story.md",
  "agent/plot-branches.md",
  "agent/review-draft.md",
  "agent/revise-draft.md",
  "agent/summarize-draft.md",
  "agent/polish-selection.md",
] as const;

function taskTypeFromMetadata(value: string | undefined): NovelAgentTaskType {
  if (!value || !TASK_TYPES.includes(value as NovelAgentTaskType)) {
    throw new Error("Invalid novel-agent Markdown skill taskType.");
  }

  return value as NovelAgentTaskType;
}

function loadNovelAgentSkill(relativePath: string): NovelAgentSkillModule {
  const document = loadMarkdownSkill(relativePath);
  const taskType = taskTypeFromMetadata(document.metadata.taskType);
  const usesAdaptiveProse = document.metadata.proseGuidance === "adaptive";
  const instructions = [
    document.body,
    loadMarkdownSkill("shared/story-principles.md").body,
    usesAdaptiveProse ? loadMarkdownSkill("shared/adaptive-prose.md").body : "",
    loadMarkdownSkill("shared/agent-output-contract.md").body,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    id: "novel-" + taskType,
    label: document.metadata.label || taskType,
    taskType,
    instructions,
  };
}

export const NOVEL_AGENT_SKILLS: readonly NovelAgentSkillModule[] = SKILL_FILES.map(
  loadNovelAgentSkill,
);

const SKILLS_BY_TASK = new Map(
  NOVEL_AGENT_SKILLS.map((skillModule) => [skillModule.taskType, skillModule] as const),
);

export function getNovelAgentSkill(taskType: NovelAgentTaskType): NovelAgentSkillModule {
  const skillModule = SKILLS_BY_TASK.get(taskType);

  if (!skillModule) {
    throw new Error("Unsupported novel agent task type: " + taskType);
  }

  return skillModule;
}
