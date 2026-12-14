import { describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage3 character summaries", () => {
  it("normalizes JSON array responses", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage3CharacterSummaries } = await import(
      "./stage3-character-summaries"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify([
        {
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the last shrine ward.",
          conflict: "She doubts she deserves the god's trust.",
          summary: "A failed acolyte forced into divine responsibility.",
        },
        {
          name: "Lord Soren",
          role: "Political rival",
          motivation: "Seize control of the capital's relic network.",
          conflict: "He needs Akari alive long enough to unlock the wards.",
          summary: "A polished minister who treats the crisis as an opportunity.",
        },
      ]),
    });

    const result = await generateStage3CharacterSummaries({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence:
        "A failed acolyte must restore a god before the last ward falls.",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
    });

    expect(result).toHaveLength(2);
    expect(result[0]?.name).toBe("Akari");
    expect(result[0]?.id).toMatch(/^stage3_/);
  });

  it("throws on malformed responses", async () => {
    const { normalizeStage3CharacterSummaries } = await import(
      "./stage3-character-summaries"
    );

    expect(() => normalizeStage3CharacterSummaries("not-json")).toThrowError(
      "Generated character summaries could not be parsed.",
    );
  });
});
