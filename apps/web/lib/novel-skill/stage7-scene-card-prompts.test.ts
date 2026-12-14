import { describe, expect, it } from "vitest";

import {
  buildStage7SceneCardRegenerationPrompt,
  buildStage7SceneCardsPrompt,
} from "./stage7-scene-card-prompts";

describe("stage7 scene card prompts", () => {
  const currentStage6Section = {
    id: "stage6_2",
    sourceStage4ParagraphId: "stage4_2",
    title: "Holding the District",
    summary: "Akari chooses the district over the chase and pays for it with lost momentum.",
    beats: [
      "Akari sees panic spreading through the district.",
      "She coordinates an emergency ward ritual with Ren.",
      "The saboteur escapes while the district stabilizes.",
    ],
    characterIds: ["char_akari", "char_ren"],
    outcome: "The district is saved, but the investigation stalls.",
  };

  const stage5CharacterDetails = [
    {
      id: "char_akari",
      name: "Akari",
      role: "Protagonist",
      motivation: "Protect the last shrine ward.",
      conflict: "She doubts she deserves the god's trust.",
      backstory: "She returned from exile after years of disgrace.",
      arc: "She learns to shoulder public responsibility again.",
    },
    {
      id: "char_ren",
      name: "Ren",
      role: "Investigator ally",
      motivation: "Expose the saboteur before the court buries the truth.",
      conflict: "He trusts evidence more than people.",
      backstory: "He grew up serving the same court that exiled Akari.",
      arc: "He learns to act before every answer is certain.",
    },
  ];

  it("includes Stage 2, Stage 4, Stage 5, current Stage 6 section, and JSON array contract for generation", () => {
    const prompt = buildStage7SceneCardsPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari returns from exile to stop the shrine wards from collapsing, uncovering a court conspiracy tied to a forgotten god.",
      stage4ExpandedParagraphs: [
        {
          id: "stage4_1",
          title: "Call Back to the Capital",
          content: "Akari is summoned back when the first wards fail.",
          coreConflict: "She fears returning will reopen her disgrace.",
          outcome: "She accepts the summons and heads for the capital.",
        },
        {
          id: "stage4_2",
          title: "The Broken Ward",
          content: "Akari reaches the shrine district and discovers the wards are failing faster than expected.",
          coreConflict: "She must choose between helping citizens now or chasing the saboteur.",
          outcome: "Akari saves the district but loses the saboteur's trail.",
        },
      ],
      currentStage6Section,
      stage5CharacterDetails,
    });

    expect(prompt.user).toContain("Stage 2 summary:");
    expect(prompt.user).toContain("Stage 4 full outline context:");
    expect(prompt.user).toContain("The Broken Ward");
    expect(prompt.user).toContain("Current Stage 6 section to split into scenes:");
    expect(prompt.user).toContain("Holding the District");
    expect(prompt.user).toContain("The district is saved, but the investigation stalls.");
    expect(prompt.user).toContain("Stage 5 character cards:");
    expect(prompt.user).toContain("Akari");
    expect(prompt.user).toContain("Ren");
    expect(prompt.system).toContain("Output exactly one JSON array.");
    expect(prompt.system).toContain("The array must contain 2 to 4 objects.");
    expect(prompt.system).toContain('"title"');
    expect(prompt.system).toContain('"summary"');
    expect(prompt.system).toContain('"characterNames"');
    expect(prompt.system).toContain('"conflict"');
    expect(prompt.system).toContain('"outcome"');
    expect(prompt.system).toContain("Return only valid JSON.");
  });

  it("includes current card draft and strict JSON object contract for regeneration", () => {
    const prompt = buildStage7SceneCardRegenerationPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari returns from exile to stop the shrine wards from collapsing, uncovering a court conspiracy tied to a forgotten god.",
      stage4ExpandedParagraphs: [
        {
          id: "stage4_2",
          title: "The Broken Ward",
          content: "Akari reaches the shrine district and discovers the wards are failing faster than expected.",
          coreConflict: "She must choose between helping citizens now or chasing the saboteur.",
          outcome: "Akari saves the district but loses the saboteur's trail.",
        },
      ],
      currentStage6Section,
      stage5CharacterDetails,
      currentCard: {
        title: "Ward Fires in the Alley",
        summary: "Akari rushes into the district and realizes the wards are collapsing in multiple alleys at once.",
        characterNames: ["Akari", "Ren"],
        conflict: "She cannot both pursue the saboteur and stop the panic from spreading.",
        outcome: "Akari commits to saving the district first.",
      },
    });

    expect(prompt.user).toContain("Stage 2 summary:");
    expect(prompt.user).toContain("Current Stage 6 section context:");
    expect(prompt.user).toContain("Current Stage 7 scene card draft:");
    expect(prompt.user).toContain("Ward Fires in the Alley");
    expect(prompt.user).toContain("characterNames=Akari | Ren");
    expect(prompt.system).toContain("Output exactly one object.");
    expect(prompt.system).toContain('"title"');
    expect(prompt.system).toContain('"summary"');
    expect(prompt.system).toContain('"characterNames"');
    expect(prompt.system).toContain('"conflict"');
    expect(prompt.system).toContain('"outcome"');
  });
});
