"use client";

import { useMemo, useState } from "react";

import type { NovelAgentTaskType } from "@kaminoval/domain";
import type { NovelAgentSelectionContext } from "@kaminoval/skills";

import type {
  NovelAgentApplyPatchRequest,
  NovelAgentApplyPatchResponse,
  NovelAgentCenterResult,
  NovelAgentRequestBody,
  NovelAgentResponseBody,
  NovelAgentUiArtifactPatch,
  NovelAgentUiOption,
} from "../../../../lib/novel-agent/types";

export interface NovelAgentTaskMeta {
  contextManifest: string[];
  prompt: string;
  selection?: NovelAgentSelectionContext;
  taskType: NovelAgentTaskType;
}

export interface SubmitNovelAgentTaskInput
  extends Omit<NovelAgentRequestBody, "prompt" | "taskType"> {
  contextManifest?: string[];
  prompt: string;
  taskType: NovelAgentTaskType;
}

export interface ApplyNovelAgentPatchesInput
  extends NovelAgentApplyPatchRequest {
  taskId?: string;
}

interface UseNovelAgentOptions {
  endpoint?: string;
  projectId: string;
}

export interface NovelAgentWorkspaceState {
  error: string | null;
  isApplyingPatches: boolean;
  isPending: boolean;
  patchResult: NovelAgentApplyPatchResponse | null;
  response: NovelAgentResponseBody | null;
  taskMeta: NovelAgentTaskMeta | null;
}

export function dismissNovelAgentWorkspaceState(
  state: NovelAgentWorkspaceState,
): NovelAgentWorkspaceState {
  if (state.isPending || state.isApplyingPatches) {
    return state;
  }

  return {
    ...state,
    error: null,
    patchResult: null,
    response: null,
    taskMeta: null,
  };
}

interface AdoptNovelAgentOptionFlowInput<TPatchResult> {
  applyPatches: () => Promise<TPatchResult>;
  dismissWorkspace: () => void;
  draftAlreadyInserted?: boolean;
  draftText: string;
  insertDraft: (text: string) => boolean;
  markDraftInserted?: () => void;
  patchIds: readonly string[];
}

export async function adoptNovelAgentOptionFlow<TPatchResult>({
  applyPatches,
  dismissWorkspace,
  draftAlreadyInserted = false,
  draftText,
  insertDraft,
  markDraftInserted,
  patchIds,
}: AdoptNovelAgentOptionFlowInput<TPatchResult>) {
  if (draftText && !draftAlreadyInserted) {
    if (!insertDraft(draftText)) {
      return { status: "insert-failed" as const };
    }

    markDraftInserted?.();
  }

  if (patchIds.length === 0) {
    dismissWorkspace();
    return { patchResult: null, status: "completed" as const };
  }

  try {
    const patchResult = await applyPatches();
    dismissWorkspace();
    return { patchResult, status: "completed" as const };
  } catch (error) {
    return { error, status: "patch-failed" as const };
  }
}

export function proposedNovelAgentOptionPatchIds(
  option: Pick<NovelAgentUiOption, "artifactPatchIds">,
  patches: readonly Pick<NovelAgentUiArtifactPatch, "id" | "status">[],
) {
  const proposedPatchIds = new Set(
    patches.filter((patch) => patch.status === "proposed").map((patch) => patch.id),
  );

  return option.artifactPatchIds.filter((patchId) => proposedPatchIds.has(patchId));
}

interface NovelAgentWorkspaceVisibility {
  error: string | null;
  isApplyingPatches: boolean;
  isPending: boolean;
  patchResult: NovelAgentApplyPatchResponse | object | null;
  result: NovelAgentCenterResult | object | null;
}

export function hasVisibleNovelAgentWorkspace({
  error,
  isApplyingPatches,
  isPending,
  patchResult,
  result,
}: NovelAgentWorkspaceVisibility) {
  return Boolean(result || error || isPending || isApplyingPatches || patchResult);
}

async function readJsonResponse<T>(response: Response, fallbackError: string): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const raw = await response.text().catch(() => "");
  const looksLikeHtml = /^\s*<!doctype\s+html|^\s*<html[\s>]/iu.test(raw);
  let payload: (T & { error?: string }) | null = null;

  if (contentType.toLowerCase().includes("application/json")) {
    try {
      payload = JSON.parse(raw) as T & { error?: string };
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new Error(
      payload?.error ||
        ((contentType.toLowerCase().includes("text/html") || looksLikeHtml)
          ? "小说智能体接口未就绪，请重启桌面端后重试。"
          : fallbackError),
    );
  }

  if (!payload) {
    throw new Error(
      contentType.toLowerCase().includes("text/html") || looksLikeHtml
        ? "小说智能体接口未就绪，请重启桌面端后重试。"
        : fallbackError,
    );
  }

  return payload;
}

export function useNovelAgent({ endpoint, projectId }: UseNovelAgentOptions) {
  const resolvedEndpoint = useMemo(
    () => endpoint || `/api/projects/${encodeURIComponent(projectId)}/novel-agent`,
    [endpoint, projectId],
  );
  const [error, setError] = useState<string | null>(null);
  const [isApplyingPatches, setIsApplyingPatches] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [patchResult, setPatchResult] = useState<NovelAgentApplyPatchResponse | null>(null);
  const [response, setResponse] = useState<NovelAgentResponseBody | null>(null);
  const [taskMeta, setTaskMeta] = useState<NovelAgentTaskMeta | null>(null);

  async function submitNovelAgentTask(input: SubmitNovelAgentTaskInput) {
    const nextTaskMeta: NovelAgentTaskMeta = {
      contextManifest: input.contextManifest ?? [],
      prompt: input.prompt,
      selection: input.selection,
      taskType: input.taskType,
    };

    setError(null);
    setIsPending(true);
    setPatchResult(null);
    setResponse(null);
    setTaskMeta(nextTaskMeta);

    try {
      const payload = await readJsonResponse<NovelAgentResponseBody>(
        await fetch(resolvedEndpoint, {
          body: JSON.stringify(input),
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          cache: "no-store",
          method: "POST",
        }),
        "Novel agent is unavailable.",
      );

      setResponse(payload);
      return payload;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Novel agent is unavailable.";
      setError(message);
      throw error;
    } finally {
      setIsPending(false);
    }
  }

  async function applyNovelAgentPatches(input: ApplyNovelAgentPatchesInput = {}) {
    const taskId = input.taskId || response?.taskId;

    if (!taskId) {
      const message = "No novel agent task is selected.";
      setError(message);
      throw new Error(message);
    }

    const { taskId: _taskId, ...body } = input;

    setError(null);
    setIsApplyingPatches(true);

    try {
      const payload = await readJsonResponse<NovelAgentApplyPatchResponse>(
        await fetch(
          `${resolvedEndpoint}/${encodeURIComponent(taskId)}/artifact-patches`,
          {
            body: JSON.stringify(body),
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            cache: "no-store",
            method: "POST",
          },
        ),
        "Artifact updates could not be applied.",
      );

      setPatchResult(payload);
      setResponse((current) => {
        if (!current || current.taskId !== payload.taskId) {
          return current;
        }

        const nextResult: NovelAgentCenterResult = {
          ...current.result,
          artifactPatches: payload.patches,
        };

        return {
          ...current,
          artifactPatches: payload.patches,
          result: nextResult,
        };
      });

      return payload;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Artifact updates could not be applied.";
      setError(message);
      throw error;
    } finally {
      setIsApplyingPatches(false);
    }
  }

  function applyNovelAgentOption(option: NovelAgentUiOption) {
    return option.draftText ?? "";
  }

  function dismissWorkspace() {
    const dismissedState = dismissNovelAgentWorkspaceState({
      error,
      isApplyingPatches,
      isPending,
      patchResult,
      response,
      taskMeta,
    });

    if (dismissedState.isPending || dismissedState.isApplyingPatches) {
      return;
    }

    setError(dismissedState.error);
    setPatchResult(dismissedState.patchResult);
    setResponse(dismissedState.response);
    setTaskMeta(dismissedState.taskMeta);
  }

  const result = response?.result ?? null;
  const hasVisibleWorkspace = hasVisibleNovelAgentWorkspace({
    error,
    isApplyingPatches,
    isPending,
    patchResult,
    result,
  });

  return {
    applyNovelAgentOption,
    applyNovelAgentPatches,
    dismissWorkspace,
    error,
    hasVisibleWorkspace,
    isApplyingPatches,
    isPending,
    patchResult,
    response,
    result,
    submitNovelAgentTask,
    taskId: response?.taskId ?? null,
    taskMeta,
  };
}
