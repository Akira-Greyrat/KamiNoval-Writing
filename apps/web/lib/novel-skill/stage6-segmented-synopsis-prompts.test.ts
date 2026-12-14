import { describe, expect, it } from "vitest";

import {
  buildStage6SynopsisSectionPrompt,
  buildStage6SynopsisSectionRegenerationPrompt,
} from "./stage6-segmented-synopsis-prompts";

describe("stage6 segmented synopsis prompts", () => {
  const currentStage4Paragraph = {
    id: "stage4_2",
    title: "The Broken Ward",
    content: "Akari reaches the shrine district and discovers the wards are failing faster than expected.",
    coreConflict: "She must choose between helping citizens now or chasing the saboteur.",
    outcome: "Akari saves the district but loses the saboteur's trail.",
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

  const stage3CharacterSummaries = [
    {
      id: "stage3_akari",
      name: "Akari",
      role: "Protagonist",
      motivation: "Protect the last shrine ward.",
      conflict: "She doubts she deserves the god's trust.",
      summary: "A disgraced shrine maiden forced back into the capital's crisis.",
    },
    {
      id: "stage3_ren",
      name: "Ren",
      role: "Investigator ally",
      motivation: "Expose the saboteur before the court buries the truth.",
      conflict: "He trusts evidence more than people.",
      summary: "A court investigator whose caution slows every alliance.",
    },
  ];

  it("includes Stage 1-5 context, current Stage 4 paragraph, and JSON contract for generation", () => {
    const prompt = buildStage6SynopsisSectionPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence: "A disgraced shrine maiden must stop a divine collapse before the capital falls.",
      stage2OneParagraph:
        "Akari returns from exile to stop the shrine wards from collapsing, uncovering a court conspiracy tied to a forgotten god.",
      stage3CharacterSummaries,
      stage4ExpandedParagraphs: [
        {
          id: "stage4_1",
          title: "Call Back to the Capital",
          content: "Akari is summoned back when the first wards fail.",
          coreConflict: "She fears returning will reopen her disgrace.",
          outcome: "She accepts the summons and heads for the capital.",
        },
        currentStage4Paragraph,
      ],
      currentStage4Paragraph,
      stage5CharacterDetails,
    });

    expect(prompt.user).toContain("Stage 1 sentence:");
    expect(prompt.user).toContain("Stage 2 summary:");
    expect(prompt.user).toContain("Stage 3 character summaries:");
    expect(prompt.user).toContain("stage3_akari");
    expect(prompt.user).toContain("A court investigator whose caution slows every alliance.");
    expect(prompt.user).toContain("Current Stage 4 paragraph to expand:");
    expect(prompt.user).toContain("The Broken Ward");
    expect(prompt.user).toContain("Akari");
    expect(prompt.user).toContain("Ren");
    expect(prompt.system).toContain('"title"');
    expect(prompt.system).toContain('"summary"');
    expect(prompt.system).toContain('"beats"');
    expect(prompt.system).toContain('"characterNames"');
    expect(prompt.system).toContain('"outcome"');
    expect(prompt.system).toContain("Return only valid JSON.");
  });

  it("includes current section draft and strict JSON contract for regeneration", () => {
    const prompt = buildStage6SynopsisSectionRegenerationPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence: "A disgraced shrine maiden must stop a divine collapse before the capital falls.",
      stage2OneParagraph:
        "Akari returns from exile to stop the shrine wards from collapsing, uncovering a court conspiracy tied to a forgotten god.",
      stage3CharacterSummaries,
      stage4ExpandedParagraphs: [currentStage4Paragraph],
      currentStage4Paragraph,
      stage5CharacterDetails,
      currentSection: {
        title: "Holding the District",
        summary: "Akari chooses the district over the chase and pays for it with lost momentum.",
        beats: [
          "Akari sees panic spreading through the district.",
          "She coordinates an emergency ward ritual with Ren.",
          "The saboteur escapes while the district stabilizes.",
        ],
        characterNames: ["Akari", "Ren"],
        outcome: "The district is saved, but the investigation stalls.",
      },
    });

    expect(prompt.user).toContain("Stage 3 character summaries:");
    expect(prompt.user).toContain("Current Stage 6 section draft:");
    expect(prompt.user).toContain("Holding the District");
    expect(prompt.user).toContain("Akari chooses the district over the chase");
    expect(prompt.user).toContain("characterNames=Akari | Ren");
    expect(prompt.system).toContain("Output exactly one object.");
    expect(prompt.system).toContain('"beats" must be an array of 2 to 4 strings.');
  });
});
