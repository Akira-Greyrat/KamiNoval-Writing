import { loadMarkdownSkill } from "./markdown-skill-loader.server";
import type {
  WritingAssistantSkill,
  WritingAssistantSkillId,
  WritingAssistantToolId,
} from "./types";

const SKILL_FILES = [
  "assistant/web-access.md",
  "assistant/summarize-scene.md",
  "assistant/outline-scene.md",
  "assistant/polish-selection.md",
  "assistant/continue-scene.md",
] as const;

const ACTIONS: readonly WritingAssistantSkill["action"][] = [
  "continue",
  "outline",
  "polish",
  "research",
  "summarize",
];

const TOOL_IDS: readonly WritingAssistantToolId[] = [
  "assistant-history",
  "chapter-context",
  "project-overview",
  "scene-characters",
  "scene-context",
  "scene-location",
  "web-access",
  "worldbuilding",
];

function requiredMetadata(
  metadata: Record<string, string>,
  key: string,
  source: string,
) {
  const value = metadata[key]?.trim();
  if (!value) throw new Error("Missing " + key + " in Markdown skill: " + source);
  return value;
}

function loadWritingAssistantSkill(relativePath: string): WritingAssistantSkill {
  const document = loadMarkdownSkill(relativePath);
  const id = requiredMetadata(document.metadata, "id", relativePath) as WritingAssistantSkillId;
  const action = requiredMetadata(document.metadata, "action", relativePath) as WritingAssistantSkill["action"];
  const toolIds = (document.metadata.tools || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean) as WritingAssistantToolId[];

  if (!ACTIONS.includes(action)) {
    throw new Error("Invalid action in Markdown skill: " + relativePath);
  }
  if (toolIds.some((toolId) => !TOOL_IDS.includes(toolId))) {
    throw new Error("Invalid tool id in Markdown skill: " + relativePath);
  }

  return {
    action,
    description: requiredMetadata(document.metadata, "description", relativePath),
    id,
    instruction: document.body,
    label: requiredMetadata(document.metadata, "label", relativePath),
    toolIds,
  };
}

const WRITING_ASSISTANT_SKILLS: readonly WritingAssistantSkill[] = SKILL_FILES.map(
  loadWritingAssistantSkill,
);

const SKILL_LOOKUP = new Map(
  WRITING_ASSISTANT_SKILLS.map((skill) => [skill.id, skill] as const),
);

export function listWritingAssistantSkills(): WritingAssistantSkill[] {
  return WRITING_ASSISTANT_SKILLS.map((skill) => ({
    ...skill,
    toolIds: [...skill.toolIds],
  }));
}

export function resolveWritingAssistantSkill(
  skillId: string | undefined,
): WritingAssistantSkill | null {
  if (!skillId) return null;

  const skill = SKILL_LOOKUP.get(skillId as WritingAssistantSkillId);
  return skill ? { ...skill, toolIds: [...skill.toolIds] } : null;
}
