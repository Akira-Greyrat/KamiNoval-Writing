import type { ProjectData } from "@kaminoval/domain";

type OutlineConfirmationProject = Pick<
  ProjectData,
  "novelAgentResults" | "novelAgentTasks"
>;

type OutlineConfirmationAct = {
  id: string;
  outlineConfirmed: boolean;
};

/**
 * `outlineConfirmed` is the durable gate for new work. The quality-review
 * fallback keeps projects created before that flag was made durable usable:
 * an existing completed quality report is evidence that the act has already
 * passed through the confirmation flow.
 */
export function hasConfirmedPlotTreeOutline(
  project: OutlineConfirmationProject,
  act: OutlineConfirmationAct,
) {
  if (act.outlineConfirmed) return true;

  const qualityTaskIds = new Set(
    project.novelAgentTasks
      .filter(
        (task) =>
          task.type === "review-draft" && task.plotTreeActId === act.id,
      )
      .map((task) => task.id),
  );

  return project.novelAgentResults.some(
    (result) =>
      qualityTaskIds.has(result.taskId) && result.qualityReview !== undefined,
  );
}
