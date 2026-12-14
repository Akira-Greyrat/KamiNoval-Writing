import { createId } from "@kaminoval/common";

import type {
  SkillToolExecutionRecord,
  WritingAssistantRuntimeContext,
  WritingAssistantToolId,
} from "./types";

const CORE_TOOL_ORDER: readonly WritingAssistantToolId[] = [
  "project-overview",
  "worldbuilding",
  "chapter-context",
  "scene-context",
  "scene-characters",
  "scene-location",
] as const;

function preview(value: string, fallback: string, limit = 220) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > limit ? `${normalized.slice(0, limit - 3)}...` : normalized;
}

function formatCharacterList(context: WritingAssistantRuntimeContext) {
  if (context.attachedCharacters.length === 0) {
    return "- none attached";
  }

  return context.attachedCharacters
    .map((character) => {
      const summary =
        character.behaviorPatterns[0]?.trim() ||
        character.motivation.trim() ||
        character.personality.trim() ||
        character.backstory.trim() ||
        "profile details are still sparse";
      return `- ${character.name || "Unnamed character"}: ${preview(summary, summary, 140)}`;
    })
    .join("\n");
}

function formatHistory(context: WritingAssistantRuntimeContext) {
  const messages = context.sessionMessages?.slice(-6) ?? [];

  if (messages.length === 0) {
    return "- no saved assistant turns yet";
  }

  return messages
    .map((message) => `- ${message.role}: ${preview(message.content, "empty message", 120)}`)
    .join("\n");
}

function formatWorldbuilding(context: WritingAssistantRuntimeContext) {
  const world = context.project.worldbuilding;
  const lines = [
    `Overview: ${preview(world.overview, "not written yet", 600)}`,
    `Rules: ${preview(world.rules, "not written yet", 600)}`,
    `History: ${preview(world.history, "not written yet", 600)}`,
    `Conflicts: ${preview(world.conflicts, "not written yet", 600)}`,
    `Factions: ${world.factions.length > 0 ? world.factions.slice(0, 12).join("; ") : "none"}`,
    `World timeline: ${world.timeline.length > 0 ? world.timeline.slice(0, 12).join("; ") : "none"}`,
    `Glossary: ${world.glossary.length > 0 ? world.glossary.slice(0, 12).join("; ") : "none"}`,
    `Open questions: ${world.openQuestions.length > 0 ? world.openQuestions.slice(0, 12).join("; ") : "none"}`,
  ];

  return lines.join("\n");
}

export function listCoreWritingAssistantTools(): WritingAssistantToolId[] {
  return [...CORE_TOOL_ORDER];
}

export function executeWritingAssistantTool(
  toolId: WritingAssistantToolId,
  context: WritingAssistantRuntimeContext,
): SkillToolExecutionRecord {
  switch (toolId) {
    case "project-overview":
      return {
        id: createId("tool_run"),
        label: "Project overview",
        output: [
          `Project: ${context.project.name}`,
          `Genre: ${context.project.genre || "unspecified"}`,
          `Description: ${preview(context.project.description, "no project description yet")}`,
          `Stage-2 premise: ${preview(context.project.snowflake.stage2OneParagraph, "not written yet")}`,
          `Counts: ${context.project.chapters.length} chapters, ${context.project.characters.length} characters, ${context.project.locations.length} locations, ${context.project.scenes.length} scenes`,
        ].join("\n"),
        summary: "High-level story framing and project scale.",
        toolId,
        warnings: [],
      };
    case "chapter-context":
      return {
        id: createId("tool_run"),
        label: "Chapter context",
        output: context.chapter
          ? [
              `Chapter title: ${context.chapter.title || "Untitled chapter"}`,
              `Chapter summary: ${preview(context.chapter.summary, "no chapter summary yet")}`,
              `Scene count in chapter: ${context.chapter.sceneIds.length}`,
            ].join("\n")
          : "No chapter is currently bound to this scene.",
        summary: "Current chapter title, summary, and scope.",
        toolId,
        warnings: context.chapter ? [] : ["No active chapter context found."],
      };
    case "worldbuilding":
      return {
        id: createId("tool_run"),
        label: "The World",
        output: formatWorldbuilding(context),
        summary: "Project worldbuilding bible from The World page.",
        toolId,
        warnings: [],
      };
    case "scene-context":
      return {
        id: createId("tool_run"),
        label: "Scene context",
        output: [
          `Scene title: ${context.title || context.scene?.title || "Untitled scene"}`,
          `Draft summary: ${preview(context.contextText, "the draft is still empty")}`,
          `Conflict: ${preview(context.scene?.conflict ?? "", "no explicit conflict recorded")}`,
          context.scene?.enrichment
            ? `Goal / Obstacle / Turn / Outcome: ${preview(
                [
                  context.scene.enrichment.goal,
                  context.scene.enrichment.obstacle,
                  context.scene.enrichment.turn,
                  context.scene.enrichment.outcome,
                ]
                  .filter(Boolean)
                  .join(" / "),
                "not enriched yet",
              )}`
            : "Goal / Obstacle / Turn / Outcome: not enriched yet",
        ].join("\n"),
        summary: "Current draft, conflict, and structural scene notes.",
        toolId,
        warnings: [],
      };
    case "scene-characters":
      return {
        id: createId("tool_run"),
        label: "Scene characters",
        output: formatCharacterList(context),
        summary: "Attached characters with the most relevant motivations or traits.",
        toolId,
        warnings: context.attachedCharacters.length > 0 ? [] : ["No characters attached to scene."],
      };
    case "scene-location":
      return {
        id: createId("tool_run"),
        label: "Scene location",
        output: context.location
          ? [
              `Location: ${context.location.name || "Unnamed location"}`,
              `Atmosphere: ${preview(context.location.atmosphere, "no atmosphere notes yet")}`,
              `Description: ${preview(context.location.description, "no location description yet")}`,
            ].join("\n")
          : "No location is attached to the current scene.",
        summary: "Primary setting notes for the active scene.",
        toolId,
        warnings: context.location ? [] : ["No scene location found."],
      };
    case "assistant-history":
      return {
        id: createId("tool_run"),
        label: "Assistant history",
        output: formatHistory(context),
        summary: "Recent assistant turns so the next answer stays coherent.",
        toolId,
        warnings: (context.sessionMessages?.length ?? 0) > 0 ? [] : ["No assistant history available."],
      };
    case "web-access":
      return {
        id: createId("tool_run"),
        label: "Web access protocol",
        output: [
          "Use web/search access if the active runtime exposes it.",
          "Search across public sources relevant to the user request, then summarize findings with source titles and URLs when available.",
          "If live access is not available in this runtime, say so explicitly and provide a search plan or query set instead of fabricating sources.",
          "Never copy long protected text; use short source-grounded facts, attribution, and original synthesis.",
        ].join("\n"),
        summary: "Built-in web research protocol and safety constraints.",
        toolId,
        warnings: ["This protocol requires a runtime web/search connector for live results."],
      };
    default: {
      const exhaustive: never = toolId;
      return exhaustive;
    }
  }
}
