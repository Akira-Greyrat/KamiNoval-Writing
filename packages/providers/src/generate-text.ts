import { AiConfigurationError } from "./errors";
import { isDeepSeekAnthropicCompatibleUrl } from "./endpoint-urls";
import {
  generateWithAnthropic,
  generateWithDeepSeekAnthropic,
} from "./providers/anthropic";
import {
  generateWithDeepSeek,
  generateWithOpenAiCompatible,
} from "./providers/deepseek";
import { applyAiRuntimeBehavior } from "./runtime-behavior";
import {
  applyThinkingOutputBudget,
  visibleTextRecoveryInput,
} from "./thinking-output-budget";
import type { GenerateTextInput, GenerateTextResult } from "./types";

async function generateOnce(
  input: GenerateTextInput,
): Promise<GenerateTextResult> {
  switch (input.provider) {
    case "anthropic":
      return generateWithAnthropic(input);
    case "deepseek":
      if (isDeepSeekAnthropicCompatibleUrl(input.baseUrl)) {
        return generateWithDeepSeekAnthropic(input);
      }
      return generateWithDeepSeek(input);
    case "openai":
    case "qwen":
    case "zhipu":
    case "moonshot":
    case "doubao":
    case "siliconflow":
      return generateWithOpenAiCompatible(input, input.provider);
    default:
      throw new AiConfigurationError(
        `Unsupported AI provider: ${(input as { provider: string }).provider}.`,
      );
  }
}

export async function generateText(
  input: GenerateTextInput,
): Promise<GenerateTextResult> {
  let attemptInput = applyThinkingOutputBudget(applyAiRuntimeBehavior(input));

  while (true) {
    try {
      return await generateOnce(attemptInput);
    } catch (error) {
      const recoveryInput = visibleTextRecoveryInput(attemptInput, error);

      if (!recoveryInput) {
        throw error;
      }

      attemptInput = recoveryInput;
    }
  }
}
