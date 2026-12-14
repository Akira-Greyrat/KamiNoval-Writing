import type {
  CharacterDetail,
  Stage3CharacterSummary,
  Stage4ExpandedParagraph,
} from "@kaminoval/domain";

export interface BuildStage6SynopsisSectionPromptInput {
  projectName: string;
  genre?: string;
  stage1OneSentence: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries?: Stage3CharacterSummary[];
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  currentStage4Paragraph: Stage4ExpandedParagraph;
  stage5CharacterDetails?: CharacterDetail[];
}

export interface BuildStage6SynopsisSectionRegenerationPromptInput
  extends BuildStage6SynopsisSectionPromptInput {
  currentSection: {
    title: string;
    summary: string;
    beats: string[];
    characterNames: string[];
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

function buildStage3Context(summaries?: Stage3CharacterSummary[]) {
  if (!summaries || summaries.length === 0) {
    return "No Stage 3 character summaries are available yet.";
  }

  return summaries
    .map(
      (entry) =>
        `- id=${entry.id} | name=${entry.name} | role=${entry.role} | motivation=${entry.motivation} | conflict=${entry.conflict} | summary=${entry.summary}`,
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

function buildStrictJsonContract() {
  return [
    "Return only valid JSON.",
    "Output exactly one object.",
    'The object must contain exactly these fields: "title", "summary", "beats", "characterNames", "outcome".',
    '"title", "summary", and "outcome" must be strings.',
    '"beats" must be an array of 2 to 4 strings.',
    '"characterNames" must be an array of strings using the most relevant Stage 5 character names.',
    "Do not include markdown fences or extra commentary.",
  ].join(" ");
}

export function buildStage6SynopsisSectionPrompt(
  input: BuildStage6SynopsisSectionPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage1OneSentence = withFallback(
    normalizeText(input.stage1OneSentence),
    "No Stage 1 sentence is available yet.",
  );
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );

  return {
    system: `You are a fiction development assistant. ${buildStrictJsonContract()}`,
    user: [
      "Task: Expand one Stage 4 outline paragraph into a Stage 6 segmented synopsis section.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 1 sentence: ${stage1OneSentence}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 3 character summaries:",
      buildStage3Context(input.stage3CharacterSummaries),
      "Stage 4 full outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      "Current Stage 4 paragraph to expand:",
      `- id=${input.currentStage4Paragraph.id} | title=${input.currentStage4Paragraph.title} | content=${input.currentStage4Paragraph.content} | coreConflict=${input.currentStage4Paragraph.coreConflict} | outcome=${input.currentStage4Paragraph.outcome}`,
      "Stage 5 character cards:",
      buildStage5CharacterContext(input.stage5CharacterDetails),
      "Write a concise but vivid segmented synopsis section for this current Stage 4 paragraph.",
      "The section should preserve the paragraph's conflict and outcome, and use 2 to 4 story beats.",
      'Return one strict JSON object with: "title", "summary", "beats", "characterNames", "outcome".',
    ].join("\n"),
  };
}

export function buildStage6SynopsisSectionRegenerationPrompt(
  input: BuildStage6SynopsisSectionRegenerationPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage1OneSentence = withFallback(
    normalizeText(input.stage1OneSentence),
    "No Stage 1 sentence is available yet.",
  );
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );

  return {
    system: `You are a fiction development assistant. ${buildStrictJsonContract()}`,
    user: [
      "Task: Regenerate and improve one Stage 6 segmented synopsis section while staying aligned with the same Stage 4 source paragraph.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 1 sentence: ${stage1OneSentence}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Stage 3 character summaries:",
      buildStage3Context(input.stage3CharacterSummaries),
      "Stage 4 full outline context:",
      buildStage4Context(input.stage4ExpandedParagraphs),
      "Current Stage 4 paragraph to expand:",
      `- id=${input.currentStage4Paragraph.id} | title=${input.currentStage4Paragraph.title} | content=${input.currentStage4Paragraph.content} | coreConflict=${input.currentStage4Paragraph.coreConflict} | outcome=${input.currentStage4Paragraph.outcome}`,
      "Stage 5 character cards:",
      buildStage5CharacterContext(input.stage5CharacterDetails),
      "Current Stage 6 section draft:",
      `- title=${input.currentSection.title}`,
      `- summary=${input.currentSection.summary}`,
      `- beats=${input.currentSection.beats.join(" | ") || "None"}`,
      `- characterNames=${input.currentSection.characterNames.join(" | ") || "None"}`,
      `- outcome=${input.currentSection.outcome}`,
      "Improve clarity, continuity, and dramatic progression without changing the source paragraph's role in the story.",
      'Return one strict JSON object with: "title", "summary", "beats", "characterNames", "outcome".',
    ].join("\n"),
  };
}

export const buildStage6SegmentedSynopsisPrompt = buildStage6SynopsisSectionPrompt;
export const buildStage6RegenerateSectionPrompt =
  buildStage6SynopsisSectionRegenerationPrompt;
