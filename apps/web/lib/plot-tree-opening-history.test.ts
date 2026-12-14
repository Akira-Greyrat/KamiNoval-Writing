import { describe, expect, it } from "vitest";

import type {
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
} from "@kaminoval/domain";

import {
  openingRecommendationGenreTags,
  openingRecommendationHistory,
} from "./plot-tree-opening-history";

function task(input: Partial<NovelAgentTaskRecord>): NovelAgentTaskRecord {
  return {
    id: "task_default",
    type: "plot-branches",
    chapterId: "plot-tree-opening",
    prompt: "用户选择的小说类别：修仙、轻松、后宫。",
    contextManifest: [],
    createdAt: "2026-09-12T09:00:00.000Z",
    ...input,
  };
}

function result(
  input: Partial<NovelAgentResultRecord>,
): NovelAgentResultRecord {
  return {
    id: "result_default",
    taskId: "task_default",
    options: [
      {
        id: "option_default",
        title: "起步方向",
        summary: "一条可采用的第一幕起步建议。",
        rationale: "用于测试。",
        risks: [],
        artifactPatchIds: [],
      },
    ],
    createdAt: "2026-09-12T09:00:00.000Z",
    ...input,
  };
}

describe("openingRecommendationHistory", () => {
  it("restores completed opening recommendations from persisted task results", () => {
    const older = task({ id: "opening_old" });
    const newer = task({
      id: "opening_new",
      createdAt: "2026-09-12T10:00:00.000Z",
    });

    const history = openingRecommendationHistory(
      [older, newer, task({ id: "next_act", chapterId: "act_1" })],
      [result({ taskId: older.id }), result({ taskId: newer.id })],
    );

    expect(history.map((entry) => entry.task.id)).toEqual([
      "opening_new",
      "opening_old",
    ]);
  });

  it("recovers the tags used to generate a historical recommendation", () => {
    expect(
      openingRecommendationGenreTags(
        "标题\n用户选择的小说类别：修仙、轻松、后宫。\n其余指令",
      ),
    ).toEqual(["修仙", "轻松", "后宫"]);
  });
});
