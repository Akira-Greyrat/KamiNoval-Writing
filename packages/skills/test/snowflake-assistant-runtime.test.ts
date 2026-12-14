import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWritingStyle } from "@kaminoval/domain";

import { prepareSnowflakeAssistantPrompt } from "../src";

function projectWithSnowflakeContext() {
  const project = createEmptyProject({
    description: "A drowned city bargains with a sleeping god.",
    genre: "mythic fantasy",
    name: "Tideglass",
  });

  project.snowflake.currentStage = 4;
  project.snowflake.stage1OneSentence =
    "A shrine-diver must wake a sea god before the city forgets its own name.";
  project.snowflake.stage2OneParagraph =
    "The drowned districts are losing their memories, and every bargain with the god costs another human bond.";
  project.snowflake.stage3CharacterSummaries = [
    {
      id: "stage3_mira",
      name: "Mira",
      role: "Shrine-diver",
      motivation: "Save her brother's name.",
      conflict: "The god only answers through sacrifice.",
      summary: "A practical diver with a dangerous talent for bargaining.",
      linkedCharacterId: "char_mira",
    },
  ];
  project.snowflake.stage4ExpandedParagraphs = [
    {
      id: "para_1",
      title: "The bell below the tide",
      content:
        "Mira enters the drowned shrine and hears her brother's name traded away.",
      coreConflict: "Rescue versus memory loss.",
      outcome: "She chooses to bargain anyway.",
    },
  ];
  project.snowflake.targetChapterCount = 5;

  project.characters = [
    {
      id: "char_mira",
      name: "Mira",
      appearance: "Salt-stained coat and glass prayer beads.",
      personality: "Cautious, stubborn, observant.",
      backstory: "Raised by bell keepers in the drowned quarter.",
      motivation: "Save her brother's name.",
      flavorTags: [],
      capabilities: [],
      periods: [],
      promptTemplate: "Keep Mira tactile and wary.",
      relationships: [
        {
          targetId: "char_ren",
          type: "sibling",
          intensity: 9,
          history: ["Ren taught Mira the bell codes."],
        },
      ],
    },
    {
      id: "char_ren",
      name: "Ren",
      appearance: "",
      personality: "Gentle but reckless.",
      backstory: "",
      motivation: "Be remembered.",
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    },
  ];
  project.locations = [
    {
      id: "loc_shrine",
      name: "Drowned Shrine",
      description: "A temple whose bells ring under black water.",
      atmosphere: "Cold, reverent, pressurized.",
      visualTags: ["green glass", "bell rope"],
      connectedTo: [],
    },
  ];
  project.narrative.connections = [
    {
      targetSceneId: "scene_b",
      label: "memory debt escalates",
      type: "sequential",
      condition: "after the drowned-shrine bargain",
    },
  ];

  const style = createEmptyWritingStyle({
    name: "Cold Tide",
    summary: "Restrained, sensory, pressure-forward prose.",
    promptDirectives: "Use water pressure as emotional metaphor.",
  });
  project.writingStyles = [style];
  project.activeWritingStyleId = style.id;

  return project;
}

describe("prepareSnowflakeAssistantPrompt", () => {
  it("builds bounded stage advice context from project archives", () => {
    const project = projectWithSnowflakeContext();
    const prepared = prepareSnowflakeAssistantPrompt({
      project,
      prompt: "Suggest sharper options for this step.",
      stageOrder: 4,
      sessionMessages: [
        {
          role: "assistant",
          content: "Earlier advice should be summarized, not expanded forever.",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    expect(prepared.userPrompt).toContain(
      '<snowflake_stage id="expanded_paragraphs" order="4"',
    );
    expect(prepared.userPrompt).toContain("targetChapterCount: 5");
    expect(prepared.userPrompt).toContain("Current value:");
    expect(prepared.userPrompt).toContain("Previous stages:");
    expect(prepared.userPrompt).toContain("Mira");
    expect(prepared.userPrompt).toContain("Mira -> Ren: sibling");
    expect(prepared.userPrompt).toContain("Drowned Shrine");
    expect(prepared.userPrompt).toContain("memory debt escalates");
    expect(prepared.userPrompt).toContain('<writing_style name="Cold Tide">');
    expect(prepared.userPrompt).toContain("Produce 3-5 distinct options");
    expect(prepared.userPrompt).not.toContain("sk-ant");
  });

  it("handles sparse projects and defaults target chapter count to one", () => {
    const project = createEmptyProject({ name: "Sparse" });
    project.snowflake.targetChapterCount = 0;

    const prepared = prepareSnowflakeAssistantPrompt({
      project,
      prompt: "Help me start.",
      stageOrder: 99,
    });

    expect(prepared.userPrompt).toContain(
      '<snowflake_stage id="one_sentence" order="1"',
    );
    expect(prepared.userPrompt).toContain("targetChapterCount: 1");
    expect(prepared.userPrompt).toContain("- no character archives yet");
    expect(prepared.userPrompt).toContain("- no relationship graph edges yet");
    expect(prepared.userPrompt).toContain(
      "- no locations or worldbuilding entries yet",
    );
  });

  it("bounds long archive data and excludes secret-like provider configuration", () => {
    const project = projectWithSnowflakeContext();
    project.characters[0]!.backstory = `Known diver. ${"memory ".repeat(400)} sk-ant-secret-provider-key`;

    for (let index = 0; index < 8; index += 1) {
      project.characters.push({
        id: `char_extra_${index}`,
        name: `Extra ${index}`,
        appearance: "A briefly noted background figure.",
        personality: "",
        backstory: "",
        motivation: "",
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      });
    }

    Object.assign(project, {
      providerConfigs: [
        {
          apiKey: "sk-ant-hidden-from-context",
          baseUrl: "https://provider.example.test",
          model: "secret-model",
        },
      ],
      userKeyConfigs: [{ token: "sk-hidden-user-token-value" }],
    });

    const prepared = prepareSnowflakeAssistantPrompt({
      project,
      prompt: "Help with this stage.",
      stageId: "characters",
    });

    expect(prepared.userPrompt).toContain("… [truncated]");
    expect(prepared.userPrompt).toContain("more characters omitted");
    expect(prepared.userPrompt).not.toContain("sk-ant-secret");
    expect(prepared.userPrompt).not.toContain("sk-ant-hidden");
    expect(prepared.userPrompt).not.toContain("providerConfigs");
    expect(prepared.userPrompt).not.toContain("secret-model");
  });

  it("omits saved future-stage content when advising an earlier stage", () => {
    const project = projectWithSnowflakeContext();
    project.snowflake.stage5CharacterDetails = [
      {
        id: "future_card",
        sourceStage3SummaryId: "stage3_mira",
        linkedCharacterId: "char_mira",
        name: "Future Card Leak",
        role: "A role that should not affect stage 4 advice.",
        motivation: "FUTURE_STAGE_5_MOTIVATION_SHOULD_NOT_APPEAR",
        conflict: "FUTURE_STAGE_5_CONFLICT_SHOULD_NOT_APPEAR",
        backstory: "FUTURE_STAGE_5_BACKSTORY_SHOULD_NOT_APPEAR",
        arc: "FUTURE_STAGE_5_ARC_SHOULD_NOT_APPEAR",
      },
    ];
    project.snowflake.stage6SynopsisSections = [
      {
        id: "future_section",
        sourceStage4ParagraphId: "para_1",
        title: "FUTURE_STAGE_6_TITLE_SHOULD_NOT_APPEAR",
        summary: "FUTURE_STAGE_6_SUMMARY_SHOULD_NOT_APPEAR",
        beats: ["FUTURE_STAGE_6_BEAT_SHOULD_NOT_APPEAR"],
        characterIds: ["char_mira"],
        outcome: "FUTURE_STAGE_6_OUTCOME_SHOULD_NOT_APPEAR",
      },
    ];
    project.snowflake.stage7SceneList = [
      {
        id: "future_scene",
        sourceStage6SectionId: "future_section",
        title: "FUTURE_STAGE_7_TITLE_SHOULD_NOT_APPEAR",
        summary: "FUTURE_STAGE_7_SUMMARY_SHOULD_NOT_APPEAR",
        characterIds: ["char_mira"],
        conflict: "FUTURE_STAGE_7_CONFLICT_SHOULD_NOT_APPEAR",
        outcome: "FUTURE_STAGE_7_OUTCOME_SHOULD_NOT_APPEAR",
      },
    ];

    const prepared = prepareSnowflakeAssistantPrompt({
      project,
      prompt: "Revisit stage 4 without future spoilers.",
      stageOrder: 4,
    });

    expect(prepared.userPrompt).toContain("Next stages:");
    expect(prepared.userPrompt).toContain("5. character_cards");
    expect(prepared.userPrompt).toContain("6. segmented_synopsis");
    expect(prepared.userPrompt).toContain("7. scene_cards");
    expect(prepared.userPrompt).not.toContain("FUTURE_STAGE_5");
    expect(prepared.userPrompt).not.toContain("FUTURE_STAGE_6");
    expect(prepared.userPrompt).not.toContain("FUTURE_STAGE_7");
    expect(prepared.userPrompt).not.toContain("Future Card Leak");
  });
});
