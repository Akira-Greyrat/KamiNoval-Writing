export interface SnowflakePromptInput {
  projectName: string;
  genre?: string;
  premise?: string;
  currentText?: string;
}

export interface BuildSnowflakeStage2PromptInput extends SnowflakePromptInput {
  stage1OneSentence: string;
}

export interface SnowflakePromptResult {
  stage: 1 | 2;
  systemPrompt: string;
  userPrompt: string;
}

const SNOWFLAKE_SYSTEM_PROMPT =
  "You are a fiction development assistant. Return exactly 3 concise candidate suggestions, one per line, with no extra commentary.";

function normalizeText(value?: string): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function withFallback(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}

export function buildSnowflakeStage1Prompt(
  input: SnowflakePromptInput,
): SnowflakePromptResult {
  const projectName = withFallback(
    normalizeText(input.projectName),
    "Untitled project",
  );
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const premise = withFallback(
    normalizeText(input.premise),
    "No premise has been written yet.",
  );
  const currentText = normalizeText(input.currentText);

  return {
    stage: 1,
    systemPrompt: SNOWFLAKE_SYSTEM_PROMPT,
    userPrompt: [
      "Task: Generate Snowflake Method Stage 1 candidates.",
      "Write one-sentence story premises for a novel project.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Premise notes: ${premise}`,
      currentText ? `Current draft: ${currentText}` : null,
      "Each option should feel commercially readable, emotionally specific, and suitable for long-form fiction.",
      "Return exactly 3 options, one per line.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildSnowflakeStage2Prompt(
  input: BuildSnowflakeStage2PromptInput,
): SnowflakePromptResult {
  const projectName = withFallback(
    normalizeText(input.projectName),
    "Untitled project",
  );
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const premise = withFallback(
    normalizeText(input.premise),
    "No premise has been written yet.",
  );
  const stage1OneSentence = withFallback(
    normalizeText(input.stage1OneSentence),
    "No stage 1 sentence is available yet.",
  );
  const currentText = normalizeText(input.currentText);

  return {
    stage: 2,
    systemPrompt: SNOWFLAKE_SYSTEM_PROMPT,
    userPrompt: [
      "Task: Expand a Snowflake Method Stage 1 sentence into Stage 2 paragraph candidates.",
      "Write paragraph-length story summaries with escalating conflict, pressure, and a meaningful ending turn.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Premise notes: ${premise}`,
      `Stage 1 sentence: ${stage1OneSentence}`,
      currentText ? `Current draft: ${currentText}` : null,
      "Each option should stay focused on one protagonist arc and feel usable as a strong revision candidate.",
      "Return exactly 3 options, one per line.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
