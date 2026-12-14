import type { ArtifactPatchRecord, ProjectData } from "@kaminoval/domain";

import { applyArtifactPatches } from "./novel-agent/artifact-patches";

function hasOperation(
  operationsJson: string,
  operationNames: readonly string[],
) {
  try {
    const operations = JSON.parse(operationsJson) as unknown;
    if (!Array.isArray(operations)) return false;
    return operations.some((operation) => {
      if (
        !operation ||
        typeof operation !== "object" ||
        Array.isArray(operation)
      ) {
        return false;
      }
      const candidate = operation as Record<string, unknown>;
      const name = candidate.op ?? candidate.type ?? candidate.action;
      return (
        typeof name === "string" &&
        operationNames.includes(name.trim())
      );
    });
  } catch {
    return false;
  }
}

function hasRecordCreateOperation(operationsJson: string) {
  return hasOperation(operationsJson, [
    "create-record",
    "create-character",
    "add-character",
    "create-location",
    "add-location",
  ]);
}

function hasProfileSyncOperation(operationsJson: string) {
  return hasOperation(operationsJson, [
    "create-record",
    "create-character",
    "add-character",
    "create-location",
    "add-location",
  ]);
}

function latestQualityReviewForAct(project: ProjectData, actId: string) {
  const tasksById = new Map(
    project.novelAgentTasks.map((task) => [task.id, task]),
  );

  return project.novelAgentResults
    .flatMap((result) => {
      const task = tasksById.get(result.taskId);
      return task?.type === "review-draft" &&
        task.plotTreeActId === actId &&
        result.qualityReview
        ? [{ result, task }]
        : [];
    })
    .sort((left, right) =>
      right.task.createdAt.localeCompare(left.task.createdAt),
    )[0];
}

/**
 * An outline becomes canon only after its quality review is confirmed. At that
 * point, apply just that review's explicit create-profile proposals. Identity
 * reveals stay proposed until the corresponding chapter prose actually writes
 * the reveal, so a planned later beat never leaks a canonical name early.
 */
export function applyConfirmedOutlineProfiles(
  project: ProjectData,
  actId: string,
) {
  const review = latestQualityReviewForAct(project, actId);
  if (!review) return { characterCount: 0, locationCount: 0 };

  const eligiblePatchIds = new Set(
    review.result.options.flatMap((option) => option.artifactPatchIds),
  );
  const patches = project.artifactPatchHistory.filter(
    (patch) =>
      patch.taskId === review.task.id &&
      eligiblePatchIds.has(patch.id) &&
      patch.status === "proposed" &&
      (patch.kind === "character" || patch.kind === "location") &&
      hasProfileSyncOperation(patch.operationsJson),
  );

  if (patches.length === 0) return { characterCount: 0, locationCount: 0 };

  const application = applyArtifactPatches(project, patches, {
    patchIds: patches.map((patch) => patch.id),
  });

  if (application.updatedPatches.length > 0) {
    const updatedById = new Map(
      application.updatedPatches.map((patch) => [patch.id, patch]),
    );
    project.artifactPatchHistory = project.artifactPatchHistory.map(
      (patch) => updatedById.get(patch.id) ?? patch,
    );
  }

  return {
    characterCount: application.applied.filter(
      (patch) =>
        patch.kind === "character" && hasRecordCreateOperation(patch.operationsJson),
    ).length,
    locationCount: application.applied.filter(
      (patch) =>
        patch.kind === "location" && hasRecordCreateOperation(patch.operationsJson),
    ).length,
  };
}
