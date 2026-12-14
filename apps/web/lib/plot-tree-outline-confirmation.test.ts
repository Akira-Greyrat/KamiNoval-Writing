import { describe, expect, it } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

import { hasConfirmedPlotTreeOutline } from "./plot-tree-outline-confirmation";

describe("plot tree outline confirmation", () => {
  it("keeps an explicitly confirmed outline eligible", () => {
    const project = createEmptyProject({ name: "测试" });

    expect(
      hasConfirmedPlotTreeOutline(project, {
        id: "act-1",
        outlineConfirmed: true,
      }),
    ).toBe(true);
  });

  it("recognizes a legacy completed quality review as prior confirmation", () => {
    const project = createEmptyProject({ name: "测试" });
    project.novelAgentTasks.push({
      id: "quality-task",
      type: "review-draft",
      chapterId: "act-1",
      plotTreeActId: "act-1",
      prompt: "质检",
      contextManifest: [],
      createdAt: "2026-08-22T00:00:00.000Z",
    });
    project.novelAgentResults.push({
      id: "quality-result",
      taskId: "quality-task",
      options: [],
      qualityReview: { overallSummary: "可确认", items: [] },
      createdAt: "2026-08-22T00:00:00.000Z",
    });

    expect(
      hasConfirmedPlotTreeOutline(project, {
        id: "act-1",
        outlineConfirmed: false,
      }),
    ).toBe(true);
  });

  it("keeps an unreviewed outline locked", () => {
    const project = createEmptyProject({ name: "测试" });

    expect(
      hasConfirmedPlotTreeOutline(project, {
        id: "act-1",
        outlineConfirmed: false,
      }),
    ).toBe(false);
  });
});
