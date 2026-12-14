import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage6 segmented synopsis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates one section per Stage 4 paragraph and maps character ids", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage6SegmentedSynopsis } = await import(
      "./stage6-segmented-synopsis"
    );

    vi.mocked(generateText)
      .mockResolvedValueOnce({
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        text: JSON.stringify({
          title: "Wardfall at the capital",
          summary: "Akari returns as the first ward fails and panic spreads.",
          beats: [
            "  Akari reaches the capital and sees the ward collapse.  ",
            "She is pushed into public duty while hiding her shame.",
          ],
          characterNames: ["Akari", "Chiyo"],
          outcome: "Akari accepts the burden and draws political scrutiny.",
        }),
      })
      .mockResolvedValueOnce({
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        text: JSON.stringify({
          title: "Pilgrims and conspirators",
          summary: "The crisis widens as rivals weaponize the pilgrimage routes.",
          beats: [
            "Akari escorts pilgrims through unstable wards.",
            " Chiyo uncovers sabotage among shrine officials. ",
            "A rival faction turns the delay into a public accusation.",
          ],
          characterNames: ["Chiyo"],
          outcome: "The shrine loses moral authority as the enemy gains momentum.",
        }),
      });

    const result = await generateStage6SegmentedSynopsis({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence: "A disgraced acolyte must hold a dying ward network together.",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      stage3CharacterSummaries: [
        {
          id: "stage3_1",
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the ward network.",
          conflict: "She believes she failed the gods.",
          summary: "A disgraced acolyte dragged back into duty.",
          linkedCharacterId: "character_akari",
        },
        {
          id: "stage3_2",
          name: "Chiyo",
          role: "Strategist",
          motivation: "Prevent a civil fracture.",
          conflict: "She trusts plans more than people.",
          summary: "A shrine tactician hiding political fear.",
        },
      ],
      stage4ExpandedParagraphs: [
        {
          id: "stage4_1",
          title: "The city begins to fail",
          content: "Akari returns to the capital as the first ward collapses.",
          coreConflict: "She must lead before she feels worthy.",
          outcome: "She accepts the burden in public.",
        },
        {
          id: "stage4_2",
          title: "Roads under pressure",
          content: "Pilgrims and opportunists flood the shrine routes.",
          coreConflict: "Each delay becomes proof of weakness.",
          outcome: "The enemy turns panic into leverage.",
        },
      ],
      stage5CharacterDetails: [
        {
          id: "stage5_1",
          sourceStage3SummaryId: "stage3_1",
          linkedCharacterId: "character_akari",
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the ward network.",
          conflict: "She believes she failed the gods.",
          backstory: "She was exiled after a failed rite.",
          arc: "She learns to lead in public.",
        },
        {
          id: "stage5_2",
          sourceStage3SummaryId: "stage3_2",
          linkedCharacterId: "character_chiyo",
          name: "Chiyo",
          role: "Strategist",
          motivation: "Prevent a civil fracture.",
          conflict: "She trusts plans more than people.",
          backstory: "She rose by solving crises for others.",
          arc: "She chooses loyalty over detachment.",
        },
      ],
    });

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      sourceStage4ParagraphId: "stage4_1",
      characterIds: ["character_akari", "character_chiyo"],
    });
    expect(result[0]?.beats).toEqual([
      "Akari reaches the capital and sees the ward collapse.",
      "She is pushed into public duty while hiding her shame.",
    ]);
    expect(result[1]?.sourceStage4ParagraphId).toBe("stage4_2");
    expect(result[1]?.characterIds).toEqual(["character_chiyo"]);
    expect(result[1]?.id).toMatch(/^stage6_/);
    expect(vi.mocked(generateText)).toHaveBeenCalledTimes(2);
  });

  it("falls back to Stage 5 name matching when Stage 3 link is absent", async () => {
    const { normalizeStage6SynopsisSection } = await import(
      "./stage6-segmented-synopsis"
    );

    const result = normalizeStage6SynopsisSection(
      JSON.stringify({
        title: "Countermove",
        summary: "Chiyo pushes back against the accusation campaign.",
        beats: [
          "Chiyo gathers proof of the sabotage.",
          "She forces the accusers into a public contradiction.",
        ],
        characterNames: ["Chiyo"],
        outcome: "The shrine regains a brief tactical edge.",
      }),
      {
        sourceStage4ParagraphId: "stage4_2",
        stage3CharacterSummaries: [
          {
            id: "stage3_2",
            name: "Chiyo",
            role: "Strategist",
            motivation: "Prevent a civil fracture.",
            conflict: "She trusts plans more than people.",
            summary: "A shrine tactician hiding political fear.",
          },
        ],
        stage5CharacterDetails: [
          {
            id: "stage5_2",
            linkedCharacterId: "character_chiyo",
            name: "Chiyo",
            role: "Strategist",
            motivation: "Prevent a civil fracture.",
            conflict: "She trusts plans more than people.",
            backstory: "She rose by solving crises for others.",
            arc: "She chooses loyalty over detachment.",
          },
        ],
      },
    );

    expect(result.characterIds).toEqual(["character_chiyo"]);
  });

  it("regenerates only the current section", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { regenerateStage6SynopsisSection } = await import(
      "./stage6-segmented-synopsis"
    );

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify({
        title: "Wardfall at the capital",
        summary: "Akari returns under pressure and chooses visible leadership.",
        beats: [
          "Akari steps into the public ritual despite the risk.",
          "Chiyo quietly shapes the crowd response around that choice.",
        ],
        characterNames: ["Akari", "Chiyo"],
        outcome: "The ward holds, but Akari becomes the crisis symbol.",
      }),
    });

    const currentSection = {
      id: "stage6_existing",
      sourceStage4ParagraphId: "stage4_1",
      title: "Old title",
      summary: "Old summary",
      beats: ["Old beat one", "Old beat two"],
      characterIds: ["character_old"],
      outcome: "Old outcome",
    };

    const result = await regenerateStage6SynopsisSection({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence: "A disgraced acolyte must hold a dying ward network together.",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      stage4ExpandedParagraphs: [
        {
          id: "stage4_1",
          title: "The city begins to fail",
          content: "Akari returns to the capital as the first ward collapses.",
          coreConflict: "She must lead before she feels worthy.",
          outcome: "She accepts the burden in public.",
        },
      ],
      stage5CharacterDetails: [
        {
          id: "stage5_1",
          linkedCharacterId: "character_akari",
          name: "Akari",
          role: "Protagonist",
          motivation: "Protect the ward network.",
          conflict: "She believes she failed the gods.",
          backstory: "She was exiled after a failed rite.",
          arc: "She learns to lead in public.",
        },
        {
          id: "stage5_2",
          linkedCharacterId: "character_chiyo",
          name: "Chiyo",
          role: "Strategist",
          motivation: "Prevent a civil fracture.",
          conflict: "She trusts plans more than people.",
          backstory: "She rose by solving crises for others.",
          arc: "She chooses loyalty over detachment.",
        },
      ],
      currentStage4Paragraph: {
        id: "stage4_1",
        title: "The city begins to fail",
        content: "Akari returns to the capital as the first ward collapses.",
        coreConflict: "She must lead before she feels worthy.",
        outcome: "She accepts the burden in public.",
      },
      currentSection,
    });

    expect(result).toEqual({
      ...currentSection,
      title: "Wardfall at the capital",
      summary: "Akari returns under pressure and chooses visible leadership.",
      beats: [
        "Akari steps into the public ritual despite the risk.",
        "Chiyo quietly shapes the crowd response around that choice.",
      ],
      characterIds: ["character_akari", "character_chiyo"],
      outcome: "The ward holds, but Akari becomes the crisis symbol.",
    });
    expect(vi.mocked(generateText)).toHaveBeenCalledTimes(1);
  });

  it("throws a clear prerequisite error when Stage 4 is missing", async () => {
    const { generateStage6SegmentedSynopsis } = await import(
      "./stage6-segmented-synopsis"
    );

    await expect(
      generateStage6SegmentedSynopsis({
        apiKey: "sk-ant",
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        projectName: "Kami Novel",
        stage1OneSentence: "A disgraced acolyte must hold a dying ward network together.",
        stage2OneParagraph:
          "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
        stage4ExpandedParagraphs: [],
      }),
    ).rejects.toThrowError(
      "Stage 4 expanded paragraphs are required before generating Stage 6 segmented synopsis.",
    );
  });
});
