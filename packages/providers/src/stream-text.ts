import { AiConfigurationError } from "./errors";
import { isDeepSeekAnthropicCompatibleUrl } from "./endpoint-urls";
import {
  streamWithAnthropic,
  streamWithDeepSeekAnthropic,
} from "./providers/anthropic";
import {
  streamWithDeepSeek,
  streamWithOpenAiCompatible,
} from "./providers/deepseek";
import { applyAiRuntimeBehavior } from "./runtime-behavior";
import {
  applyThinkingOutputBudget,
  visibleTextRecoveryInput,
} from "./thinking-output-budget";
import type { GenerateTextInput, StreamTextEvent } from "./types";

function streamOnce(input: GenerateTextInput): AsyncGenerator<StreamTextEvent> {
  switch (input.provider) {
    case "anthropic":
      return streamWithAnthropic(input);
    case "deepseek":
      if (isDeepSeekAnthropicCompatibleUrl(input.baseUrl)) {
        return streamWithDeepSeekAnthropic(input);
      }
      return streamWithDeepSeek(input);
    case "openai":
    case "qwen":
    case "zhipu":
    case "moonshot":
    case "doubao":
    case "siliconflow":
      return streamWithOpenAiCompatible(input, input.provider);
    default:
      throw new AiConfigurationError(
        `Unsupported AI provider: ${(input as { provider: string }).provider}.`,
      );
  }
}

export async function* streamText(
  input: GenerateTextInput,
): AsyncGenerator<StreamTextEvent> {
  let attemptInput = applyThinkingOutputBudget(applyAiRuntimeBehavior(input));

  while (true) {
    try {
      yield* streamOnce(attemptInput);
      return;
    } catch (error) {
      const recoveryInput = visibleTextRecoveryInput(attemptInput, error);

      if (!recoveryInput) {
        throw error;
      }

      attemptInput = recoveryInput;
    }
  }
}
