import { NextResponse } from "next/server";

import type { ArtifactPatchRecord } from "@kaminoval/domain";

import { applyArtifactPatches } from "../../../../../../../lib/novel-agent/artifact-patches";
import type {
  NovelAgentApplyPatchRequest,
  NovelAgentApplyPatchResponse,
} from "../../../../../../../lib/novel-agent/types";
import { getStorage } from "../../../../../../../lib/storage";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function patchWithUi(patch: ArtifactPatchRecord, index: number) {
  return {
    ...patch,
    label: patch.summary.trim() || `Artifact patch ${index + 1}`,
    uiId: `novel-agent-patch-${patch.id}`,
  };
}

function mergeUpdatedPatches(
  current: ArtifactPatchRecord[],
  updated: ArtifactPatchRecord[],
) {
  const byId = new Map(updated.map((patch) => [patch.id, patch]));

  return current.map((patch) => byId.get(patch.id) ?? patch);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string; taskId: string }> },
) {
  try {
    const { projectId, taskId } = await context.params;
    const body = (await request.json()) as NovelAgentApplyPatchRequest;
    const patchIds = stringArray(body.patchIds);
    const rejectPatchIds = stringArray(body.rejectPatchIds);
    const explicitHighRiskPatchIds = new Set(stringArray(body.explicitHighRiskPatchIds));
    const optionId = typeof body.optionId === "string" && body.optionId.trim()
      ? body.optionId.trim()
      : undefined;

    if (patchIds.length === 0 && rejectPatchIds.length === 0 && !optionId) {
      return jsonError("Select patch ids or an option id to apply.", 400);
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return jsonError("Project not found.", 404);
    }

    if (!project.novelAgentTasks.some((task) => task.id === taskId)) {
      return jsonError("Novel agent task not found.", 404);
    }

    const taskPatches = project.artifactPatchHistory.filter((patch) => patch.taskId === taskId);

    if (taskPatches.length === 0) {
      return jsonError("No artifact patches found for this task.", 404);
    }

    const result = applyArtifactPatches(project, taskPatches, {
      allowHighRisk: false,
      explicitHighRiskPatchIds: [...explicitHighRiskPatchIds],
      optionId,
      patchIds: patchIds.length > 0 ? patchIds : undefined,
      rejectPatchIds,
    });

    project.artifactPatchHistory = mergeUpdatedPatches(
      project.artifactPatchHistory,
      result.updatedPatches,
    );
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    const patches = project.artifactPatchHistory
      .filter((patch) => patch.taskId === taskId)
      .map(patchWithUi);

    return NextResponse.json({
      applied: result.applied.length,
      patches,
      proposed: result.proposed.length,
      rejected: result.rejected.length,
      taskId,
    } satisfies NovelAgentApplyPatchResponse);
  } catch {
    return jsonError("Artifact patches could not be applied.", 500);
  }
}
