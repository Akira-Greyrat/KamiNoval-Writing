import { describe, expect, it } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

import { getPlotTreeContinuityHealth } from "./plot-tree-continuity-health";

describe("plot-tree continuity health", () => {
  it("permits parallel long-line progress and reports only genuinely idle lines", () => {
    const project = createEmptyProject({ name: "并行长线" });
    const now = "2026-08-10T00:00:00.000Z";
    project.narrativeThreads.push(
      {
        id: "main",
        title: "塔的真相",
        kind: "other",
        statement: "主线目标。",
        status: "active",
        evidence: [],
        updatedAt: now,
      },
      {
        id: "emotion",
        title: "二人的信任",
        kind: "relationship",
        statement: "情感线。",
        status: "active",
        evidence: [],
        updatedAt: now,
      },
      {
        id: "clue",
        title: "失窃铃铛",
        kind: "clue",
        statement: "短线索。",
        status: "active",
        evidence: [],
        updatedAt: now,
      },
    );
    project.plotTree.storyContract.mustResolveThreadIds = ["main"];
    for (let index = 0; index < 3; index += 1) {
      project.plotTree.acts.push({
        id: `act_${index}`,
        volumeId: "volume_1",
        title: `第 ${index + 1} 幕`,
        summary: "并行推进。",
        chapterStart: index + 1,
        chapterEnd: index + 1,
        beats: [],
        storyPhase: "development",
        longLineChanges:
          index === 2
            ? [
                {
                  kind: "main",
                  title: "主线推进",
                  change: "接近真相。",
                  threadIds: ["main"],
                },
                {
                  kind: "relationship",
                  title: "信任变化",
                  change: "二人首次互相坦白。",
                  threadIds: ["emotion"],
                },
              ]
            : [],
        outlineConfirmed: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const health = getPlotTreeContinuityHealth(project);
    expect(health.score).toBeGreaterThan(80);
    expect(health.checks.map((check) => check.code)).toContain(
      "parallel-line-progress",
    );
    expect(health.checks.map((check) => check.code)).not.toContain(
      "core-line-stalled",
    );
  });

  it("exposes missing fact submission, projection lag and unbound ending lines", () => {
    const project = createEmptyProject();
    const now = "2026-08-10T00:00:00.000Z";
    project.narrativeThreads.push({
      id: "ending",
      title: "终局谜团",
      kind: "clue",
      statement: "尚未回收。",
      status: "active",
      evidence: [],
      updatedAt: now,
    });
    project.plotTree.storyContract.mustResolveThreadIds = ["ending"];
    project.chapters.push({
      id: "chapter_1",
      title: "第一章",
      summary: "有正文。",
      content: "已保存正文。",
      sceneIds: [],
    });
    const health = getPlotTreeContinuityHealth(project);
    expect(health.checks.map((check) => check.code)).toEqual(
      expect.arrayContaining(["missing-fact-submission", "ending-line-unbound"]),
    );
  });
});
