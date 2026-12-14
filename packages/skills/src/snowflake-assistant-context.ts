import {
  SNOWFLAKE_STAGE_DEFINITIONS,
  normalizeSnowflakeStageOrder,
  normalizeTargetChapterCount,
  type SnowflakeStageDefinition,
  type SnowflakeStageId,
  type SnowflakeStageOrder,
} from "@kaminoval/domain";

export interface SnowflakeAssistantMessageLike {
  content?: unknown;
  role?: unknown;
}

export type SnowflakeAssistantProjectLike = object;

export interface PrepareSnowflakeAssistantPromptInput {
  maxContextCharacters?: number;
  optionCount?: number;
  project?: SnowflakeAssistantProjectLike | null;
  prompt?: string;
  sessionMessages?: readonly SnowflakeAssistantMessageLike[];
  stageId?: SnowflakeStageId | string;
  stageOrder?: SnowflakeStageOrder | number;
}

export interface SnowflakeAssistantPromptMessage {
  content: string;
  role: "system" | "user";
}

export interface SnowflakeAssistantPromptBundle {
  contextManifest: string[];
  messages: SnowflakeAssistantPromptMessage[];
  scope: "snowflake";
  stage: SnowflakeStageDefinition;
  systemPrompt: string;
  targetChapterCount: number;
  userPrompt: string;
}

interface Section {
  content: string;
  id: string;
  title: string;
}

const DEFAULT_MAX_CONTEXT_CHARACTERS = 18_000;
const MAX_TEXT = 900;
const MAX_LONG_TEXT = 1_800;
const MAX_LIST_ITEMS = 6;
const MAX_RELATIONSHIPS = 16;
const MAX_STAGE_SUMMARY = 520;
const SECRET_PATTERNS = [
  /\bsk-ant-[A-Za-z0-9_-]{8,}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\b(api[_-]?key|authorization|bearer|providerConfigs?|userKeyConfigs?)\b\s*[:=]\s*["']?[^"',\n<]+/gi,
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanText(value: unknown, maxLength = MAX_TEXT): string {
  if (typeof value !== "string") {
    return "";
  }

  const normalized = value.trim().replace(/\s+/g, " ");
  const redacted = SECRET_PATTERNS.reduce(
    (text, pattern) => text.replace(pattern, "[redacted-secret]"),
    normalized,
  );

  if (redacted.length <= maxLength) {
    return redacted;
  }

  return `${redacted.slice(0, Math.max(0, maxLength - 16)).trimEnd()}… [truncated]`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function line(
  label: string,
  value: unknown,
  fallback = "not specified",
): string {
  const text = cleanText(value);

  return `${label}: ${text || fallback}`;
}

function stageById(stageId: unknown): SnowflakeStageDefinition | null {
  return (
    SNOWFLAKE_STAGE_DEFINITIONS.find((stage) => stage.id === stageId) ?? null
  );
}

function stageByOrder(stageOrder: unknown): SnowflakeStageDefinition {
  const order = normalizeSnowflakeStageOrder(stageOrder);

  return (
    SNOWFLAKE_STAGE_DEFINITIONS.find((stage) => stage.order === order) ??
    SNOWFLAKE_STAGE_DEFINITIONS[0]
  );
}

function resolveStageDefinition(
  project: Record<string, unknown>,
  input: PrepareSnowflakeAssistantPromptInput,
): SnowflakeStageDefinition {
  if (input.stageId) {
    return stageById(input.stageId) ?? SNOWFLAKE_STAGE_DEFINITIONS[0];
  }

  if (input.stageOrder !== undefined) {
    return stageByOrder(input.stageOrder);
  }

  return stageByOrder(asRecord(project.snowflake).currentStage);
}

function stringifyPrimitive(value: unknown): string {
  if (typeof value === "string") {
    return cleanText(value, MAX_LONG_TEXT);
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return "";
}

function summarizeRecord(
  value: Record<string, unknown>,
  maxFields = 5,
): string {
  const fields = Object.entries(value)
    .filter(
      ([key]) =>
        !/api|key|secret|token|provider|baseUrl|authorization/i.test(key),
    )
    .map(([key, fieldValue]) => {
      if (Array.isArray(fieldValue)) {
        const items = fieldValue
          .map((entry) =>
            isRecord(entry)
              ? summarizeRecord(entry, 3)
              : stringifyPrimitive(entry),
          )
          .filter(Boolean)
          .slice(0, 3);

        return items.length > 0 ? `${key}: ${items.join(" / ")}` : "";
      }

      if (isRecord(fieldValue)) {
        const summary = summarizeRecord(fieldValue, 3);

        return summary ? `${key}: ${summary}` : "";
      }

      const text = stringifyPrimitive(fieldValue);

      return text ? `${key}: ${text}` : "";
    })
    .filter(Boolean)
    .slice(0, maxFields);

  return fields.join("; ");
}

function summarizeValue(value: unknown): string {
  if (Array.isArray(value)) {
    const items = value
      .map((entry, index) => {
        if (isRecord(entry)) {
          const title = cleanText(entry.title ?? entry.name ?? entry.id, 120);
          const summary = summarizeRecord(entry, 6);

          return `${index + 1}. ${title ? `${title}: ` : ""}${summary || "empty"}`;
        }

        return `${index + 1}. ${stringifyPrimitive(entry) || "empty"}`;
      })
      .slice(0, MAX_LIST_ITEMS);

    const suffix =
      value.length > MAX_LIST_ITEMS
        ? `\n- ${value.length - MAX_LIST_ITEMS} more omitted`
        : "";

    return items.length > 0
      ? `${items.join("\n")}${suffix}`
      : "not written yet";
  }

  if (isRecord(value)) {
    return summarizeRecord(value, 8) || "not written yet";
  }

  return stringifyPrimitive(value) || "not written yet";
}

function summarizeStage(
  snowflake: Record<string, unknown>,
  stage: SnowflakeStageDefinition,
): string {
  return `${stage.order}. ${stage.id} (${stage.valueKey}): ${cleanText(
    summarizeValue(snowflake[stage.valueKey]),
    MAX_STAGE_SUMMARY,
  )}`;
}

function summarizeUpcomingStage(stage: SnowflakeStageDefinition): string {
  return `${stage.order}. ${stage.id} (${cleanText(stage.label, 160)})`;
}

function projectOverview(project: Record<string, unknown>): Section {
  const snowflake = asRecord(project.snowflake);
  const targetChapterCount = normalizeTargetChapterCount(
    snowflake.targetChapterCount,
  );

  return {
    id: "project-overview",
    title: "Project overview",
    content: [
      "scope: snowflake",
      line("Project title", project.name, "Untitled project"),
      line("Project summary", project.description, "no summary yet"),
      line("Genre", project.genre),
      `targetChapterCount: ${targetChapterCount}`,
    ].join("\n"),
  };
}

function snowflakeStageContext(
  project: Record<string, unknown>,
  stage: SnowflakeStageDefinition,
): Section {
  const snowflake = asRecord(project.snowflake);
  const previousStages = SNOWFLAKE_STAGE_DEFINITIONS.filter(
    (candidate) => candidate.order < stage.order,
  );
  const nextStages = SNOWFLAKE_STAGE_DEFINITIONS.filter(
    (candidate) => candidate.order > stage.order,
  );

  return {
    id: "snowflake-stage",
    title: "Snowflake stage",
    content: [
      `<snowflake_stage id="${escapeXml(stage.id)}" order="${stage.order}" label="${escapeXml(
        cleanText(stage.label, 160),
      )}" valueKey="${escapeXml(stage.valueKey)}">`,
      `Current value:\n${summarizeValue(snowflake[stage.valueKey])}`,
      "Previous stages:",
      previousStages.length > 0
        ? previousStages
            .map((candidate) => `- ${summarizeStage(snowflake, candidate)}`)
            .join("\n")
        : "- none",
      "Next stages:",
      nextStages.length > 0
        ? nextStages
            .map((candidate) => `- ${summarizeUpcomingStage(candidate)}`)
            .join("\n")
        : "- none",
      "</snowflake_stage>",
    ].join("\n"),
  };
}

function characterNameById(
  project: Record<string, unknown>,
  characterId: string,
): string {
  const match = asArray(project.characters)
    .map(asRecord)
    .find((character) => character.id === characterId);

  return cleanText(match?.name, 120) || characterId;
}

function characterArchive(project: Record<string, unknown>): Section {
  const characters = asArray(project.characters).map(asRecord);
  const lines = characters.slice(0, MAX_LIST_ITEMS).map((character, index) => {
    const tags = asArray(character.flavorTags)
      .map(asRecord)
      .map((tag) => cleanText(tag.name, 80))
      .filter(Boolean)
      .slice(0, 4);
    const capabilities = asArray(character.capabilities)
      .map(asRecord)
      .map((capability) => cleanText(capability.name, 80))
      .filter(Boolean)
      .slice(0, 4);

    return [
      `${index + 1}. ${cleanText(character.name, 120) || "Unnamed character"} (${
        cleanText(character.id, 80) || "no-id"
      })`,
      line("   appearance", character.appearance, "not specified"),
      line("   personality", character.personality, "not specified"),
      line("   backstory", character.backstory, "not specified"),
      line("   motivation", character.motivation, "not specified"),
      tags.length > 0 ? `   flavorTags: ${tags.join(", ")}` : "",
      capabilities.length > 0 ? `   skills: ${capabilities.join(", ")}` : "",
      cleanText(character.promptTemplate, 500)
        ? `   promptTemplate: ${cleanText(character.promptTemplate, 500)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  });

  if (characters.length > MAX_LIST_ITEMS) {
    lines.push(
      `- ${characters.length - MAX_LIST_ITEMS} more characters omitted`,
    );
  }

  return {
    id: "character-archive",
    title: "Character archive",
    content:
      lines.length > 0 ? lines.join("\n\n") : "- no character archives yet",
  };
}

function relationshipGraph(project: Record<string, unknown>): Section {
  const relationships = asArray(project.characters)
    .map(asRecord)
    .flatMap((character) =>
      asArray(character.relationships)
        .map(asRecord)
        .map((relationship) => {
          const source =
            cleanText(character.name, 120) ||
            cleanText(character.id, 80) ||
            "Unknown";
          const targetId = cleanText(relationship.targetId, 120);
          const target = targetId
            ? characterNameById(project, targetId)
            : "Unknown";
          const history = asArray(relationship.history)
            .map((entry) => cleanText(entry, 200))
            .filter(Boolean)
            .slice(0, 3);
          const type = cleanText(relationship.type, 120) || "relationship";
          const intensity =
            typeof relationship.intensity === "number"
              ? `, intensity ${relationship.intensity}`
              : "";

          return `${source} -> ${target}: ${type}${intensity}${
            history.length > 0 ? `; history: ${history.join(" / ")}` : ""
          }`;
        }),
    )
    .filter(Boolean);

  const bounded = relationships.slice(0, MAX_RELATIONSHIPS);

  if (relationships.length > MAX_RELATIONSHIPS) {
    bounded.push(
      `- ${relationships.length - MAX_RELATIONSHIPS} more relationship facts omitted`,
    );
  }

  return {
    id: "relationship-graph",
    title: "Relationship graph facts",
    content:
      bounded.length > 0
        ? bounded.map((entry) => `- ${entry}`).join("\n")
        : "- no relationship graph edges yet",
  };
}

function worldbuilding(project: Record<string, unknown>): Section {
  const world = asRecord(project.worldbuilding);
  const worldLine = (label: string, value: unknown) => {
    const text = cleanText(value);
    return text ? `${label}: ${text}` : "";
  };
  const worldLines = [
    worldLine("overview", world.overview),
    worldLine("rules", world.rules),
    worldLine("history", world.history),
    asArray(world.factions).length > 0
      ? `factions: ${asArray(world.factions).map((entry) => cleanText(entry, 160)).filter(Boolean).join("; ")}`
      : "",
    worldLine("conflicts", world.conflicts),
    asArray(world.timeline).length > 0
      ? `timeline: ${asArray(world.timeline).map((entry) => cleanText(entry, 160)).filter(Boolean).join("; ")}`
      : "",
    asArray(world.glossary).length > 0
      ? `glossary: ${asArray(world.glossary).map((entry) => cleanText(entry, 160)).filter(Boolean).join("; ")}`
      : "",
    asArray(world.openQuestions).length > 0
      ? `openQuestions: ${asArray(world.openQuestions).map((entry) => cleanText(entry, 160)).filter(Boolean).join("; ")}`
      : "",
  ].filter(Boolean);
  const locationLines = asArray(project.locations)
    .map(asRecord)
    .slice(0, MAX_LIST_ITEMS)
    .map((location, index) =>
      [
        `${index + 1}. ${cleanText(location.name, 120) || "Unnamed location"}`,
        line("   description", location.description, "not specified"),
        line("   atmosphere", location.atmosphere, "not specified"),
        asArray(location.visualTags).length > 0
          ? `   visualTags: ${asArray(location.visualTags)
              .map((tag) => cleanText(tag, 80))
              .filter(Boolean)
              .slice(0, 6)
              .join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  const noteLines = asArray(project.workspaceItems)
    .map(asRecord)
    .filter((item) => item.kind !== "trash")
    .slice(0, 4)
    .map(
      (item, index) =>
        `Note ${index + 1}: ${cleanText(item.title, 120) || "Untitled"} — ${
          cleanText(item.body, 500) || "empty"
        }`,
    );
  const narrativeConnections = asArray(asRecord(project.narrative).connections)
    .map(asRecord)
    .slice(0, MAX_LIST_ITEMS)
    .map((connection, index) => {
      const label = cleanText(connection.label, 160) || "unlabeled connection";
      const type = cleanText(connection.type, 80) || "connection";
      const condition = cleanText(connection.condition, 240);

      return `${index + 1}. ${label} (${type})${condition ? ` if ${condition}` : ""}`;
    });
  const content = [
    worldLines.length > 0 ? ["World bible:", ...worldLines].join("\n") : "",
    ...locationLines,
    ...noteLines,
    narrativeConnections.length > 0
      ? [
          "Narrative graph facts:",
          ...narrativeConnections.map((entry) => `- ${entry}`),
        ].join("\n")
      : "",
  ].filter(Boolean);

  return {
    id: "worldbuilding",
    title: "Locations and worldbuilding",
    content:
      content.length > 0
        ? content.join("\n\n")
        : "- no locations or worldbuilding entries yet",
  };
}

function writingStyles(project: Record<string, unknown>): Section {
  const styles = asArray(project.writingStyles).map(asRecord);
  const activeStyleId = cleanText(project.activeWritingStyleId, 120);
  const ordered = [
    ...styles.filter((style) => cleanText(style.id, 120) === activeStyleId),
    ...styles.filter((style) => cleanText(style.id, 120) !== activeStyleId),
  ].slice(0, 3);
  const lines = ordered.map((style) => {
    const name = cleanText(style.name, 160) || "Unnamed style";
    const attributes = [
      line("summary", style.summary, "not specified"),
      line("pointOfView", style.pointOfView, "not specified"),
      line("tense", style.tense, "not specified"),
      line("narrativeDistance", style.narrativeDistance, "not specified"),
      line("sentenceRhythm", style.sentenceRhythm, "not specified"),
      line("diction", style.diction, "not specified"),
      line("imageryStyle", style.imageryStyle, "not specified"),
      line("dialogueStyle", style.dialogueStyle, "not specified"),
      line("pacing", style.pacing, "not specified"),
      cleanText(style.promptDirectives, 700)
        ? `directives: ${cleanText(style.promptDirectives, 700)}`
        : "",
      asArray(style.preferredPatterns).length > 0
        ? `preferredPatterns: ${asArray(style.preferredPatterns)
            .map((pattern) => cleanText(pattern, 160))
            .filter(Boolean)
            .slice(0, 5)
            .join(" / ")}`
        : "",
      asArray(style.avoidances).length > 0
        ? `avoidances: ${asArray(style.avoidances)
            .map((avoidance) => cleanText(avoidance, 160))
            .filter(Boolean)
            .slice(0, 5)
            .join(" / ")}`
        : "",
      asArray(style.sampleExcerpts).length > 0
        ? `referenceExcerpts: ${asArray(style.sampleExcerpts)
            .map((excerpt) => cleanText(excerpt, 220))
            .filter(Boolean)
            .slice(0, 3)
            .join(" / ")}`
        : cleanText(style.sampleExcerpt, 220)
          ? `referenceExcerpts: ${cleanText(style.sampleExcerpt, 220)}`
          : "",
    ].filter(Boolean);

    return [
      `<writing_style name="${escapeXml(name)}">`,
      ...attributes,
      "</writing_style>",
    ].join("\n");
  });

  const strategies = asArray(project.writingStrategies).map(asRecord);
  const activeStrategyId = cleanText(project.activeWritingStrategyId, 120);
  const activeStrategy = strategies.find(
    (strategy) => cleanText(strategy.id, 120) === activeStrategyId,
  );
  const guidance = activeStrategy ?? asRecord(project.writingGuidance);
  const guidanceLines = guidance
    ? [
        line("pacing", guidance.pacing, "balanced"),
        line("narrative order", guidance.narrativeOrder, "chronological"),
        line("scene-summary balance", guidance.sceneSummaryBalance, "scene-led"),
        line("scene density", guidance.sceneDensity, "moderate"),
        line("turn density", guidance.turnDensity, "moderate"),
        asArray(guidance.techniques).length > 0
          ? `techniques: ${asArray(guidance.techniques)
              .map((technique) => cleanText(technique, 120))
              .filter(Boolean)
              .join(" / ")}`
          : "",
        activeStrategy
          ? `selected chapter strategy: ${cleanText(activeStrategy.name, 160) || "Unnamed strategy"}`
          : "selected chapter strategy: none (using project default)",
        cleanText(guidance.customDirective, 700)
          ? `additional direction: ${cleanText(guidance.customDirective, 700)}`
          : "",
      ].filter(Boolean)
    : [];

  return {
    id: "writing-style",
    title: "Writing style profiles",
    content: [
      guidanceLines.length > 0
        ? ["<writing_guidance>", ...guidanceLines, "</writing_guidance>"].join("\n")
        : "",
      lines.length > 0 ? lines.join("\n\n") : "- no writing style profiles yet",
    ].filter(Boolean).join("\n\n"),
  };
}

function conversationSummary(
  messages: readonly SnowflakeAssistantMessageLike[] | undefined,
): Section {
  const lines = (messages ?? [])
    .slice(-6)
    .map((message) => {
      const role = cleanText(message.role, 32) || "message";
      const content = cleanText(message.content, 360);

      return content ? `- ${role}: ${content}` : "";
    })
    .filter(Boolean);

  return {
    id: "recent-snowflake-assistant-session",
    title: "Recent snowflake assistant session",
    content:
      lines.length > 0
        ? lines.join("\n")
        : "- no prior snowflake assistant messages in this session",
  };
}

function sectionBlock(section: Section): string {
  return [
    `<context id="${escapeXml(section.id)}" title="${escapeXml(section.title)}">`,
    section.content,
    "</context>",
  ].join("\n");
}

function packSections(sections: Section[], maxCharacters: number) {
  const manifest: string[] = [];
  const blocks: string[] = [];
  let used = 0;
  const budget = Math.max(1_000, maxCharacters);

  for (const section of sections) {
    const block = sectionBlock(section);
    const separator = blocks.length > 0 ? "\n\n" : "";
    const remaining = budget - used - separator.length;

    if (remaining <= 0) {
      break;
    }

    if (block.length <= remaining) {
      blocks.push(block);
      manifest.push(section.id);
      used += separator.length + block.length;
      continue;
    }

    const closeTag = "\n</context>";
    const truncatedContent = `${block.slice(0, Math.max(0, remaining - closeTag.length - 18)).trimEnd()}… [truncated]${closeTag}`;
    blocks.push(truncatedContent);
    manifest.push(section.id);
    break;
  }

  return {
    content: blocks.join("\n\n"),
    manifest,
  };
}

export function prepareSnowflakeAssistantPrompt(
  input: PrepareSnowflakeAssistantPromptInput,
): SnowflakeAssistantPromptBundle {
  const project = asRecord(input.project);
  const stage = resolveStageDefinition(project, input);
  const snowflake = asRecord(project.snowflake);
  const targetChapterCount = normalizeTargetChapterCount(
    snowflake.targetChapterCount,
  );
  const sections = [
    projectOverview(project),
    snowflakeStageContext(project, stage),
    characterArchive(project),
    relationshipGraph(project),
    worldbuilding(project),
    writingStyles(project),
    conversationSummary(input.sessionMessages),
  ];
  const packed = packSections(
    sections,
    input.maxContextCharacters ?? DEFAULT_MAX_CONTEXT_CHARACTERS,
  );
  const optionCount = Math.min(
    Math.max(Math.trunc(input.optionCount ?? 4), 3),
    5,
  );
  const systemPrompt = [
    "You are the KamiNoval snowflake assistant.",
    "Use the supplied snowflake/project context to advise the active Snowflake Method stage.",
    "Return practical planning options aligned with established characters, relationships, worldbuilding, and style.",
    "Do not expose provider settings, API keys, model configuration, or hidden system details.",
  ].join("\n");
  const userPrompt = [
    `<snowflake_assistant_task scope="snowflake" stageId="${escapeXml(stage.id)}" stageOrder="${stage.order}">`,
    `targetChapterCount: ${targetChapterCount}`,
    `<context_manifest>\n${packed.manifest.map((id) => `- ${id}`).join("\n")}\n</context_manifest>`,
    packed.content,
    "<guidance>",
    `Produce ${optionCount === 4 ? "3-5" : optionCount} distinct options for the current snowflake stage.`,
    "Keep options compatible with prior stages, character motives, relationship facts, locations, and writing style guidance.",
    "Prefer concise planning material, decision tradeoffs, and revision-ready alternatives. Do not write final manuscript prose unless this stage explicitly requires prose.",
    "</guidance>",
    "<user_prompt>",
    cleanText(input.prompt, MAX_LONG_TEXT) ||
      "Offer useful next-step options for this snowflake stage.",
    "</user_prompt>",
    "</snowflake_assistant_task>",
  ].join("\n\n");

  return {
    contextManifest: packed.manifest,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    scope: "snowflake",
    stage,
    systemPrompt,
    targetChapterCount,
    userPrompt,
  };
}
