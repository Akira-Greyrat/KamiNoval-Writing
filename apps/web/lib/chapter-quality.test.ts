import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import type { NovelAgentQualityReview } from "@kaminoval/domain";

import {
  buildChapterQualityReviewRequest,
  buildChapterQualityRevisionRequest,
  chapterQualityReviewMaxTokens,
  chapterQualityReviewRetryMaxTokens,
  needsChapterQualityRepair,
  shouldAdoptChapterQualityRevision,
} from "./chapter-quality";

const review: NovelAgentQualityReview = {
  overallSummary: "存在重复解释。",
  items: [
    {
      label: "展示与解释",
      score: 58,
      criteria: ["场景应由动作承担"],
      evidence: ["他很愤怒。"],
      recommendations: ["以动作替代情绪标签。"],
    },
  ],
};

describe("chapter quality gate", () => {
  it("repairs only evidenced material quality issues", () => {
    expect(needsChapterQualityRepair(review)).toBe(true);
    expect(
      needsChapterQualityRepair({
        ...review,
        items: [{ ...review.items[0]!, score: 58, evidence: [] }],
      }),
    ).toBe(false);
    expect(
      needsChapterQualityRepair({
        ...review,
        items: [{ ...review.items[0]!, score: 82 }],
      }),
    ).toBe(false);
  });

  it("adopts an automatic revision only when the final review improves it", () => {
    expect(
      shouldAdoptChapterQualityRevision(review, {
        ...review,
        items: [{ ...review.items[0]!, score: 73, evidence: [] }],
      }),
    ).toBe(true);
    expect(
      shouldAdoptChapterQualityRevision(review, {
        ...review,
        items: [{ ...review.items[0]!, score: 55 }],
      }),
    ).toBe(false);
    expect(shouldAdoptChapterQualityRevision(review, undefined)).toBe(false);
  });

  it("rejects a better-scoring revision that shrinks below the chapter range", () => {
    expect(
      shouldAdoptChapterQualityRevision(
        review,
        { ...review, items: [{ ...review.items[0]!, score: 85 }] },
        { draftText: "文".repeat(1600), minimum: 2500, maximum: 3000 },
      ),
    ).toBe(false);
  });

  it("keeps review and repair prompts evidence-led and fact-preserving", () => {
    const qualityPrompt = buildChapterQualityReviewRequest({
      phase: "initial",
      originalRequest: "生成第六章，保留井底伏笔。",
    });
    const revisionPrompt = buildChapterQualityRevisionRequest({
      originalRequest: "生成第六章，保留井底伏笔。",
      review,
    });

    expect(qualityPrompt).toContain("items 必须恰好覆盖");
    expect(qualityPrompt).toContain("[chapter-quality-gate]");
    expect(qualityPrompt).toContain("绝不可据此判断作者身份");
    expect(qualityPrompt).toContain("比喻触发词");
    expect(qualityPrompt).toContain("相邻章节复述");
    expect(qualityPrompt).toContain("倒计时或时间推进");
    expect(qualityPrompt).toContain("已经由行动证明的规则");
    expect(
      buildChapterQualityReviewRequest({
        deterministicEvidence: "本地扫描候选",
        phase: "initial",
        originalRequest: "生成第六章，保留井底伏笔。",
      }),
    ).toContain("本地扫描候选");
    expect(revisionPrompt).toContain("保持事件顺序");
    expect(revisionPrompt).toContain("不得为消除模板腔而新增事件");
    expect(revisionPrompt).toContain("重复比喻");
    expect(revisionPrompt).toContain("不要为了修正文风而追加反转");
    expect(revisionPrompt).toContain("保留真正未知");
    expect(revisionPrompt).toContain("他很愤怒。");
  });

  it("reserves a thinking-safe budget and retries only no-text token exhaustion", () => {
    expect(chapterQualityReviewMaxTokens(1_600)).toBe(32_000);
    expect(chapterQualityReviewMaxTokens(48_000)).toBe(48_000);
    expect(
      chapterQualityReviewRetryMaxTokens(32_000, {
        code: "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT",
      }),
    ).toBe(64_000);
    expect(
      chapterQualityReviewRetryMaxTokens(32_000, new Error("network failed")),
    ).toBeNull();
  });

  it("uses the thinking-safe review budget in plot-tree chapter generation", async () => {
    const route = await readFile(
      resolve(
        process.cwd(),
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
      ),
      "utf8",
    );

    expect(route).toContain("chapterQualityReviewMaxTokens");
    expect(route).toContain("chapterQualityReviewRetryMaxTokens");
  });

  it("treats an unavailable quality gate as non-blocking after prose exists", async () => {
    const route = await readFile(
      resolve(
        process.cwd(),
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
      ),
      "utf8",
    );

    expect(route).toContain("await reviewChapterQuality(");
    expect(route).toContain(").catch(() => undefined)");
    expect(route).toContain(
      "Checkpoint the primary manuscript before optional quality work.",
    );
  });

  it("includes review and revision without account checks", async () => {
    const routePaths = [
      "apps/web/app/api/projects/[projectId]/writing-assistant/route.ts",
      "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
    ];

    for (const routePath of routePaths) {
      const route = await readFile(resolve(process.cwd(), routePath), "utf8");

      expect(route).not.toContain("account-access");
      expect(route).toContain("buildChapterQualityReviewRequest");
      expect(route).toContain("buildChapterQualityRevisionRequest");
    }
  });
});
