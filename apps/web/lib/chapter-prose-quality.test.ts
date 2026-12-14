import { describe, expect, it } from "vitest";

import {
  analyzeActNarrativeRhythm,
  analyzeChapterProseQuality,
  buildChapterGenerationCraftBrief,
  buildChapterVariationBrief,
  formatChapterProseQualityEvidence,
} from "./chapter-prose-quality";
import { collectWritingQualityWarnings } from "./writing-quality-warnings";

const chapters = [
  {
    id: "chapter-1",
    title: "第一章",
    summary: "陆知远发现井底的火光。",
    content:
      "陆知远按住井沿，火光从石缝里钻出来。村长站在井口，没有说话。原来井底有人在等他。",
  },
  {
    id: "chapter-2",
    title: "第二章",
    summary: "他带着骨符离开村子。",
    content:
      "陆知远按住井沿，火光从石缝里钻出来。猎户把骨符塞进他掌心。不是火在追人，而是井在吐火。",
  },
  { id: "chapter-3", title: "第三章", summary: "进入荒庙。", content: "" },
];

describe("chapter prose quality signals", () => {
  it("creates a compact variation brief from prior chapters only", () => {
    const brief = buildChapterVariationBrief({
      chapters,
      currentChapterId: "chapter-3",
    });

    expect(brief).toContain("最近 2 章趋势");
    expect(brief).toContain("《第一章》");
    expect(brief).not.toContain("《第三章》");
    expect(brief).toContain("结构自然度风险卡");
    expect(brief).toContain("信息必须改变场景");
  });

  it("places disclosure, chapter rhythm, and sentence rhythm constraints in the initial draft brief", () => {
    const brief = buildChapterGenerationCraftBrief();

    expect(brief).toContain("信息按当下行动所需分层揭示");
    expect(brief).toContain("验证线索→得出结论→追加一条规则");
    expect(brief).toContain("简单过场可以更短");
    expect(brief).toContain("完整且有层次的长句");
    expect(brief).toContain("不要输出说明或自检过程");
  });

  it("reports local candidates as evidence rather than a verdict", () => {
    const analysis = analyzeChapterProseQuality({
      chapters,
      currentChapterId: "chapter-3",
      currentContent:
        "不是门在响，而是井在叫。不是风在动，而是骨符在抖。不是火在近，而是影子先到了。不是村子在醒，而是死人回来了。像雾，像灰，像手，像嘴，像钩子，像枯骨，仿佛有人贴在墙后，如同火在呼吸，宛如井底睁眼，似乎天也低了头。陆知远按住井沿，火光从石缝里钻出来。",
    });

    expect(analysis.signals.map((signal) => signal.id)).toEqual(
      expect.arrayContaining([
        "formulaic-contrast",
        "simile-density",
        "literal-repetition",
      ]),
    );
    expect(formatChapterProseQualityEvidence(analysis)).toContain(
      "均需结合语境复核",
    );
  });

  it("surfaces structural-naturalness candidates as evidence, not verdicts", () => {
    const analysis = analyzeChapterProseQuality({
      chapters,
      currentChapterId: "chapter-3",
      currentContent: [
        "陆知远把骨符放在桌上，这说明井底的火不是天灾。",
        "村长盯着骨符，原来井底的人早就等着他。",
        "猎户点了点头，这意味着火已经找到了出口。",
        "婆娘低声说，答案是把骨符重新送回井里。",
        "猎户说：“其实问题在于我们都不该碰那口井。”",
        "婆娘说：“真正的原因是火在找钥匙。”",
        "村长说：“我们应该明白，答案不在村外。”",
        "陆知远决定离开村子。",
        "他选择带走骨符。",
        "他接受了井底的交易。",
      ].join("\n"),
    });

    expect(analysis.signals.map((signal) => signal.id)).toEqual(
      expect.arrayContaining([
        "answer-corridor",
        "shared-author-voice",
        "character-formation-gap",
      ]),
    );
    expect(analysis.riskCards.map((card) => card.id)).toEqual(
      expect.arrayContaining([
        "answer-must-change-the-scene",
        "character-interest-before-consensus",
        "formation-needs-a-process",
      ]),
    );
    expect(formatChapterProseQualityEvidence(analysis)).toContain(
      "不能直接当作缺陷",
    );
  });

  it("reports whole-act rhythm without treating uniformity as a verdict", () => {
    const report = analyzeActNarrativeRhythm({ chapters });

    expect(report.summary).toContain("不评价作者身份");
    expect(report.chapters).toHaveLength(2);
    expect(report.chapters[0]?.ending).toBeTruthy();
  });

  it("turns deterministic candidates into display-only warning excerpts", () => {
    const content =
      "不是门在响，而是井在叫。不是风在动，而是骨符在抖。不是火在近，而是影子先到了。不是村子在醒，而是死人回来了。";
    const analysis = analyzeChapterProseQuality({
      chapters,
      currentChapterId: "chapter-3",
      currentContent: content,
    });

    expect(collectWritingQualityWarnings(analysis, content)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          title: "纠正揭示句式候选",
          text: expect.stringContaining("不是"),
        }),
      ]),
    );
  });

  it("marks explicit whitelist candidates without waiting for a high chapter-wide threshold", () => {
    const warnings = collectWritingQualityWarnings(
      null,
      [
        "不是井在响，而是井底有人敲门。",
        "村长、猎户、药婆都退到了墙边。",
        "核心是：先把骨符送回井里。",
        "说白了，这事不能再拖。",
        "火已经找到出口。这意味着井口不再安全。换句话说，谁靠近谁就得付代价。",
      ].join("\n"),
    );

    expect(warnings.map((warning) => warning.title)).toEqual(
      expect.arrayContaining([
        "翻案腔候选",
        "顿号罗列密度候选",
        "提示语冒号候选",
        "结论起手式候选",
        "解释复述候选",
      ]),
    );
  });
});
