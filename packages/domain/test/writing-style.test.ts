import { describe, expect, it } from "vitest";

import {
  createEmptyProject,
  createEmptyWritingStyle,
  projectDataSchema,
} from "../src";

describe("writing style profiles", () => {
  it("defaults legacy projects to an empty style collection", () => {
    const legacy = { ...createEmptyProject() } as Record<string, unknown>;
    delete legacy.writingStyles;
    delete legacy.activeWritingStyleId;

    const parsed = projectDataSchema.parse(legacy);

    expect(parsed.writingStyles).toEqual([]);
    expect(parsed.activeWritingStyleId).toBeUndefined();
    expect(parsed.writingGuidance).toMatchObject({
      pacing: "均衡",
      sceneSummaryBalance: "场景为主",
      turnDensity: "适中",
    });
  });

  it("round-trips an active writing style", () => {
    const project = createEmptyProject();
    const style = createEmptyWritingStyle({ name: "冷峻短句" });
    style.tags = ["克制", "悬疑"];
    project.writingStyles = [style];
    project.activeWritingStyleId = style.id;

    const parsed = projectDataSchema.parse(project);

    expect(parsed.writingStyles).toEqual([style]);
    expect(parsed.activeWritingStyleId).toBe(style.id);
  });

  it("keeps an optional statistical fingerprint while remaining compatible with old styles", () => {
    const project = createEmptyProject();
    const style = createEmptyWritingStyle({ name: "统计文风" });
    style.fingerprint = {
      sourceCharacterCount: 1200,
      sampledCharacterCount: 1200,
      sampleRegions: ["全文"],
      sentenceCount: 80,
      averageSentenceLength: 15,
      sentenceLengthStdDev: 4,
      sentenceLengthP25: 11,
      sentenceLengthP75: 19,
      shortSentenceRatio: 0.3,
      paragraphCount: 20,
      averageParagraphLength: 60,
      paragraphLengthMinimum: 22,
      paragraphLengthMaximum: 130,
      characterDiversity: 0.2,
      dialogueRatio: 0.18,
      repeatedOpenings: [{ text: "他看", count: 3 }],
      signals: [{ kind: "metaphor", count: 4, perThousand: 3.3 }],
    };
    project.writingStyles = [style];

    const parsed = projectDataSchema.parse(project);

    expect(parsed.writingStyles[0]?.fingerprint?.sentenceLengthP25).toBe(11);
    expect(parsed.writingStyles[0]?.fingerprint?.signals[0]?.kind).toBe(
      "metaphor",
    );
  });
});
