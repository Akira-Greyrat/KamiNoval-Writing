import type { Stage3CharacterSummary, Stage4ExpandedParagraph } from "@kaminoval/domain";

export interface BuildStage5AllCardsPromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries: Stage3CharacterSummary[];
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
}

export interface BuildStage5SingleCardPromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  currentCard: {
    name: string;
    role: string;
    motivation: string;
    conflict: string;
    backstory: string;
    arc: string;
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
    .map((entry) => `- ${entry.title}: ${entry.content} | Conflict: ${entry.coreConflict} | Outcome: ${entry.outcome}`)
    .join("\n");
}

export function buildStage5AllCardsPrompt(
  input: BuildStage5AllCardsPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );
  const castContext = input.stage3CharacterSummaries
    .map(
      (entry) =>
        `- id=${entry.id} | name=${entry.name} | role=${entry.role} | motivation=${entry.motivation} | conflict=${entry.conflict} | summary=${entry.summary}`,
    )
    .join("\n");

  return {
    systemPrompt:
      'You are a fiction development assistant. Return only valid JSON. Output an array of objects. Each object must contain exactly these string fields: "sourceStage3SummaryId", "name", "role", "motivation", "conflict", "backstory", "arc". Preserve each sourceStage3SummaryId exactly as provided. Do not include markdown fences or extra commentary.',
    userPrompt: [
      "Task: Expand Stage 3 cast summaries into Stage 5 lightweight character cards.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 4 outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      "Stage 3 cast summaries:",
      castContext,
      'Return one JSON object per Stage 3 entry with: "sourceStage3SummaryId", "name", "role", "motivation", "conflict", "backstory", "arc".',
    ].join("\n"),
  };
}

export function buildStage5SingleCardPrompt(
  input: BuildStage5SingleCardPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );

  return {
    systemPrompt:
      'You are a fiction development assistant. Return only valid JSON. Output exactly one object with these string fields: "name", "role", "motivation", "conflict", "backstory", "arc". Do not include markdown fences or extra commentary.',
    userPrompt: [
      "Task: Regenerate and improve one Stage 5 character card while preserving the same character identity.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 4 outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      `Current card name: ${input.currentCard.name}`,
      `Current role: ${input.currentCard.role}`,
      `Current motivation: ${input.currentCard.motivation}`,
      `Current conflict: ${input.currentCard.conflict}`,
      `Current backstory: ${input.currentCard.backstory}`,
      `Current arc: ${input.currentCard.arc}`,
      'Return one JSON object with: "name", "role", "motivation", "conflict", "backstory", "arc".',
    ].join("\n"),
  };
}
