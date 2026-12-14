import { describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage4 expanded paragraphs", () => {
  it("normalizes JSON array responses", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage4ExpandedParagraphs } = await import(
      "./stage4-expanded-paragraphs"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify([
        {
          title: "The city begins to fail",
          content:
            "Akari returns to the capital as the first ward collapses and is forced into public duty.",
          coreConflict:
            "She must act like a chosen guardian while believing she is unworthy.",
          outcome: "She accepts the burden and attracts dangerous political attention.",
        },
      ]),
    });

    const result = await generateStage4ExpandedParagraphs({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe("The city begins to fail");
    expect(result[0]?.id).toMatch(/^stage4_/);
  });

  it("throws on malformed responses", async () => {
    const { normalizeStage4ExpandedParagraphs } = await import(
      "./stage4-expanded-paragraphs"
    );

    expect(() => normalizeStage4ExpandedParagraphs("not-json")).toThrowError(
      "Generated outline paragraphs could not be parsed.",
    );
  });
});
