export interface BuildStage3CharacterPromptInput {
  projectName: string;
  genre?: string;
  stage1OneSentence: string;
  stage2OneParagraph: string;
}

function normalizeText(value?: string): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function withFallback(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}

export function buildStage3CharacterPrompt(
  input: BuildStage3CharacterPromptInput,
) {
  const projectName = withFallback(
    normalizeText(input.projectName),
    "Untitled project",
  );
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage1OneSentence = withFallback(
    normalizeText(input.stage1OneSentence),
    "No stage 1 sentence is available yet.",
  );
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No stage 2 paragraph is available yet.",
  );

  return {
    systemPrompt:
      'You are a fiction development assistant. Return only valid JSON. Output an array of 3 to 5 objects. Each object must contain exactly these string fields: "name", "role", "motivation", "conflict", "summary". Do not include markdown fences or extra commentary.',
    userPrompt: [
      "Task: Generate 3 to 5 Snowflake Stage 3 character summaries for a novel.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 1 summary: ${stage1OneSentence}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Make the cast feel story-specific and dramatically useful.",
      "Include at least one protagonist-facing role and at least one pressure-generating or oppositional role.",
      'Return a JSON array where each object has: "name", "role", "motivation", "conflict", "summary".',
    ].join("\n"),
  };
}
