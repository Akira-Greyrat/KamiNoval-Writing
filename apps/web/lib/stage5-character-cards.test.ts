import { describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage5 character cards", () => {
  it("normalizes batch card responses", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage5CharacterCards } = await import(
      "./stage5-character-cards"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify([
        {
          sourceStage3SummaryId: "stage3_1",
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the last shrine ward.",
          conflict: "She doubts she deserves the god's trust.",
          backstory: "She left the capital in disgrace.",
          arc: "She learns to accept visible responsibility.",
        },
      ]),
    });

    const result = await generateStage5CharacterCards({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      stage3CharacterSummaries: [
        {
          id: "stage3_1",
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the last shrine ward.",
          conflict: "She doubts she deserves the god's trust.",
          summary: "A failed acolyte thrust back into divine responsibility.",
        },
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0]?.sourceStage3SummaryId).toBe("stage3_1");
    expect(result[0]?.id).toMatch(/^stage5_/);
  });

  it("normalizes single card regeneration", async () => {
    const { normalizeSingleStage5Card } = await import("./stage5-character-cards");

    const result = normalizeSingleStage5Card(
      JSON.stringify({
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        backstory: "She left the capital in disgrace.",
        arc: "She learns to accept visible responsibility.",
      }),
      {
        id: "stage5_1",
        sourceStage3SummaryId: "stage3_1",
        linkedCharacterId: "character_1",
        name: "Akari",
        role: "Protagonist",
        motivation: "",
        conflict: "",
        backstory: "",
        arc: "",
      },
    );

    expect(result.backstory).toContain("disgrace");
    expect(result.id).toBe("stage5_1");
  });
});
