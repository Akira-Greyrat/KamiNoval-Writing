import { describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("generateSnowflakeStageSuggestions", () => {
  it("normalizes stage 1 suggestions from provider text", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateSnowflakeStageSuggestions } = await import(
      "./snowflake-suggestions"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: "1. First line\n2. Second line\n3. Third line",
    });

    const result = await generateSnowflakeStageSuggestions({
      stage: 1,
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      description: "A fading shrine threatens the city.",
      currentText: "",
      temperature: 0.7,
      maxTokens: 800,
    });

    expect(result.source).toBe("anthropic");
    expect(result.stage).toBe(1);
    expect(result.suggestions).toEqual([
      { value: "First line" },
      { value: "Second line" },
      { value: "Third line" },
    ]);
  });

  it("normalizes stage 2 suggestions from provider text", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateSnowflakeStageSuggestions } = await import(
      "./snowflake-suggestions"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "deepseek",
      model: "deepseek-chat",
      text: "- Paragraph one\n- Paragraph two",
    });

    const result = await generateSnowflakeStageSuggestions({
      stage: 2,
      apiKey: "sk-deepseek",
      provider: "deepseek",
      model: "deepseek-chat",
      projectName: "Kami Novel",
      genre: "fantasy",
      description: "A fading shrine threatens the city.",
      currentText: "Draft paragraph",
      stage1OneSentence:
        "A failed acolyte must restore a god before the last ward falls.",
      temperature: 0.7,
      maxTokens: 800,
    });

    expect(result.source).toBe("deepseek");
    expect(result.stage).toBe(2);
    expect(result.suggestions).toEqual([
      { value: "Paragraph one" },
      { value: "Paragraph two" },
    ]);
  });
});
