import { AiResponseError } from "./errors";
import { isDeepSeekAnthropicCompatibleUrl } from "./endpoint-urls";
import type { GenerateTextInput } from "./types";

/**
 * DeepSeek reasoning models share a single output budget between hidden
 * thinking and the visible answer on their Anthropic-compatible endpoint.
 * Small UI defaults such as 800 or 3,600 tokens can therefore finish thinking
 * before a single visible character is emitted. Keep ordinary interactive work
 * at a safe baseline; chapter routes already supply their larger first-pass
 * budget.
 */
export const DEEPSEEK_V4_VISIBLE_TEXT_MIN_TOKENS = 64_000;

function configuredOutputTokens(input: GenerateTextInput) {
  return Math.max(0, Math.trunc(input.maxTokens ?? 0));
}

/**
 * Model IDs returned by DeepSeek's catalog that support the Anthropic
 * thinking protocol. `deepseek-flash` is a first-class catalog ID rather than
 * a `deepseek-v4-*` alias, so do not rely on the V4 prefix alone here.
 */
export function isDeepSeekAnthropicThinkingModel(model: string) {
  const normalized = model.trim().toLowerCase();

  return (
    normalized === "deepseek-flash" || normalized.startsWith("deepseek-v4-")
  );
}

export function usesDeepSeekAnthropicThinking(input: GenerateTextInput) {
  return (
    (input.provider === "anthropic" || input.provider === "deepseek") &&
    isDeepSeekAnthropicCompatibleUrl(input.baseUrl) &&
    isDeepSeekAnthropicThinkingModel(input.model) &&
    input.reasoningProtocol !== "none" &&
    input.reasoningEffort !== "off"
  );
}

export function applyThinkingOutputBudget(
  input: GenerateTextInput,
): GenerateTextInput {
  if (
    !usesDeepSeekAnthropicThinking(input) ||
    configuredOutputTokens(input) >= DEEPSEEK_V4_VISIBLE_TEXT_MIN_TOKENS
  ) {
    return input;
  }

  return {
    ...input,
    maxTokens: DEEPSEEK_V4_VISIBLE_TEXT_MIN_TOKENS,
  };
}

/**
 * The Anthropic-compatible DeepSeek endpoint can occasionally complete a
 * thinking response without emitting its final text block, even at the
 * largest supported output ceiling. Preserve the user's default thinking
 * setting for normal work, but make one final prose-only recovery request
 * when that precise provider failure occurs.
 */
export function visibleTextRecoveryInput(
  input: GenerateTextInput,
  error: unknown,
): GenerateTextInput | null {
  const isVisibleTextMissing =
    error instanceof AiResponseError &&
    (error.code === "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT" ||
      error.code === "AI_RESPONSE_NO_VISIBLE_TEXT");

  if (!isVisibleTextMissing || !usesDeepSeekAnthropicThinking(input)) {
    return null;
  }

  return {
    ...input,
    reasoningEffort: "off",
  };
}
