import { describe, expect, it, vi } from "vitest";

import { AiResponseError } from "../src/errors";
import { generateText } from "../src/generate-text";
import { generateWithAnthropic } from "../src/providers/anthropic";
import { generateWithDeepSeek } from "../src/providers/deepseek";

const input = {
  apiKey: "test-key",
  model: "test-model",
  systemPrompt: "system",
  userPrompt: "user",
};

describe("provider JSON responses", () => {
  it("turns an HTML Anthropic response into an AI response error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<!doctype html><title>Bad gateway</title>", {
          headers: { "content-type": "text/html" },
          status: 200,
        }),
      ),
    );

    await expect(generateWithAnthropic(input)).rejects.toMatchObject({
      constructor: AiResponseError,
      message:
        "Anthropic returned an invalid JSON response (HTTP 200). Check the API Base URL, proxy, or provider gateway.",
    });
  });

  it("explains when a reasoning-only Anthropic response exhausts its token budget", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            content: [{ thinking: "Planning the answer.", type: "thinking" }],
            stop_reason: "max_tokens",
          }),
          {
            headers: { "content-type": "application/json" },
            status: 200,
          },
        ),
      ),
    );

    await expect(generateWithAnthropic(input)).rejects.toMatchObject({
      constructor: AiResponseError,
      code: "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT",
      message:
        "Anthropic stopped at the token limit before producing text. Increase the output token limit or reduce the requested generation length.",
    });
  });

  it("marks an Anthropic response with no visible text using a distinct error code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            content: [],
            stop_reason: "end_turn",
          }),
          {
            headers: { "content-type": "application/json" },
            status: 200,
          },
        ),
      ),
    );

    await expect(generateWithAnthropic(input)).rejects.toMatchObject({
      constructor: AiResponseError,
      code: "AI_RESPONSE_NO_VISIBLE_TEXT",
      message: "Anthropic returned no text content.",
    });
  });

  it("sends DeepSeek's Anthropic thinking controls with a chapter request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [{ text: "chapter prose", type: "text" }],
          stop_reason: "end_turn",
        }),
        {
          headers: { "content-type": "application/json" },
          status: 200,
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await generateWithAnthropic({
      ...input,
      baseUrl: "https://api.deepseek.com/anthropic",
      maxTokens: 128_000,
      model: "deepseek-v4-flash",
      reasoningEffort: "high",
    });

    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)),
    ).toMatchObject({
      max_tokens: 128_000,
      output_config: { effort: "high" },
      thinking: { type: "enabled" },
    });
  });

  it("uses the Messages parser for a DeepSeek Anthropic-compatible endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            { thinking: "Internal planning.", type: "thinking" },
            { text: '{"quality":"passed"}', type: "text" },
          ],
          stop_reason: "end_turn",
          usage: { input_tokens: 12, output_tokens: 8 },
        }),
        {
          headers: { "content-type": "application/json" },
          status: 200,
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateText({
        ...input,
        baseUrl: "https://api.deepseek.com/anthropic/v1/messages",
        model: "deepseek-v4-pro",
        provider: "deepseek",
        reasoningProtocol: "none",
      }),
    ).resolves.toMatchObject({
      model: "deepseek-v4-pro",
      provider: "deepseek",
      text: '{"quality":"passed"}',
      usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.deepseek.com/anthropic/v1/messages",
      expect.objectContaining({
        headers: expect.objectContaining({ "x-api-key": "test-key" }),
      }),
    );
  });

  it("turns an HTML DeepSeek response into an AI response error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<!doctype html><title>Bad gateway</title>", {
          headers: { "content-type": "text/html" },
          status: 200,
        }),
      ),
    );

    await expect(generateWithDeepSeek(input)).rejects.toMatchObject({
      constructor: AiResponseError,
      message:
        "DeepSeek returned an invalid JSON response (HTTP 200). Check the API Base URL, proxy, or provider gateway.",
    });
  });
});
