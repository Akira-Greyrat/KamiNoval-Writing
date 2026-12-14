export interface BuildStage4ExpandedParagraphPromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries?: Array<{
    name: string;
    role: string;
    summary: string;
  }>;
}

function normalizeText(value?: string): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function withFallback(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}

export function buildStage4ExpandedParagraphPrompt(
  input: BuildStage4ExpandedParagraphPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );
  const castPreview =
    input.stage3CharacterSummaries && input.stage3CharacterSummaries.length > 0
      ? input.stage3CharacterSummaries
          .map((entry) => {
            const parts = [entry.name, entry.role, entry.summary].filter(Boolean);
            return `- ${parts.join(" | ")}`;
          })
          .join("\n")
      : "No Stage 3 cast context is available.";

  return {
    systemPrompt:
      'You are a fiction development assistant. Return only valid JSON. Output an array of 3 to 5 objects. Each object must contain exactly these string fields: "title", "content", "coreConflict", "outcome". Do not include markdown fences or extra commentary.',
    userPrompt: [
      "Task: Expand a Snowflake Stage 2 story paragraph into 3 to 5 Stage 4 outline paragraphs.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      "Available cast context:",
      castPreview,
      "Each paragraph should move the story forward and build on the previous one.",
      'Return a JSON array where each object has: "title", "content", "coreConflict", "outcome".',
    ].join("\n"),
  };
}
