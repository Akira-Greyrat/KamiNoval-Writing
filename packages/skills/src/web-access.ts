import { loadMarkdownSkill } from "./markdown-skill-loader.server";

export const WEB_ACCESS_SKILL_PROMPT = loadMarkdownSkill("assistant/web-access.md").body;

export function buildWebAccessSkillPrompt(task: string) {
  return [WEB_ACCESS_SKILL_PROMPT, `<web_access_task>\n${task.trim()}\n</web_access_task>`]
    .filter(Boolean)
    .join("\n\n");
}

