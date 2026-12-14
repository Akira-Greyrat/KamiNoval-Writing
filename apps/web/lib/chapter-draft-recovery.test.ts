import { describe, expect, it } from "vitest";

import {
  chapterProsePrimaryInstruction,
  hasSaveableChapterDraft,
} from "./chapter-draft-recovery";

describe("chapter draft recovery", () => {
  it("recognizes the structured response shape from the failed batch", () => {
    expect(
      hasSaveableChapterDraft([{ draftText: "" }, { draftText: "   " }]),
    ).toBe(false);
    expect(hasSaveableChapterDraft([{ draftText: "可保存的完整正文。" }])).toBe(
      true,
    );
  });

  it("makes prose the primary output before the provider is contacted", () => {
    const instruction = chapterProsePrimaryInstruction(60);

    expect(instruction).toContain("第 60 章");
    expect(instruction).toContain("只输出正文文本");
    expect(instruction).toContain(
      "不要输出 JSON、options、storyFacts、continuity",
    );
  });
});
