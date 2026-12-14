import type {
  CharacterDetail,
  Stage4ExpandedParagraph,
  Stage6SynopsisSection,
} from "@kaminoval/domain";

export interface BuildStage7SceneCardsPromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  currentStage6Section: Stage6SynopsisSection;
  stage5CharacterDetails?: CharacterDetail[];
}

export interface BuildStage7SceneCardRegenerationPromptInput
  extends BuildStage7SceneCardsPromptInput {
  currentCard: {
    title: string;
    summary: string;
    characterNames: string[];
    conflict: string;
    outcome: string;
  };
}

function normalizeText(value?: string): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function withFallback(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}

function buildStage4Context(paragraphs?: Stage4ExpandedParagraph[]) {
  if (!paragraphs || paragraphs.length === 0) {
    return "No Stage 4 outline paragraphs are available yet.";
  }

  return paragraphs
    .map(
      (entry) =>
        `- id=${entry.id} | title=${entry.title} | content=${entry.content} | coreConflict=${entry.coreConflict} | outcome=${entry.outcome}`,
    )
    .join("\n");
}

function buildStage5CharacterContext(characters?: CharacterDetail[]) {
  if (!characters || characters.length === 0) {
    return "No Stage 5 character cards are available yet.";
  }

  return characters
    .map(
      (entry) =>
        `- id=${entry.id} | name=${entry.name} | role=${entry.role} | motivation=${entry.motivation} | conflict=${entry.conflict} | backstory=${entry.backstory} | arc=${entry.arc}`,
    )
    .join("\n");
}

function buildStage6SectionContext(section: Stage6SynopsisSection) {
  return [
    `- id=${section.id}`,
    `- sourceStage4ParagraphId=${section.sourceStage4ParagraphId}`,
    `- title=${section.title}`,
    `- summary=${section.summary}`,
    `- beats=${section.beats.join(" | ") || "None"}`,
    `- characterIds=${section.characterIds.join(" | ") || "None"}`,
    `- outcome=${section.outcome}`,
  ].join("\n");
}

function buildArrayJsonContract() {
  return [
    "Return only valid JSON.",
    "Output exactly one JSON array.",
    "The array must contain 2 to 4 objects.",
    'Each object must contain exactly these fields: "title", "summary", "characterNames", "conflict", "outcome".',
    '"title", "summary", "conflict", and "outcome" must be strings.',
    '"characterNames" must be an array of strings using the most relevant Stage 5 character names.',
    "Do not include markdown fences or extra commentary.",
  ].join(" ");
}

function buildObjectJsonContract() {
  return [
    "Return only valid JSON.",
    "Output exactly one object.",
    'The object must contain exactly these fields: "title", "summary", "characterNames", "conflict", "outcome".',
    '"title", "summary", "conflict", and "outcome" must be strings.',
    '"characterNames" must be an array of strings using the most relevant Stage 5 character names.',
    "Do not include markdown fences or extra commentary.",
  ].join(" ");
}

export function buildStage7SceneCardsPrompt(input: BuildStage7SceneCardsPromptInput) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );

  return {
    system: `You are a fiction development assistant. ${buildArrayJsonContract()}`,
    user: [
      "Task: Expand one Stage 6 segmented synopsis section into 2 to 4 Stage 7 scene cards.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 4 full outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      "Current Stage 6 section to split into scenes:",
      buildStage6SectionContext(input.currentStage6Section),
      "Stage 5 character cards:",
      buildStage5CharacterContext(input.stage5CharacterDetails),
      "Generate 2 to 4 concise scene cards that preserve this section's dramatic progression.",
      "Each scene should feel like one actionable story unit with a clear conflict and result.",
      'Return one strict JSON array. Each item must contain: "title", "summary", "characterNames", "conflict", "outcome".',
    ].join("\n"),
  };
}

export function buildStage7SceneCardRegenerationPrompt(
  input: BuildStage7SceneCardRegenerationPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );

  return {
    system: `You are a fiction development assistant. ${buildObjectJsonContract()}`,
    user: [
      "Task: Regenerate and improve one Stage 7 scene card while staying aligned with the same Stage 6 synopsis section.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 4 full outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      "Current Stage 6 section context:",
      buildStage6SectionContext(input.currentStage6Section),
      "Stage 5 character cards:",
      buildStage5CharacterContext(input.stage5CharacterDetails),
      "Current Stage 7 scene card draft:",
      `- title=${input.currentCard.title}`,
      `- summary=${input.currentCard.summary}`,
      `- characterNames=${input.currentCard.characterNames.join(" | ") || "None"}`,
      `- conflict=${input.currentCard.conflict}`,
      `- outcome=${input.currentCard.outcome}`,
      "Improve clarity, scene focus, and momentum without breaking continuity with the source Stage 6 section.",
      'Return one strict JSON object with: "title", "summary", "characterNames", "conflict", "outcome".',
    ].join("\n"),
  };
}

