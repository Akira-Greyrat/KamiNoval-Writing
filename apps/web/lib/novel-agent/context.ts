import type { NovelAgentTaskInput } from "@kaminoval/skills";
import type { NovelAgentTaskType, ProjectData } from "@kaminoval/domain";

import type { NovelAgentRequestBody } from "./types";

const TASK_TYPES: readonly NovelAgentTaskType[] = [
  "continue-scene",
  "generate-chapter",
  "shape-story",
  "plot-branches",
  "review-draft",
  "revise-draft",
  "summarize-draft",
  "polish-selection",
];
export const OUTLINE_QUALITY_GATE_MARKER = "[outline-quality-gate]";

function isNovelAgentTaskType(value: unknown): value is NovelAgentTaskType {
  return TASK_TYPES.includes(value as NovelAgentTaskType);
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Outline confirmation uses its own fixed six-dimension contract. It must
 * never be rewritten as the chapter-prose quality gate, whose dimensions and
 * evidence requirements are deliberately different.
 */
export function isOutlineQualityReviewRequest(
  taskType: unknown,
  prompt: unknown,
) {
  return (
    taskType === "review-draft" &&
    cleanText(prompt).startsWith(OUTLINE_QUALITY_GATE_MARKER)
  );
}

/**
 * Only an explicit manuscript payload may enter the chapter-prose quality
 * gate. Other `review-draft` jobs (such as world-update extraction) share the
 * task type but have a different response contract.
 */
export function isChapterQualityReviewRequest(
  taskType: unknown,
  prompt: unknown,
  currentDraft: unknown,
) {
  return (
    taskType === "review-draft" &&
    !isOutlineQualityReviewRequest(taskType, prompt) &&
    Boolean(cleanText(currentDraft))
  );
}

function normalizeOptionCount(value: unknown, fallback: number) {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(6, Math.max(1, Math.round(parsed)));
}

export function resolveNovelAgentSceneContext(
  project: ProjectData,
  sceneId?: string,
) {
  const scene = sceneId
    ? (project.scenes.find((candidate) => candidate.id === sceneId) ?? null)
    : null;
  const chapter = scene?.chapterId
    ? (project.chapters.find((candidate) => candidate.id === scene.chapterId) ??
      null)
    : null;

  return {
    chapter,
    currentDraft:
      scene?.richContent || scene?.dialogueScript || scene?.context || "",
    scene,
  };
}

export function buildNovelAgentTaskInput(
  project: ProjectData,
  requestBody: NovelAgentRequestBody,
): NovelAgentTaskInput {
  const taskType = isNovelAgentTaskType(requestBody.taskType)
    ? requestBody.taskType
    : "continue-scene";
  const sceneId = cleanText(requestBody.sceneId) || undefined;
  const sceneContext = resolveNovelAgentSceneContext(project, sceneId);
  const chapterId =
    cleanText(requestBody.chapterId) || sceneContext.chapter?.id || undefined;
  const plotTreeActId = cleanText(requestBody.plotTreeActId) || undefined;
  const userPrompt = cleanText(requestBody.prompt);
  const excludeExistingProse = requestBody.excludeExistingProse === true;
  const suppliedDraft = cleanText(requestBody.currentDraft);
  const currentDraft = excludeExistingProse
    ? suppliedDraft
    : suppliedDraft || sceneContext.currentDraft;
  const selection =
    requestBody.selection && typeof requestBody.selection === "object"
      ? {
          text: cleanText(requestBody.selection.text),
          from:
            typeof requestBody.selection.from === "number"
              ? requestBody.selection.from
              : undefined,
          to:
            typeof requestBody.selection.to === "number"
              ? requestBody.selection.to
              : undefined,
        }
      : undefined;

  return {
    taskType,
    userPrompt,
    projectId: project.id,
    projectName: project.name,
    sceneId,
    chapterId,
    plotTreeActId,
    currentDraft,
    excludeExistingProse,
    selection: selection?.text ? selection : undefined,
    optionCount: normalizeOptionCount(
      requestBody.optionCount,
      project.novelAgentSettings.defaultOptionCount,
    ),
  };
}
