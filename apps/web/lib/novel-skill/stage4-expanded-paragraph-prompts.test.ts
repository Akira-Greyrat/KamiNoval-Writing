import { describe, expect, it } from "vitest";

import { buildStage4ExpandedParagraphPrompt } from "./stage4-expanded-paragraph-prompts";

describe("buildStage4ExpandedParagraphPrompt", () => {
  it("includes Stage 2 and Stage 3 cast context", () => {
    const prompt = buildStage4ExpandedParagraphPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
      stage3CharacterSummaries: [
        {
          name: "Akari",
          role: "Protagonist",
          summary: "A failed acolyte thrust back into divine responsibility.",
        },
      ],
    });

    expect(prompt.systemPrompt).toContain("valid JSON");
    expect(prompt.userPrompt).toContain("Stage 2 summary");
    expect(prompt.userPrompt).toContain("Akari");
    expect(prompt.userPrompt).toContain("coreConflict");
  });
});
