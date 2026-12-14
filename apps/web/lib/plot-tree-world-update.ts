import type { NovelAgentTaskRecord } from "@kaminoval/domain";

export const PLOT_TREE_WORLD_UPDATE_TASK_MARKER =
  "[kaminoval:plot-tree-world-update]";

const legacyWorldUpdatePromptMarkers = [
  "确认后的档案同步任务",
  "提出需要同步到世界观的事实",
];

/**
 * Identifies the review-draft task that produced persisted plot-tree world
 * updates. The legacy markers keep existing projects recoverable after the
 * durable marker was introduced.
 */
export function isPlotTreeWorldUpdateTask(
  task: Pick<NovelAgentTaskRecord, "prompt" | "type">,
) {
  if (task.type !== "review-draft") return false;

  const prompt = task.prompt.trim();
  return (
    prompt.startsWith(PLOT_TREE_WORLD_UPDATE_TASK_MARKER) ||
    legacyWorldUpdatePromptMarkers.some((marker) => prompt.includes(marker))
  );
}
