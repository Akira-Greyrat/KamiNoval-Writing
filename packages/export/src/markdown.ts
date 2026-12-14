import type { Character, DialoguePlanNode, Location, ProjectData, Scene } from "@kaminoval/domain";

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/gu, "\\|");
}

function trimOrFallback(value: string, fallback = "Not specified."): string {
  const trimmed = value.trim();
  return trimmed || fallback;
}

function renderBulletList(items: string[], emptyLabel = "None."): string {
  if (items.length === 0) {
    return emptyLabel;
  }

  return items.map((item) => `- ${item}`).join("\n");
}

function renderDefinitionLine(label: string, value: string): string {
  return `- ${label}: ${trimOrFallback(value)}`;
}

function renderCharacterPeriods(character: Character): string {
  if (character.periods.length === 0) {
    return "## Periods\n\nNone.\n";
  }

  return [
    "## Periods",
    "",
    ...character.periods.flatMap((period) => {
      const skillChanges =
        period.skillChanges.length === 0
          ? ["- None."]
          : period.skillChanges.map((change) => {
              const tags = change.newTags.join(", ") || "no tags";
              return `- ${change.target}: level ${change.newLevel} (${tags})`;
            });

      return [
        `### ${trimOrFallback(period.name, "Unnamed period")}`,
        "",
        renderDefinitionLine("Trigger condition", period.triggerCondition),
        `- Trigger automatically: ${period.triggerAuto ? "Yes" : "No"}`,
        renderDefinitionLine("Personality shift", period.personalityShift),
        renderDefinitionLine("Prompt modifier", period.promptModifier),
        "- Key events:",
        renderBulletList(period.keyEvents),
        "- Skill changes:",
        ...skillChanges,
        "",
      ];
    }),
  ].join("\n");
}

function renderCharacterRelationships(character: Character): string {
  if (character.relationships.length === 0) {
    return "## Relationships\n\nNone.\n";
  }

  return [
    "## Relationships",
    "",
    ...character.relationships.flatMap((relationship) => [
      `### ${trimOrFallback(relationship.targetId, "Unknown target")}`,
      "",
      `- Type: ${trimOrFallback(relationship.type)}`,
      `- Intensity: ${relationship.intensity}`,
      "- Shared history:",
      renderBulletList(relationship.history),
      "",
    ]),
  ].join("\n");
}

export function renderCharacterMarkdown(character: Character): string {
  const capabilities =
    character.capabilities.length === 0
      ? "## Capabilities\n\nNone.\n"
      : [
          "## Capabilities",
          "",
          ...character.capabilities.flatMap((capability) => [
            `### ${trimOrFallback(capability.name, "Unnamed capability")}`,
            "",
            `- Level: ${capability.level}`,
            renderDefinitionLine("Description", capability.description),
            "- Unlocks:",
            renderBulletList(capability.unlocks),
            "",
          ]),
        ].join("\n");

  const flavorTags =
    character.flavorTags.length === 0
      ? "## Flavor tags\n\nNone.\n"
      : [
          "## Flavor tags",
          "",
          ...character.flavorTags.map(
            (tag) =>
              `- ${trimOrFallback(tag.name, "Unnamed tag")} (intensity ${tag.intensity}): ${trimOrFallback(tag.description)}`,
          ),
          "",
        ].join("\n");

  return [
    `# ${trimOrFallback(character.name, "Unnamed character")}`,
    "",
    "## Overview",
    "",
    renderDefinitionLine("ID", character.id),
    renderDefinitionLine("Appearance", character.appearance),
    renderDefinitionLine("Personality", character.personality),
    renderDefinitionLine("Backstory", character.backstory),
    renderDefinitionLine("Motivation", character.motivation),
    character.behaviorPatterns.length > 0
      ? ["## Behavior patterns", "", ...character.behaviorPatterns.map((pattern) => `- ${pattern}`)].join("\n")
      : "## Behavior patterns\n\n- None.",
    character.promptTemplate
      ? renderDefinitionLine("Prompt template", character.promptTemplate)
      : "- Prompt template: None.",
    "",
    flavorTags,
    capabilities,
    renderCharacterPeriods(character),
    renderCharacterRelationships(character),
  ]
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trimEnd()
    .concat("\n");
}

export function renderLocationMarkdown(location: Location): string {
  return [
    `# ${trimOrFallback(location.name, "Unnamed location")}`,
    "",
    "## Overview",
    "",
    renderDefinitionLine("ID", location.id),
    renderDefinitionLine("Description", location.description),
    renderDefinitionLine("Atmosphere", location.atmosphere),
    "",
    "## Visual tags",
    "",
    renderBulletList(location.visualTags),
    "",
    "## Connected locations",
    "",
    renderBulletList(location.connectedTo),
    "",
  ].join("\n");
}

function renderSceneCharacters(scene: Scene): string {
  if (scene.characters.length === 0) {
    return "## Scene cast\n\nNone.\n";
  }

  return [
    "## Scene cast",
    "",
    ...scene.characters.flatMap((character) => [
      `### ${trimOrFallback(character.characterId, "Unknown character")}`,
      "",
      renderDefinitionLine("Active period", character.activePeriod),
      renderDefinitionLine("Emotional state", character.emotionalState),
      "- Goals:",
      renderBulletList(character.goals),
      "- Constraints:",
      renderBulletList(character.constraints),
      "",
    ]),
  ].join("\n");
}

function renderDialoguePlanNode(node: DialoguePlanNode): string[] {
  return [
    `### ${trimOrFallback(node.characterId, "Unknown speaker")}`,
    "",
    renderDefinitionLine("Intent", node.intent),
    renderDefinitionLine("Subtext", node.subtext),
    renderDefinitionLine("Emotional shift", node.emotionalShift),
    renderDefinitionLine("Information", node.information),
    renderDefinitionLine("Example line", node.exampleLine),
    "",
  ];
}

function renderDialoguePlan(scene: Scene): string {
  if (!scene.dialoguePlan) {
    return "## Dialogue plan\n\nNone.\n";
  }

  return [
    "## Dialogue plan",
    "",
    renderDefinitionLine("Objective", scene.dialoguePlan.objective),
    renderDefinitionLine("Pacing", scene.dialoguePlan.pacing),
    "",
    ...scene.dialoguePlan.nodes.flatMap(renderDialoguePlanNode),
    "### Notes",
    "",
    renderBulletList(scene.dialoguePlan.notes),
    "",
  ].join("\n");
}

export function renderSceneMarkdown(scene: Scene): string {
  const enrichment = scene.enrichment
    ? [
        "## Enrichment",
        "",
        renderDefinitionLine("Goal", scene.enrichment.goal),
        renderDefinitionLine("Obstacle", scene.enrichment.obstacle),
        renderDefinitionLine("Turn", scene.enrichment.turn),
        renderDefinitionLine("Outcome", scene.enrichment.outcome),
        "",
      ].join("\n")
    : "## Enrichment\n\nNone.\n";
  const connections =
    scene.connections.length === 0
      ? "None."
      : scene.connections
          .map(
            (connection) =>
              `- ${connection.targetSceneId} (${connection.type}): ${trimOrFallback(connection.label)}; condition: ${trimOrFallback(connection.condition)}`,
          )
          .join("\n");

  return [
    `# ${trimOrFallback(scene.title, "Untitled scene")}`,
    "",
    "## Overview",
    "",
    renderDefinitionLine("ID", scene.id),
    renderDefinitionLine("Location ID", scene.locationId),
    renderDefinitionLine("Granularity", scene.granularity),
    renderDefinitionLine("Dialogue mode", scene.dialogueMode),
    renderDefinitionLine("Context", scene.context),
    renderDefinitionLine("Conflict", scene.conflict),
    "",
    enrichment,
    renderSceneCharacters(scene),
    renderDialoguePlan(scene),
    "## Dialogue script",
    "",
    trimOrFallback(scene.dialogueScript),
    "",
    "## Scene connections",
    "",
    connections,
    "",
  ].join("\n");
}

export function renderProjectReadme(
  project: ProjectData,
  sections: {
    characterEntries: Array<{ title: string; path: string }>;
    locationEntries: Array<{ title: string; path: string }>;
    sceneEntries: Array<{ title: string; path: string }>;
  },
): string {
  const link = (title: string, path: string) =>
    `- [${escapeMarkdownCell(title)}](${encodeURI(path)})`;
  const sceneSummaryTable = sections.sceneEntries.length
    ? [
        "| Order | Scene | File |",
        "| --- | --- | --- |",
        ...sections.sceneEntries.map((entry, index) => {
          const fileName = entry.path.split("/").pop() ?? entry.path;
          return `| ${index + 1} | ${escapeMarkdownCell(entry.title)} | [${escapeMarkdownCell(fileName)}](${encodeURI(entry.path)}) |`;
        }),
      ].join("\n")
    : "No scenes exported.";

  return [
    `# ${trimOrFallback(project.name, "Untitled project")}`,
    "",
    trimOrFallback(project.description, "No project description provided."),
    "",
    "## Snapshot",
    "",
    `- Project ID: ${project.id}`,
    `- Genre: ${trimOrFallback(project.genre)}`,
    `- Status: ${project.status}`,
    `- Created at: ${project.createdAt}`,
    `- Modified at: ${project.modifiedAt}`,
    `- Snowflake stage: ${project.snowflake.currentStage}`,
    "",
    "## Snowflake summary",
    "",
    "### Stage 1",
    "",
    trimOrFallback(project.snowflake.stage1OneSentence),
    "",
    "### Stage 2",
    "",
    trimOrFallback(project.snowflake.stage2OneParagraph),
    "",
    "## Exported files",
    "",
    "### Characters",
    "",
    sections.characterEntries.length
      ? sections.characterEntries.map((entry) => link(entry.title, entry.path)).join("\n")
      : "No characters exported.",
    "",
    "### Locations",
    "",
    sections.locationEntries.length
      ? sections.locationEntries.map((entry) => link(entry.title, entry.path)).join("\n")
      : "No locations exported.",
    "",
    "### Scenes",
    "",
    sceneSummaryTable,
    "",
    "## Included source file",
    "",
    "- [project.json](project.json)",
    "",
  ].join("\n");
}
