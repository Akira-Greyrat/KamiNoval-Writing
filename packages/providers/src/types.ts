export type SupportedAiProvider =
  | "anthropic"
  | "deepseek"
  | "openai"
  | "qwen"
  | "zhipu"
  | "moonshot"
  | "doubao"
  | "siliconflow";

export const SUPPORTED_AI_PROVIDERS: readonly SupportedAiProvider[] = [
  "anthropic",
  "deepseek",
  "openai",
  "qwen",
  "zhipu",
  "moonshot",
  "doubao",
  "siliconflow",
] as const;

export function isSupportedAiProvider(
  value: string,
): value is SupportedAiProvider {
  return SUPPORTED_AI_PROVIDERS.includes(value as SupportedAiProvider);
}

export interface AiModelCapabilitySnapshot {
  contextWindowTokens: number;
  supportsReasoning: boolean;
  supportsSkillInvocation: boolean;
}

export interface AiRuntimeRequestOptions {
  /** @deprecated Ignored; prose/task instructions determine response length. */
  conciseResponses?: boolean;
  proxyEnabled?: boolean;
  proxyUrl?: string;
  reasoningEffort?: string;
  reasoningProtocol?: string;
  timeoutMs?: number;
  /** @deprecated Ignored; no runtime response-density preference is applied. */
  tokenEconomyMode?: string;
}

export interface GenerateTextInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  capabilities?: AiModelCapabilitySnapshot;
  maxTokens?: number;
  model: string;
  provider: SupportedAiProvider;
  signal?: AbortSignal;
  systemPrompt: string;
  temperature?: number;
  userPrompt: string;
}

export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface GenerateTextResult {
  capabilities?: AiModelCapabilitySnapshot;
  model: string;
  provider: SupportedAiProvider;
  text: string;
  usage?: AiUsage;
}

export type StreamTextEvent =
  | {
      capabilities?: AiModelCapabilitySnapshot;
      model: string;
      provider: SupportedAiProvider;
      type: "meta";
    }
  | {
      delta: string;
      type: "delta";
    }
  | {
      capabilities?: AiModelCapabilitySnapshot;
      model: string;
      provider: SupportedAiProvider;
      text: string;
      type: "done";
      usage?: AiUsage;
    };

export interface SuggestionValue {
  value: string;
}

export interface ProviderGenerateTextInput extends Omit<
  GenerateTextInput,
  "provider"
> {}
