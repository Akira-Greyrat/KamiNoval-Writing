import { describe, expect, it } from "vitest";

import { resolveAnthropicMessagesUrl, resolveProviderModelsUrl } from "../src";

describe("Anthropic-compatible endpoint URLs", () => {
  it.each([
    [
      "https://api.minimaxi.com/anthropic",
      "https://api.minimaxi.com/anthropic/v1/messages",
    ],
    [
      "https://api.minimaxi.com/anthropic/v1",
      "https://api.minimaxi.com/anthropic/v1/messages",
    ],
    [
      "https://api.minimaxi.com/anthropic/v1/messages",
      "https://api.minimaxi.com/anthropic/v1/messages",
    ],
  ])("resolves %s to the messages endpoint", (input, expected) => {
    expect(resolveAnthropicMessagesUrl(input)).toBe(expected);
  });

  it("uses the standard Anthropic endpoint when no override exists", () => {
    expect(resolveAnthropicMessagesUrl()).toBe(
      "https://api.anthropic.com/v1/messages",
    );
  });

  it.each([
    "https://api.minimaxi.com/anthropic",
    "https://api.minimaxi.com/anthropic/v1",
    "https://api.minimaxi.com/anthropic/v1/messages",
  ])("derives the MiniMax models endpoint from %s", (input) => {
    expect(resolveProviderModelsUrl("anthropic", input)).toBe(
      "https://api.minimaxi.com/anthropic/v1/models",
    );
  });

  it.each([
    "https://api.deepseek.com/anthropic",
    "https://api.deepseek.com/anthropic/v1",
    "https://api.deepseek.com/anthropic/v1/messages",
  ])(
    "uses DeepSeek's root model catalog for its Anthropic-compatible endpoint %s",
    (input) => {
      expect(resolveProviderModelsUrl("anthropic", input)).toBe(
        "https://api.deepseek.com/models",
      );
    },
  );

  it("uses the root catalog when DeepSeek itself uses its Anthropic-compatible endpoint", () => {
    expect(
      resolveProviderModelsUrl(
        "deepseek",
        "https://api.deepseek.com/anthropic/v1/messages",
      ),
    ).toBe("https://api.deepseek.com/models");
  });

  it("keeps a complete models endpoint unchanged", () => {
    expect(
      resolveProviderModelsUrl(
        "anthropic",
        "https://gateway.example.test/anthropic/v1/models",
      ),
    ).toBe("https://gateway.example.test/anthropic/v1/models");
  });
});
