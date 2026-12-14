import { describe, expect, it } from "vitest";

import { analyzeWritingStyleFingerprint, sampleWritingStyleText } from "../src";

describe("writing style fingerprint", () => {
  const sample = [
    "陆知远推开门。雨像细针一样落下来，他没有回头。\n\n“别进去。”老人说。陆知远却笑了，像是早知道门后有什么。",
    "\n\n",
    "不是雨声，而是井底有人在数他的脚步。陆知远停住，难道那个人从未离开？\n\n“你听见了吗？”他问。没有人回答。",
  ].join("");

  it("derives a bounded, source-wording-free statistical baseline", () => {
    const fingerprint = analyzeWritingStyleFingerprint(sample);

    expect(fingerprint.sourceCharacterCount).toBeGreaterThan(20);
    expect(fingerprint.sampledCharacterCount).toBeGreaterThan(20);
    expect(fingerprint.averageSentenceLength).toBeGreaterThan(0);
    expect(fingerprint.sentenceLengthP75).toBeGreaterThanOrEqual(
      fingerprint.sentenceLengthP25,
    );
    expect(fingerprint.dialogueRatio).toBeGreaterThan(0);
    expect(
      fingerprint.signals.find((signal) => signal.kind === "metaphor")?.count,
    ).toBeGreaterThan(0);
    expect(
      fingerprint.signals.find((signal) => signal.kind === "contrastReveal")
        ?.count,
    ).toBeGreaterThan(0);
  });

  it("samples the opening, middle, and ending instead of only taking the start", () => {
    const source = [
      "开".repeat(16_000),
      "中".repeat(16_000),
      "结".repeat(16_000),
    ].join("");
    const sampled = sampleWritingStyleText(source, 12_000, 3);

    expect(sampled.text).toContain("开");
    expect(sampled.text).toContain("中");
    expect(sampled.text).toContain("结");
    expect(sampled.regions).toEqual(["开篇", "中段 1", "结尾"]);
  });
});
