import { describe, expect, it } from "vitest";

import type { NovelAgentTaskRecord } from "@kaminoval/domain";

import {
  PLOT_TREE_WORLD_UPDATE_TASK_MARKER,
  isPlotTreeWorldUpdateTask,
} from "./plot-tree-world-update";

function task(input: Partial<NovelAgentTaskRecord>): NovelAgentTaskRecord {
  return {
    id: "task_default",
    type: "review-draft",
    chapterId: "act_1",
    prompt: "普通审校任务",
    contextManifest: [],
    createdAt: "2026-09-13T09:00:00.000Z",
    ...input,
  };
}

describe("isPlotTreeWorldUpdateTask", () => {
  it("recognizes the durable marker used by newly submitted world-update tasks", () => {
    expect(
      isPlotTreeWorldUpdateTask(
        task({
          prompt: `${PLOT_TREE_WORLD_UPDATE_TASK_MARKER}\n确认后的档案同步任务`,
        }),
      ),
    ).toBe(true);
  });

  it("recognizes world-update tasks created before the durable marker", () => {
    expect(
      isPlotTreeWorldUpdateTask(
        task({ prompt: "这是确认后的档案同步任务，不是泛泛审阅。" }),
      ),
    ).toBe(true);
  });

  it("does not mistake an ordinary outline quality review for a world update", () => {
    expect(
      isPlotTreeWorldUpdateTask(
        task({ prompt: "请检查本幕大纲的角色动机与节奏。" }),
      ),
    ).toBe(false);
  });
});
