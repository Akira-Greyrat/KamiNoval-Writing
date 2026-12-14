export type SupportedAiProvider =
  | "anthropic"
  | "deepseek"
  | "openai"
  | "qwen"
  | "zhipu"
  | "moonshot"
  | "doubao"
  | "siliconflow";

export interface AiRuntimeRequestOptions {
  /** @deprecated Ignored by the shared runtime. */
  conciseResponses?: boolean;
  proxyEnabled?: boolean;
  proxyUrl?: string;
  reasoningEffort?: string;
  reasoningProtocol?: string;
  timeoutMs?: number;
  /** @deprecated Ignored by the shared runtime. */
  tokenEconomyMode?: string;
}

export interface GenerateTextInput extends AiRuntimeRequestOptions {
  provider: SupportedAiProvider;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  baseUrl?: string;
  signal?: AbortSignal;
}

export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface GenerateTextResult {
  provider: SupportedAiProvider;
  model: string;
  text: string;
  usage?: AiUsage;
}

export type StreamTextEvent =
  | {
      model: string;
      provider: SupportedAiProvider;
      type: "meta";
    }
  | {
      delta: string;
      type: "delta";
    }
  | {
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
