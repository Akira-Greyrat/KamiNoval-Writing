import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({
  generateText: vi.fn(),
}));

describe("stage7 scene cards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates 2 to 4 scene cards per Stage 6 section and maps character ids", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage7SceneCards } = await import("./stage7-scene-cards");

    vi.mocked(generateText)
      .mockResolvedValueOnce({
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        text: JSON.stringify([
          {
            title: "Akari enters the ruined plaza",
            summary: "Akari arrives as the first ward falters in public view.",
            characterNames: ["Akari", "Chiyo"],
            conflict: "She must act before fear turns into riot.",
            outcome: "She takes visible responsibility for the ritual response.",
          },
          {
            title: "Chiyo controls the crowd",
            summary: "Chiyo redirects blame long enough for Akari to work.",
            characterNames: ["Chiyo"],
            conflict: "One bad rumor could collapse trust in the shrine.",
            outcome: "The crowd calms, but political attention sharpens.",
          },
        ]),
      })
      .mockResolvedValueOnce({
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        text: JSON.stringify([
          {
            title: "Pilgrims jam the road",
            summary: "Supply lines choke as frightened pilgrims surge forward.",
            characterNames: ["Akari"],
            conflict: "Every delay makes the shrine look weaker.",
            outcome: "Akari commits to escort duty instead of symbolic leadership.",
          },
          {
            title: "Saboteurs shape the story",
            summary: "Hidden rivals twist the chaos into a public accusation.",
            characterNames: ["Chiyo", "Unknown Rival"],
            conflict: "Proof is thin while panic spreads fast.",
            outcome: "The enemy seizes the narrative for the next phase.",
          },
          {
            title: "A tactical retreat",
            summary: "Akari and Chiyo regroup before the next route collapses.",
            characterNames: ["Akari", "Chiyo"],
            conflict: "They need a plan that preserves both lives and legitimacy.",
            outcome: "They choose a narrower defense line with political cost.",
          },
        ]),
      });

    const result = await generateStage7SceneCards({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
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
      stage6SynopsisSections: [
        {
          id: "stage6_1",
          sourceStage4ParagraphId: "stage4_1",
          title: "Wardfall at the capital",
          summary: "Akari returns as the first ward fails and panic spreads.",
          beats: [
            "Akari reaches the capital and sees the ward collapse.",
            "She is pushed into public duty while hiding her shame.",
          ],
          characterIds: ["character_akari", "character_chiyo"],
          outcome: "Akari accepts the burden and draws political scrutiny.",
        },
        {
          id: "stage6_2",
          sourceStage4ParagraphId: "stage4_2",
          title: "Pilgrims and conspirators",
          summary: "The crisis widens as rivals weaponize the pilgrimage routes.",
          beats: [
            "Akari escorts pilgrims through unstable wards.",
            "Chiyo uncovers sabotage among shrine officials.",
            "A rival faction turns the delay into a public accusation.",
          ],
          characterIds: ["character_chiyo"],
          outcome: "The shrine loses moral authority as the enemy gains momentum.",
        },
      ],
    });

    expect(result).toHaveLength(5);
    expect(result[0]).toMatchObject({
      sourceStage6SectionId: "stage6_1",
      characterIds: ["character_akari", "character_chiyo"],
    });
    expect(result[1]).toMatchObject({
      sourceStage6SectionId: "stage6_1",
      characterIds: ["character_chiyo"],
    });
    expect(result[2]).toMatchObject({
      sourceStage6SectionId: "stage6_2",
      characterIds: ["character_akari"],
    });
    expect(result[3]).toMatchObject({
      sourceStage6SectionId: "stage6_2",
      characterIds: ["character_chiyo"],
    });
    expect(result[4]?.id).toMatch(/^stage7_/);
    expect(vi.mocked(generateText)).toHaveBeenCalledTimes(2);
  });

  it("falls back to Stage 5 name matching when the name is not in current section ids", async () => {
    const { normalizeStage7SceneCards } = await import("./stage7-scene-cards");

    const result = normalizeStage7SceneCards(
      JSON.stringify([
        {
          title: "Countermove",
          summary: "Chiyo pushes back against the accusation campaign.",
          characterNames: ["Chiyo", "Akari"],
          conflict: "The shrine has little proof and even less time.",
          outcome: "They reclaim a brief tactical edge.",
        },
        {
          title: "Political recoil",
          summary: "Akari absorbs the consequence of choosing visible action.",
          characterNames: ["Akari"],
          conflict: "Public legitimacy now matters as much as ward strength.",
          outcome: "Akari becomes the story's public face.",
        },
      ]),
      {
        currentStage6Section: {
          id: "stage6_2",
          sourceStage4ParagraphId: "stage4_2",
          title: "Pilgrims and conspirators",
          summary: "The crisis widens as rivals weaponize the pilgrimage routes.",
          beats: [
            "Akari escorts pilgrims through unstable wards.",
            "Chiyo uncovers sabotage among shrine officials.",
          ],
          characterIds: ["character_chiyo"],
          outcome: "The shrine loses moral authority as the enemy gains momentum.",
        },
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
      },
    );

    expect(result[0]?.characterIds).toEqual(["character_chiyo", "character_akari"]);
  });

  it("regenerates only the current card", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { regenerateStage7SceneCard } = await import("./stage7-scene-cards");

    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: JSON.stringify({
        title: "Akari claims the ritual circle",
        summary: "Akari enters the ritual space before the crowd loses faith.",
        characterNames: ["Akari", "Chiyo"],
        conflict: "She must stabilize the ward while every eye waits for failure.",
        outcome: "The ward holds long enough to buy a fragile calm.",
      }),
    });

    const currentCard = {
      id: "stage7_existing",
      sourceStage6SectionId: "stage6_1",
      title: "Old title",
      summary: "Old summary",
      characterIds: ["character_old"],
      conflict: "Old conflict",
      outcome: "Old outcome",
    };

    const result = await regenerateStage7SceneCard({
      apiKey: "sk-ant",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      projectName: "Kami Novel",
      genre: "fantasy",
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
      currentStage6Section: {
        id: "stage6_1",
        sourceStage4ParagraphId: "stage4_1",
        title: "Wardfall at the capital",
        summary: "Akari returns as the first ward fails and panic spreads.",
        beats: [
          "Akari reaches the capital and sees the ward collapse.",
          "She is pushed into public duty while hiding her shame.",
        ],
        characterIds: ["character_akari", "character_chiyo"],
        outcome: "Akari accepts the burden and draws political scrutiny.",
      },
      currentCard,
    });

    expect(result).toEqual({
      ...currentCard,
      title: "Akari claims the ritual circle",
      summary: "Akari enters the ritual space before the crowd loses faith.",
      characterIds: ["character_akari", "character_chiyo"],
      conflict: "She must stabilize the ward while every eye waits for failure.",
      outcome: "The ward holds long enough to buy a fragile calm.",
    });
    expect(vi.mocked(generateText)).toHaveBeenCalledTimes(1);
  });

  it("throws a clear prerequisite error when Stage 6 is missing", async () => {
    const { generateStage7SceneCards } = await import("./stage7-scene-cards");

    await expect(
      generateStage7SceneCards({
        apiKey: "sk-ant",
        provider: "anthropic",
        model: "claude-sonnet-4-20250514",
        projectName: "Kami Novel",
        stage2OneParagraph:
          "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
        stage6SynopsisSections: [],
      }),
    ).rejects.toThrowError(
      "Stage 6 segmented synopsis sections are required before generating Stage 7 scene cards.",
    );
  });
});
