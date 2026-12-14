import { describe, expect, it, vi } from "vitest";

import { generateText } from "../src/generate-text";
import { streamText } from "../src/stream-text";

const deepSeekThinkingInput = {
  apiKey: "test-key",
  baseUrl: "https://api.deepseek.com/anthropic",
  maxTokens: 800,
  model: "deepseek-v4-flash",
  provider: "deepseek" as const,
  reasoningEffort: "high",
  systemPrompt: "system",
  userPrompt: "user",
};

/**
 * Current DeepSeek model-catalog alias used through its Anthropic-compatible
 * endpoint. It has the same hidden-thinking / visible-text budget behaviour
 * as the v4 names, but does not use the `deepseek-v4-` prefix.
 */
const deepSeekFlashThinkingInput = {
  ...deepSeekThinkingInput,
  model: "deepseek-flash",
};

function anthropicTextResponse(text: string) {
  return new Response(
    JSON.stringify({
      content: [{ text, type: "text" }],
      stop_reason: "end_turn",
    }),
    { headers: { "content-type": "application/json" } },
  );
}

describe("thinking output budget", () => {
  it("recovers DeepSeek Flash when hidden thinking exhausts the visible-text budget", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [
              { thinking: "Planning the directions.", type: "thinking" },
            ],
            stop_reason: "max_tokens",
          }),
          { headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(anthropicTextResponse("推荐已生成"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateText(deepSeekFlashThinkingInput),
    ).resolves.toMatchObject({
      text: "推荐已生成",
    });

    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 64_000, thinking: { type: "enabled" } },
      { maxTokens: 64_000, thinking: { type: "disabled" } },
    ]);
  });

  it("raises small DeepSeek V4 Anthropic requests to a visible-text-safe initial budget", async () => {
    const fetchMock = vi.fn().mockResolvedValue(anthropicTextResponse("完成"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText(deepSeekThinkingInput);

    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)),
    ).toMatchObject({
      max_tokens: 64_000,
    });
  });

  it("uses a prose-only recovery instead of increasing an exhausted thinking budget", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ thinking: "Checking the edit.", type: "thinking" }],
            stop_reason: "max_tokens",
          }),
          { headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(anthropicTextResponse("润色完成"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateText(deepSeekThinkingInput)).resolves.toMatchObject({
      text: "润色完成",
    });

    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 64_000, thinking: { type: "enabled" } },
      { maxTokens: 64_000, thinking: { type: "disabled" } },
    ]);
  });

  it("uses the same prose-only recovery for a DeepSeek V4 response without visible text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [],
            stop_reason: "end_turn",
          }),
          { headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(anthropicTextResponse("空响应后的正文"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateText(deepSeekThinkingInput)).resolves.toMatchObject({
      text: "空响应后的正文",
    });

    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 64_000, thinking: { type: "enabled" } },
      { maxTokens: 64_000, thinking: { type: "disabled" } },
    ]);
  });

  it("keeps a caller-supplied thinking budget when prose-only recovery is needed", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ thinking: "Planning the answer.", type: "thinking" }],
            stop_reason: "max_tokens",
          }),
          { headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(anthropicTextResponse("重试后的正文"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateText({ ...deepSeekThinkingInput, maxTokens: 128_000 }),
    ).resolves.toMatchObject({ text: "重试后的正文" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.map(
        (call) => JSON.parse(String(call[1]?.body)).max_tokens,
      ),
    ).toEqual([128_000, 128_000]);
  });

  it("preserves chapter generation when the full thinking budget still has no visible text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [
              {
                thinking: "The final prose was not emitted.",
                type: "thinking",
              },
            ],
            stop_reason: "end_turn",
          }),
          { headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(anthropicTextResponse("保底生成的正文"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      generateText({ ...deepSeekThinkingInput, maxTokens: 384_000 }),
    ).resolves.toMatchObject({ text: "保底生成的正文" });

    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 384_000, thinking: { type: "enabled" } },
      { maxTokens: 384_000, thinking: { type: "disabled" } },
    ]);
  });

  it("applies the same safe initial budget to streaming editor rewrites", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"改写完成"}}\n\n',
          { headers: { "content-type": "text/event-stream" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const events = [];
    for await (const event of streamText(deepSeekThinkingInput)) {
      events.push(event);
    }

    expect(events).toContainEqual(
      expect.objectContaining({ type: "done", text: "改写完成" }),
    );
    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)),
    ).toMatchObject({
      max_tokens: 64_000,
    });
  });

  it("uses prose-only recovery for an empty DeepSeek V4 editor stream", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("", {
          headers: { "content-type": "text/event-stream" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"重试改写完成"}}\n\n',
          { headers: { "content-type": "text/event-stream" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const events = [];
    for await (const event of streamText(deepSeekThinkingInput)) {
      events.push(event);
    }

    expect(events).toContainEqual(
      expect.objectContaining({ type: "done", text: "重试改写完成" }),
    );
    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 64_000, thinking: { type: "enabled" } },
      { maxTokens: 64_000, thinking: { type: "disabled" } },
    ]);
  });

  it("recovers a right-click editor stream when full-budget thinking emits no text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("", {
          headers: { "content-type": "text/event-stream" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"保底改写完成"}}\n\n',
          { headers: { "content-type": "text/event-stream" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const events = [];
    for await (const event of streamText({
      ...deepSeekThinkingInput,
      maxTokens: 384_000,
    })) {
      events.push(event);
    }

    expect(events).toContainEqual(
      expect.objectContaining({ type: "done", text: "保底改写完成" }),
    );
    expect(
      fetchMock.mock.calls.map((call) => {
        const body = JSON.parse(String(call[1]?.body));
        return { maxTokens: body.max_tokens, thinking: body.thinking };
      }),
    ).toEqual([
      { maxTokens: 384_000, thinking: { type: "enabled" } },
      { maxTokens: 384_000, thinking: { type: "disabled" } },
    ]);
  });
});
