import {
  AiAuthenticationError,
  AiConfigurationError,
  AiNetworkError,
  AiResponseError,
} from "../errors";
import { createAiFetchOptions } from "../fetch-options";
import { createCapabilitySnapshot } from "../capabilities";
import { resolveAnthropicMessagesUrl } from "../endpoint-urls";
import { readProviderJson } from "../response-json";
import { isDeepSeekAnthropicThinkingModel } from "../thinking-output-budget";
import type {
  AiUsage,
  GenerateTextResult,
  ProviderGenerateTextInput,
  StreamTextEvent,
} from "../types";

interface AnthropicMessageTextBlock {
  text: string;
  type: "text";
}

interface AnthropicResponse {
  content?: AnthropicMessageTextBlock[];
  stop_reason?: string | null;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

interface AnthropicStreamPayload {
  delta?: {
    text?: string;
    type?: string;
  };
  message?: {
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
    };
  };
  type?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

function getAnthropicUrl(baseUrl?: string): string {
  return resolveAnthropicMessagesUrl(baseUrl);
}

function isDeepSeekAnthropicApi(baseUrl?: string) {
  try {
    return (
      new URL(baseUrl ?? "https://api.anthropic.com").hostname.toLowerCase() ===
      "api.deepseek.com"
    );
  } catch {
    return false;
  }
}

function createAnthropicRequestBody(
  input: ProviderGenerateTextInput,
  stream = false,
) {
  const body: Record<string, unknown> = {
    max_tokens: input.maxTokens ?? 512,
    messages: [
      {
        content: input.userPrompt,
        role: "user",
      },
    ],
    model: input.model,
    system: input.systemPrompt,
    temperature: input.temperature ?? 0.7,
  };

  if (stream) {
    body.stream = true;
  }

  if (
    isDeepSeekAnthropicApi(input.baseUrl) &&
    isDeepSeekAnthropicThinkingModel(input.model) &&
    input.reasoningProtocol !== "none"
  ) {
    const thinkingEnabled = input.reasoningEffort !== "off";
    body.thinking = { type: thinkingEnabled ? "enabled" : "disabled" };

    if (thinkingEnabled) {
      body.output_config = {
        effort: input.reasoningEffort === "max" ? "max" : "high",
      };
    }
  }

  return body;
}

function mapAnthropicStatus(status: number): never {
  if (status === 401 || status === 403) {
    throw new AiAuthenticationError("Anthropic rejected the API key.");
  }

  throw new AiNetworkError(`Anthropic request failed with status ${status}.`);
}

function formatAnthropicRequestError(error: unknown, timeoutMs?: number) {
  if (error instanceof Error) {
    const timeoutSeconds = timeoutMs ? Math.round(timeoutMs / 1000) : undefined;
    const looksLikeTimeout =
      error.name === "TimeoutError" ||
      /aborted due to timeout|timeout|timed out/iu.test(error.message);

    if (looksLikeTimeout) {
      return `Anthropic request timed out${timeoutSeconds ? ` after ${timeoutSeconds}s` : ""}. Try again or reduce the requested generation length.`;
    }

    return `Anthropic request failed: ${error.message}`;
  }

  return "Anthropic request failed.";
}

export async function generateWithAnthropic(
  input: ProviderGenerateTextInput,
): Promise<GenerateTextResult> {
  if (!input.apiKey.trim()) {
    throw new AiConfigurationError("Anthropic API key is required.");
  }

  if (!input.model.trim()) {
    throw new AiConfigurationError("Anthropic model is required.");
  }

  let response: Response;

  try {
    response = await fetch(
      getAnthropicUrl(input.baseUrl),
      createAiFetchOptions(input, {
        body: JSON.stringify(createAnthropicRequestBody(input)),
        headers: {
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
          "x-api-key": input.apiKey,
        },
        method: "POST",
      }),
    );
  } catch (error) {
    throw new AiNetworkError(
      formatAnthropicRequestError(error, input.timeoutMs),
    );
  }

  if (!response.ok) {
    mapAnthropicStatus(response.status);
  }

  const payload = await readProviderJson<AnthropicResponse>(
    response,
    "Anthropic",
  );
  const text = payload.content
    ?.filter((entry) => entry.type === "text")
    .map((entry) => entry.text.trim())
    .filter(Boolean)
    .join("\n")
    .trim();

  if (!text) {
    if (payload.stop_reason === "max_tokens") {
      throw new AiResponseError(
        "Anthropic stopped at the token limit before producing text. Increase the output token limit or reduce the requested generation length.",
        "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT",
      );
    }
    throw new AiResponseError(
      "Anthropic returned no text content.",
      "AI_RESPONSE_NO_VISIBLE_TEXT",
    );
  }

  const inputTokens = payload.usage?.input_tokens;
  const outputTokens = payload.usage?.output_tokens;

  return {
    capabilities: createCapabilitySnapshot(input.model, "anthropic"),
    model: input.model,
    provider: "anthropic",
    text,
    usage:
      inputTokens !== undefined || outputTokens !== undefined
        ? {
            inputTokens,
            outputTokens,
            totalTokens: (inputTokens ?? 0) + (outputTokens ?? 0) || undefined,
          }
        : undefined,
  };
}

/**
 * DeepSeek's Anthropic-compatible endpoint uses the same Messages request and
 * response schemas as Anthropic. Keep the selected provider in the result so
 * usage records and UI state do not silently turn a DeepSeek configuration
 * into an Anthropic one.
 */
export async function generateWithDeepSeekAnthropic(
  input: ProviderGenerateTextInput,
): Promise<GenerateTextResult> {
  const result = await generateWithAnthropic(input);

  return {
    ...result,
    capabilities: createCapabilitySnapshot(input.model, "deepseek"),
    provider: "deepseek",
  };
}

function parseAnthropicUsage(
  payload: AnthropicStreamPayload,
): AiUsage | undefined {
  const inputTokens =
    payload.message?.usage?.input_tokens ?? payload.usage?.input_tokens;
  const outputTokens =
    payload.message?.usage?.output_tokens ?? payload.usage?.output_tokens;

  if (inputTokens === undefined && outputTokens === undefined) {
    return undefined;
  }

  return {
    inputTokens,
    outputTokens,
    totalTokens: (inputTokens ?? 0) + (outputTokens ?? 0) || undefined,
  };
}

function readAnthropicStreamEvent(
  rawEvent: string,
): AnthropicStreamPayload | null {
  const data = rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n")
    .trim();

  if (!data) {
    return null;
  }

  return JSON.parse(data) as AnthropicStreamPayload;
}

export async function* streamWithAnthropic(
  input: ProviderGenerateTextInput,
): AsyncGenerator<StreamTextEvent> {
  if (!input.apiKey.trim()) {
    throw new AiConfigurationError("Anthropic API key is required.");
  }

  if (!input.model.trim()) {
    throw new AiConfigurationError("Anthropic model is required.");
  }

  let response: Response;

  try {
    response = await fetch(
      getAnthropicUrl(input.baseUrl),
      createAiFetchOptions(input, {
        body: JSON.stringify(createAnthropicRequestBody(input, true)),
        headers: {
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
          "x-api-key": input.apiKey,
        },
        method: "POST",
      }),
    );
  } catch (error) {
    throw new AiNetworkError(
      formatAnthropicRequestError(error, input.timeoutMs),
    );
  }

  if (!response.ok) {
    mapAnthropicStatus(response.status);
  }

  if (!response.body) {
    throw new AiResponseError("Anthropic returned no stream body.");
  }

  yield {
    capabilities: createCapabilitySnapshot(input.model, "anthropic"),
    model: input.model,
    provider: "anthropic",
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
      const payload = readAnthropicStreamEvent(rawEvent);

      if (!payload) {
        continue;
      }

      usage = parseAnthropicUsage(payload) ?? usage;

      if (
        payload.type === "content_block_delta" &&
        payload.delta?.type === "text_delta"
      ) {
        const delta = payload.delta.text ?? "";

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
    const payload = readAnthropicStreamEvent(buffer);
    usage = payload ? (parseAnthropicUsage(payload) ?? usage) : usage;
  }

  if (!text.trim()) {
    throw new AiResponseError(
      "Anthropic returned no text content.",
      "AI_RESPONSE_NO_VISIBLE_TEXT",
    );
  }

  yield {
    capabilities: createCapabilitySnapshot(input.model, "anthropic"),
    model: input.model,
    provider: "anthropic",
    text: text.trim(),
    type: "done",
    usage,
  };
}

/** See generateWithDeepSeekAnthropic for why this preserves `deepseek`. */
export async function* streamWithDeepSeekAnthropic(
  input: ProviderGenerateTextInput,
): AsyncGenerator<StreamTextEvent> {
  for await (const event of streamWithAnthropic(input)) {
    if (event.type === "meta" || event.type === "done") {
      yield {
        ...event,
        capabilities: createCapabilitySnapshot(input.model, "deepseek"),
        provider: "deepseek",
      };
      continue;
    }

    yield event;
  }
}
