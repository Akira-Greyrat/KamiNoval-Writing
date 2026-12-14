import {
  AiAuthenticationError,
  AiConfigurationError,
  AiNetworkError,
  AiResponseError,
} from "../errors";
import { createAiFetchOptions } from "../fetch-options";
import { createCapabilitySnapshot } from "../capabilities";
import { readProviderJson } from "../response-json";
import type {
  AiUsage,
  GenerateTextResult,
  ProviderGenerateTextInput,
  SupportedAiProvider,
  StreamTextEvent,
} from "../types";

const OPENAI_COMPATIBLE_API_URLS: Record<
  Exclude<SupportedAiProvider, "anthropic">,
  string
> = {
  deepseek: "https://api.deepseek.com/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
  qwen: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
  zhipu: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
  moonshot: "https://api.moonshot.cn/v1/chat/completions",
  doubao: "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
  siliconflow: "https://api.siliconflow.cn/v1/chat/completions",
};

interface DeepSeekResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  usage?: {
    completion_tokens?: number;
    prompt_tokens?: number;
    total_tokens?: number;
  };
}

interface DeepSeekStreamChunk {
  choices?: Array<{
    delta?: {
      content?: string;
    };
  }>;
  usage?: {
    completion_tokens?: number;
    prompt_tokens?: number;
    total_tokens?: number;
  };
}

function getOpenAiCompatibleUrl(
  provider: Exclude<SupportedAiProvider, "anthropic">,
  baseUrl?: string,
): string {
  return baseUrl?.trim() || OPENAI_COMPATIBLE_API_URLS[provider];
}

function providerName(provider: Exclude<SupportedAiProvider, "anthropic">) {
  return provider === "deepseek" ? "DeepSeek" : provider;
}

function mapOpenAiCompatibleStatus(
  provider: Exclude<SupportedAiProvider, "anthropic">,
  status: number,
): never {
  if (status === 401 || status === 403) {
    throw new AiAuthenticationError(
      `${providerName(provider)} rejected the API key.`,
    );
  }

  throw new AiNetworkError(
    `${providerName(provider)} request failed with status ${status}.`,
  );
}

export async function generateWithOpenAiCompatible(
  input: ProviderGenerateTextInput,
  provider: Exclude<SupportedAiProvider, "anthropic">,
): Promise<GenerateTextResult> {
  if (!input.apiKey.trim()) {
    throw new AiConfigurationError(
      `${providerName(provider)} API key is required.`,
    );
  }

  if (!input.model.trim()) {
    throw new AiConfigurationError(
      `${providerName(provider)} model is required.`,
    );
  }

  let response: Response;

  try {
    response = await fetch(
      getOpenAiCompatibleUrl(provider, input.baseUrl),
      createAiFetchOptions(input, {
        body: JSON.stringify({
          max_tokens: input.maxTokens ?? 512,
          messages: [
            {
              content: input.systemPrompt,
              role: "system",
            },
            {
              content: input.userPrompt,
              role: "user",
            },
          ],
          model: input.model,
          temperature: input.temperature ?? 0.7,
        }),
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
        },
        method: "POST",
      }),
    );
  } catch (error) {
    throw new AiNetworkError(
      error instanceof Error
        ? `${providerName(provider)} request failed: ${error.message}`
        : `${providerName(provider)} request failed.`,
    );
  }

  if (!response.ok) {
    mapOpenAiCompatibleStatus(provider, response.status);
  }

  const payload = await readProviderJson<DeepSeekResponse>(
    response,
    providerName(provider),
  );
  const text = payload.choices?.[0]?.message?.content?.trim();

  if (!text) {
    throw new AiResponseError(
      `${providerName(provider)} returned no text content.`,
    );
  }

  return {
    capabilities: createCapabilitySnapshot(input.model, provider),
    model: input.model,
    provider,
    text,
    usage:
      payload.usage !== undefined
        ? {
            inputTokens: payload.usage.prompt_tokens,
            outputTokens: payload.usage.completion_tokens,
            totalTokens: payload.usage.total_tokens,
          }
        : undefined,
  };
}

function parseDeepSeekUsage(chunk: DeepSeekStreamChunk): AiUsage | undefined {
  if (!chunk.usage) {
    return undefined;
  }

  return {
    inputTokens: chunk.usage.prompt_tokens,
    outputTokens: chunk.usage.completion_tokens,
    totalTokens: chunk.usage.total_tokens,
  };
}

function readDeepSeekStreamEvents(rawEvent: string): DeepSeekStreamChunk[] {
  return rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]")
    .map((line) => JSON.parse(line) as DeepSeekStreamChunk);
}

export async function* streamWithDeepSeek(
  input: ProviderGenerateTextInput,
): AsyncGenerator<StreamTextEvent> {
  yield* streamWithOpenAiCompatible(input, "deepseek");
}

export async function* streamWithOpenAiCompatible(
  input: ProviderGenerateTextInput,
  provider: Exclude<SupportedAiProvider, "anthropic">,
): AsyncGenerator<StreamTextEvent> {
  if (!input.apiKey.trim()) {
    throw new AiConfigurationError(
      `${providerName(provider)} API key is required.`,
    );
  }

  if (!input.model.trim()) {
    throw new AiConfigurationError(
      `${providerName(provider)} model is required.`,
    );
  }

  let response: Response;

  try {
    response = await fetch(
      getOpenAiCompatibleUrl(provider, input.baseUrl),
      createAiFetchOptions(input, {
        body: JSON.stringify({
          max_tokens: input.maxTokens ?? 512,
          messages: [
            {
              content: input.systemPrompt,
              role: "system",
            },
            {
              content: input.userPrompt,
              role: "user",
            },
          ],
          model: input.model,
          stream: true,
          stream_options: {
            include_usage: true,
          },
          temperature: input.temperature ?? 0.7,
        }),
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
        },
        method: "POST",
      }),
    );
  } catch (error) {
    throw new AiNetworkError(
      error instanceof Error
        ? `${providerName(provider)} request failed: ${error.message}`
        : `${providerName(provider)} request failed.`,
    );
  }

  if (!response.ok) {
    mapOpenAiCompatibleStatus(provider, response.status);
  }

  if (!response.body) {
    throw new AiResponseError(
      `${providerName(provider)} returned no stream body.`,
    );
  }

  yield {
    capabilities: createCapabilitySnapshot(input.model, provider),
    model: input.model,
    provider,
    type: "meta",
  };

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let usage: AiUsage | undefined;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const rawEvent of events) {
      const chunks = readDeepSeekStreamEvents(rawEvent);

      for (const chunk of chunks) {
        usage = parseDeepSeekUsage(chunk) ?? usage;
        const delta = chunk.choices?.[0]?.delta?.content ?? "";

        if (delta) {
          text += delta;
          yield {
            delta,
            type: "delta",
          };
        }
      }
    }
  }

  if (buffer.trim()) {
    for (const chunk of readDeepSeekStreamEvents(buffer)) {
      usage = parseDeepSeekUsage(chunk) ?? usage;
    }
  }

  if (!text.trim()) {
    throw new AiResponseError(
      `${providerName(provider)} returned no text content.`,
    );
  }

  yield {
    capabilities: createCapabilitySnapshot(input.model, provider),
    model: input.model,
    provider,
    text: text.trim(),
    type: "done",
    usage,
  };
}

/** Backwards-compatible DeepSeek entry point used by older callers. */
export function generateWithDeepSeek(input: ProviderGenerateTextInput) {
  return generateWithOpenAiCompatible(input, "deepseek");
}
