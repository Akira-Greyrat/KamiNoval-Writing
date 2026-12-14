import { describe, expect, it } from "vitest";

import {
  buildStage5AllCardsPrompt,
  buildStage5SingleCardPrompt,
} from "./stage5-character-card-prompts";

describe("stage5 character card prompts", () => {
  it("includes Stage 3 ids in batch generation prompt", () => {
    const prompt = buildStage5AllCardsPrompt({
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

    expect(prompt.systemPrompt).toContain("sourceStage3SummaryId");
    expect(prompt.userPrompt).toContain("stage3_1");
    expect(prompt.userPrompt).toContain("failed acolyte");
  });

  it("includes current card context in single regeneration prompt", () => {
    const prompt = buildStage5SingleCardPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      currentCard: {
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        backstory: "She left the capital in disgrace.",
        arc: "She learns to accept visible responsibility.",
      },
    });

    expect(prompt.userPrompt).toContain("Current card name: Akari");
    expect(prompt.systemPrompt).toContain("exactly one object");
  });
});
