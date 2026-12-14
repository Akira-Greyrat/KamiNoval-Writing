import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage8 scene enrichment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes a valid Stage 8 enrichment payload", async () => {
    const { normalizeStage8SceneEnrichment } = await import("./stage8-scene-enrichment");

    const result = normalizeStage8SceneEnrichment(
      JSON.stringify({
        goal: "Protect the ward gate before the crowd breaks.",
        obstacle: "Akari's shame makes decisive leadership difficult.",
        turn: "A wounded child reaches the ritual line first.",
        outcome:
          "Akari restores temporary order but becomes the public face of the crisis.",
      }),
    );

    expect(result).toEqual({
      goal: "Protect the ward gate before the crowd breaks.",
      obstacle: "Akari's shame makes decisive leadership difficult.",
      turn: "A wounded child reaches the ritual line first.",
      outcome:
        "Akari restores temporary order but becomes the public face of the crisis.",
    });
  });

  it("generates enrichment for a single formal scene", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage8SceneEnrichment } = await import(
      "./stage8-scene-enrichment"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify({
        goal: "Protect the ward gate before the crowd breaks.",
        obstacle: "Akari's shame makes decisive leadership difficult.",
        turn: "A wounded child reaches the ritual line first.",
        outcome:
          "Akari restores temporary order but becomes the public face of the crisis.",
      }),
    });

    const result = await generateStage8SceneEnrichment({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      scene: {
        id: "scene_1",
        title: "Ward breach",
        locationId: "",
        characters: [
          {
            characterId: "character_akari",
            activePeriod: "",
            emotionalState: "",
            goals: [],
            constraints: [],
          },
        ],
        context: "Akari reaches the shrine gate as the ward begins to fail.",
        conflict: "She must restore order before panic turns political.",
        dialogueMode: "guided",
        dialogueScript: "",
        granularity: "scene",
        dialogueHistory: [],
        draftCandidates: [],
        connections: [],
      },
      characters: [
        {
          id: "character_akari",
          name: "Akari",
          appearance: "",
          personality: "",
          backstory: "",
          motivation: "Protect the ward network.",
          behaviorPatterns: [],
          flavorTags: [],
          capabilities: [],
          periods: [],
          relationships: [],
        },
      ],
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      temperature: 0.7,
      maxTokens: 800,
    });

    expect(result).toEqual({
      goal: "Protect the ward gate before the crowd breaks.",
      obstacle: "Akari's shame makes decisive leadership difficult.",
      turn: "A wounded child reaches the ritual line first.",
      outcome:
        "Akari restores temporary order but becomes the public face of the crisis.",
    });
    expect(vi.mocked(generateText)).toHaveBeenCalledTimes(1);
  });

  it("throws a clear error when both context and conflict are empty", async () => {
    const { generateStage8SceneEnrichment } = await import(
      "./stage8-scene-enrichment"
    );

    await expect(
      generateStage8SceneEnrichment({
        apiKey: "sk-ant",
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        projectName: "Kami Novel",
        scene: {
          id: "scene_1",
          title: "",
          locationId: "",
          characters: [],
          context: "   ",
          conflict: "   ",
          dialogueMode: "guided",
          dialogueScript: "",
          granularity: "scene",
          dialogueHistory: [],
          draftCandidates: [],
          connections: [],
        },
        characters: [],
      }),
    ).rejects.toThrowError(
      "Scene context or conflict is required before generating Stage 8 scene enrichment.",
    );
  });
});
