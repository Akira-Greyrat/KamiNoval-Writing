import { describe, expect, it } from "vitest";
import { applyAiRuntimeBehavior } from "../src/runtime-behavior";

describe("runtime preferences without response-density hints", () => {
  it.each([
    { conciseResponses: true },
    { tokenEconomyMode: "concise" },
    { tokenEconomyMode: "rich" },
  ])("ignores obsolete response preferences %j", (legacy) => {
    const input = {
      apiKey: "test", provider: "openai" as const, model: "test",
      systemPrompt: "按照用户要求生成", userPrompt: "写正文", ...legacy,
    };
    expect(applyAiRuntimeBehavior(input).systemPrompt).toBe(input.systemPrompt);
  });

  it("retains internal reasoning settings without adding brevity instructions", () => {
    const output = applyAiRuntimeBehavior({
      apiKey: "test", provider: "openai", model: "test",
      systemPrompt: "写正文", userPrompt: "正文",
      conciseResponses: true, tokenEconomyMode: "concise",
      reasoningProtocol: "auto", reasoningEffort: "high",
    });
    expect(output.systemPrompt).toContain("high reasoning effort internally");
    expect(output.systemPrompt).not.toContain("Prefer concise");
  });
});
