import { describe, expect, it } from "vitest";

import {
  buildSnowflakeStage1Prompt,
  buildSnowflakeStage2Prompt,
} from "./snowflake-prompts";

describe("snowflake prompt builders", () => {
  it("builds a stage 1 prompt with project context", () => {
    const result = buildSnowflakeStage1Prompt({
      projectName: "Glass Harbor",
      genre: "Mystery",
      premise:
        "a grieving ferry captain discovers her brother may have staged his own death",
      currentText: "A boatwoman searches for the truth.",
    });

    expect(result.stage).toBe(1);
    expect(result.systemPrompt).toContain("Return exactly 3 concise candidate suggestions");
    expect(result.userPrompt).toContain("Task: Generate Snowflake Method Stage 1 candidates.");
    expect(result.userPrompt).toContain("Project: Glass Harbor");
    expect(result.userPrompt).toContain("Genre: Mystery");
    expect(result.userPrompt).toContain(
      "Premise notes: a grieving ferry captain discovers her brother may have staged his own death",
    );
    expect(result.userPrompt).toContain(
      "Current draft: A boatwoman searches for the truth.",
    );
  });

  it("builds a stage 2 prompt with the stage 1 sentence", () => {
    const result = buildSnowflakeStage2Prompt({
      projectName: "Glass Harbor",
      genre: "Mystery",
      premise:
        "a grieving ferry captain discovers her brother may have staged his own death",
      stage1OneSentence:
        "A grieving ferry captain learns her brother faked his death and must decide whether to expose him.",
    });

    expect(result.stage).toBe(2);
    expect(result.systemPrompt).toContain("fiction development assistant");
    expect(result.userPrompt).toContain(
      "Task: Expand a Snowflake Method Stage 1 sentence into Stage 2 paragraph candidates.",
    );
    expect(result.userPrompt).toContain("Project: Glass Harbor");
    expect(result.userPrompt).toContain("Genre: Mystery");
    expect(result.userPrompt).toContain(
      "Stage 1 sentence: A grieving ferry captain learns her brother faked his death and must decide whether to expose him.",
    );
    expect(result.userPrompt).toContain(
      "Return exactly 3 options, one per line.",
    );
  });

  it("uses safe fallbacks for missing optional fields", () => {
    const result = buildSnowflakeStage1Prompt({
      projectName: "   ",
    });

    expect(result.userPrompt).toContain("Project: Untitled project");
    expect(result.userPrompt).toContain("Genre: Unspecified");
    expect(result.userPrompt).toContain(
      "Premise notes: No premise has been written yet.",
    );
  });
});
