import type {
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
  Scene,
  SceneProseQualityReview,
} from "@kaminoval/domain";

type SceneQualityHistory = {
  novelAgentResults: NovelAgentResultRecord[];
  novelAgentTasks: NovelAgentTaskRecord[];
};

/**
 * Before scene-level reviews were introduced, completed prose reviews were
 * retained as generic agent records. Recover the latest matching record so
 * existing projects do not lose access to reports after the upgrade. New
 * reviews always use `scene.proseQualityReview`, which includes a draft guard.
 */
export function resolveSceneProseQualityReview(
  project: SceneQualityHistory,
  scene: Scene,
): SceneProseQualityReview | undefined {
  if (scene.proseQualityReview) return scene.proseQualityReview;

  const taskById = new Map(
    project.novelAgentTasks.map((task) => [task.id, task]),
  );
  const legacy = project.novelAgentResults
    .flatMap((result) => {
      const task = taskById.get(result.taskId);
      return task?.type === "review-draft" &&
        task.sceneId === scene.id &&
        result.qualityReview
        ? [{ result, task }]
        : [];
    })
    .sort((left, right) => right.task.createdAt.localeCompare(left.task.createdAt))[0];

  if (!legacy?.result.qualityReview) return undefined;

  return {
    checkedContent: scene.context,
    completedAt: legacy.task.createdAt,
    review: legacy.result.qualityReview,
    warningsVisible: true,
  };
}
