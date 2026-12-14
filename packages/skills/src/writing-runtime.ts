import { createId } from "@kaminoval/common";
import type { ProjectData, SkillExecutionRecord } from "@kaminoval/domain";

import type { SupportedAiProvider } from "@kaminoval/providers";

import { resolveWritingAssistantSkill } from "./skill-registry";
import { executeWritingAssistantTool, listCoreWritingAssistantTools } from "./tool-registry";
import { buildActiveWritingStylePrompt, buildWritingGuidancePrompt } from "./writing-style";
import type {
  PreparedWritingAssistantPrompt,
  SkillExecutionAuditInput,
  SkillToolExecutionRecord,
  WritingAssistantRuntimeContext,
  WritingAssistantToolId,
} from "./types";

function uniqueToolIds(toolIds: WritingAssistantToolId[]) {
  return [...new Set(toolIds)];
}

function buildToolContextBlock(toolRuns: SkillToolExecutionRecord[]) {
  return [
    "<assistant_tools>",
    ...toolRuns.map((tool) =>
      [
        `<tool id="${tool.toolId}" label="${tool.label}">`,
        `<summary>${tool.summary}</summary>`,
        tool.warnings.length > 0
          ? `<warnings>\n${tool.warnings.map((warning) => `- ${warning}`).join("\n")}\n</warnings>`
          : "",
        `<output>\n${tool.output}\n</output>`,
        "</tool>",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "</assistant_tools>",
  ].join("\n");
}

function buildCharacterCanonPolicyBlock(project: ProjectData) {
  const allowedNames = project.characters
    .map((character) => character.name.trim())
    .filter(Boolean);

  return [
    "<character_canon_policy>",
    "Only the current character dossiers are valid named-character canon.",
    allowedNames.length > 0
      ? `Allowed character names: ${allowedNames.join("、")}.`
      : "Allowed character names: none.",
    "Do not use deleted, assistant-history-only, draft-only, or scene-note-only character names in generated chapter prose.",
    "If a new named character is needed, ask the user to confirm creating a new character dossier before writing or saving prose with that character.",
    "If old context mentions a name not listed above, treat that name as non-canon.",
    "</character_canon_policy>",
  ].join("\n");
}

/**
 * Research material is a source document first and an AI summary second.
 * Keep this policy in every assistant prompt so that a later "save this as
 * research" request cannot silently replace valuable source prose with a
 * short paraphrase.
 */
function buildResearchPreservationPolicyBlock() {
  return [
    "<research_preservation_policy>",
    "When the user asks to save, organize, or expand research material, preserve the supplied source body and its original section order as the primary document.",
    "Never replace a source article, excerpt, transcript, or imported note with a short summary. Keep the source wording intact whenever it is available and permitted to store.",
    "Put any AI-made synopsis, writing application, checklist, or interpretation in a clearly labeled supplementary section after the preserved source, so readers can distinguish source text from AI additions.",
    "If the source body is unavailable, say so plainly; do not invent quotations, paragraph-level claims, or an imitation presented as the original.",
    "When an image-generation capability is available in this runtime and the user asks for a visual research page, generate an original cover image plus only the diagrams that materially improve comprehension, such as a process flow, comparison, or recap. Label those visuals as AI-generated reading aids.",
    "When image generation is unavailable, describe the proposed visuals or use a concise text diagram instead of claiming an image was created.",
    "</research_preservation_policy>",
  ].join("\n");
}

export function prepareWritingAssistantPrompt(
  context: WritingAssistantRuntimeContext & { skillId?: string },
): PreparedWritingAssistantPrompt {
  const skill = resolveWritingAssistantSkill(context.skillId?.trim());
  const toolIds = uniqueToolIds([
    ...listCoreWritingAssistantTools(),
    ...(skill?.toolIds ?? []),
  ]);
  const toolRuns = toolIds.map((toolId) => executeWritingAssistantTool(toolId, context));
  const prompt = skill
    ? `${skill.instruction}\n\nUser request:\n${context.prompt.trim()}`
    : context.prompt.trim();
  const userPrompt = [
    buildToolContextBlock(toolRuns),
    buildCharacterCanonPolicyBlock(context.project),
    buildResearchPreservationPolicyBlock(),
    buildWritingGuidancePrompt(context.project, context),
    buildActiveWritingStylePrompt(context.project),
    "<current_draft>",
    context.contextText.trim() || "(the current draft is empty)",
    "</current_draft>",
    "<user_request>",
    prompt,
    "</user_request>",
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    prompt,
    skill,
    toolRuns,
    userPrompt,
  };
}

export function appendSkillExecutionRecord(
  project: ProjectData,
  input: SkillExecutionAuditInput,
): SkillExecutionRecord {
  const record: SkillExecutionRecord = {
    createdAt: new Date().toISOString(),
    id: createId("skill_exec"),
    inputSnapshot: {
      executionMode: "skill-tool-runtime",
      prompt: input.prompt,
      sceneId: input.sceneId,
      title: input.title,
      toolRuns: input.toolRuns ?? [],
    },
    model: input.model,
    outputSnapshot: {
      outputPreview: input.output.slice(0, 1200),
    },
    provider: input.provider as SupportedAiProvider,
    skillId: input.skillId,
    targetEntityId: input.sceneId,
    targetEntityType: "scene",
    warnings: [],
  };

  project.skillExecutionHistory = [...project.skillExecutionHistory, record];
  return record;
}
