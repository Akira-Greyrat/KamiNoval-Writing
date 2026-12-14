import type {
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
} from "@kaminoval/domain";

/** The stable chapter marker used by persisted first-act recommendation tasks. */
export const OPENING_RECOMMENDATION_CHAPTER_ID = "plot-tree-opening";

export type OpeningRecommendationHistoryEntry = {
  result: NovelAgentResultRecord;
  task: NovelAgentTaskRecord;
};

/**
 * First-act suggestions have no plot-tree act yet, so they cannot use the
 * per-act recommendation batch list. Their task/result records are already
 * durable, and are the source of truth after navigation or a reload.
 */
export function openingRecommendationHistory(
  tasks: readonly NovelAgentTaskRecord[],
  results: readonly NovelAgentResultRecord[],
): OpeningRecommendationHistoryEntry[] {
  const resultByTaskId = new Map(
    results.map((result) => [result.taskId, result]),
  );

  return tasks
    .filter(
      (task) =>
        task.type === "plot-branches" &&
        task.chapterId === OPENING_RECOMMENDATION_CHAPTER_ID,
    )
    .flatMap((task) => {
      const result = resultByTaskId.get(task.id);
      return result?.options.length ? [{ task, result }] : [];
    })
    .sort((left, right) =>
      right.task.createdAt.localeCompare(left.task.createdAt),
    );
}

/**
 * Recommendation tasks predate a dedicated input snapshot. Recover the
 * author-selected tags from the stable prompt line so choosing history also
 * restores the context used to make that recommendation.
 */
export function openingRecommendationGenreTags(prompt: string): string[] {
  const match = prompt.match(/(?:^|\n)用户选择的小说类别：([^\n。]*)/u);
  if (!match?.[1]) return [];

  return Array.from(
    new Set(
      match[1]
        .split(/[、，,;；/|｜]+/u)
        .map((tag) => tag.trim().replace(/\s+/gu, " ").slice(0, 24))
        .filter(Boolean),
    ),
  );
}
