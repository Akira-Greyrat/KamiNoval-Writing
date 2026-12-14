const MIN_CHAPTER_TOKENS = 32_000;
const MAX_CHAPTER_TOKENS = 32_000;
const ANTHROPIC_COMPATIBLE_THINKING_CHAPTER_TOKENS = 64_000;
const DEEPSEEK_V4_THINKING_CHAPTER_TOKENS = 64_000;
const MIN_CHAPTER_GENERATION_TIMEOUT_MS = 30 * 60 * 1000;

interface ChapterGenerationModelOptions {
  model?: string;
  provider?: string;
  reasoningProtocol?: string;
}

function isAnthropicCompatibleThinkingChapter(
  options?: ChapterGenerationModelOptions,
) {
  return (
    options?.provider === "anthropic" &&
    options.reasoningProtocol !== "none"
  );
}

function isDeepSeekV4ThinkingChapter(options?: ChapterGenerationModelOptions) {
  return (
    isAnthropicCompatibleThinkingChapter(options) &&
    options?.model?.trim().toLowerCase().startsWith("deepseek-v4-")
  );
}

/**
 * Chapter prose needs room for both a reasoning pass and the manuscript itself.
 * Anthropic-compatible reasoning models can otherwise spend the full allowance
 * before they emit their first visible text block.
 */
export function chapterMaxTokens(
  maxTokens: number,
  maximumWordCount: number,
  options?: ChapterGenerationModelOptions,
) {
  if (isDeepSeekV4ThinkingChapter(options)) {
    return Math.max(
      maxTokens,
      DEEPSEEK_V4_THINKING_CHAPTER_TOKENS,
      Math.ceil(maximumWordCount * 1.8),
    );
  }

  if (isAnthropicCompatibleThinkingChapter(options)) {
    return Math.max(
      maxTokens,
      ANTHROPIC_COMPATIBLE_THINKING_CHAPTER_TOKENS,
      Math.ceil(maximumWordCount * 1.8),
    );
  }

  return Math.min(
    MAX_CHAPTER_TOKENS,
    Math.max(maxTokens, MIN_CHAPTER_TOKENS, Math.ceil(maximumWordCount * 1.8)),
  );
}

/**
 * The real DeepSeek V4 chapter chain finishes inside a 64k output cap. Do not
 * escalate the cap after a no-text response: the shared provider layer makes
 * one prose-only recovery at the same budget instead.
 */
export function chapterRetryMaxTokens(
  currentMaxTokens: number,
  error: unknown,
  options?: ChapterGenerationModelOptions,
) {
  const exhaustedBeforeText =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT";

  if (!exhaustedBeforeText) return null;

  if (
    isDeepSeekV4ThinkingChapter(options)
  ) {
    return null;
  }

  // Custom Anthropic-compatible gateways do not reliably preserve the model
  // identifier. The provider error is the reliable signal: retry every chapter
  // once with a larger, but still conservative, prose-and-reasoning budget.
  if (currentMaxTokens < ANTHROPIC_COMPATIBLE_THINKING_CHAPTER_TOKENS) {
    return ANTHROPIC_COMPATIBLE_THINKING_CHAPTER_TOKENS;
  }

  return null;
}

/** Long-form prose can include a full reasoning pass before the manuscript. */
export function chapterGenerationTimeoutMs(configuredTimeoutMs: number) {
  return Math.max(configuredTimeoutMs, MIN_CHAPTER_GENERATION_TIMEOUT_MS);
}
