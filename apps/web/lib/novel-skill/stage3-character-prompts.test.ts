import { describe, expect, it } from "vitest";

import { buildStage3CharacterPrompt } from "./stage3-character-prompts";

describe("buildStage3CharacterPrompt", () => {
  it("includes Stage 1 and Stage 2 context", () => {
    const prompt = buildStage3CharacterPrompt({
      projectName: "Kami Novel",
      genre: "fantasy",
      stage1OneSentence:
        "A failed acolyte must restore a god before the last ward falls.",
      stage2OneParagraph:
        "Akari is forced out of exile when the shrine wards begin collapsing around the capital.",
    });

    expect(prompt.systemPrompt).toContain("valid JSON");
    expect(prompt.userPrompt).toContain("Kami Novel");
    expect(prompt.userPrompt).toContain("failed acolyte");
    expect(prompt.userPrompt).toContain("shrine wards");
  });
});
