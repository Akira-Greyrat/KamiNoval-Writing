import type { NovelAgentTaskType, ProjectData, ProjectStatus } from "@kaminoval/domain";

export type WritingWorkflowStageState = "complete" | "current" | "ready" | "waiting";

export interface WritingWorkflowStage {
  actionLabel: string;
  detail: string;
  href: string;
  id: "assets" | "plot-tree" | "outline" | "draft" | "review";
  label: string;
  state: WritingWorkflowStageState;
}

const STATUS_ORDER: readonly ProjectStatus[] = [
  "idea",
  "outlining",
  "drafting",
  "revising",
  "completed",
];

export function advanceProjectStatus(
  current: ProjectStatus,
  target: Exclude<ProjectStatus, "completed">,
): ProjectStatus {
  if (current === "completed") return current;
  return STATUS_ORDER.indexOf(current) >= STATUS_ORDER.indexOf(target) ? current : target;
}

export function projectStatusAfterNovelAgentTask(input: {
  current: ProjectStatus;
  hasSceneTarget: boolean;
  taskType: NovelAgentTaskType;
}): ProjectStatus {
  if (input.taskType === "shape-story" || input.taskType === "plot-branches") {
    return advanceProjectStatus(input.current, "outlining");
  }
  if (input.taskType === "generate-chapter" || input.taskType === "continue-scene") {
    return advanceProjectStatus(input.current, "drafting");
  }
  if (
    input.hasSceneTarget &&
    (input.taskType === "review-draft" || input.taskType === "revise-draft")
  ) {
    return advanceProjectStatus(input.current, "revising");
  }
  return input.current;
}

type WorkflowProject = Pick<
  ProjectData,
  "id" | "characters" | "locations" | "writingStyles" | "worldbuilding" | "plotTree" | "chapters" | "scenes" | "novelAgentTasks"
>;

function assetCount(project: WorkflowProject) {
  return [
    project.characters.length,
    project.locations.length,
    project.writingStyles.length,
    project.worldbuilding.overview.trim() ? 1 : 0,
    project.worldbuilding.rules.trim() ? 1 : 0,
  ].reduce((total, count) => total + count, 0);
}

function sceneHref(projectId: string, chapterId: string | undefined) {
  return chapterId
    ? `/projects/${projectId}/scenes?chapter=${chapterId}&mode=edit`
    : `/projects/${projectId}/scenes?mode=chapter`;
}

function reviewHref(projectId: string, chapterId: string | undefined) {
  const href = sceneHref(projectId, chapterId);
  return `${href}${href.includes("?") ? "&" : "?"}review=1`;
}

/** Builds guidance from persisted artifacts only; no stage is a prerequisite for another. */
export function getWritingWorkflow(project: WorkflowProject): WritingWorkflowStage[] {
  const assets = assetCount(project);
  const acts = project.plotTree.acts;
  const confirmedActs = acts.filter((act) => act.outlineConfirmed);
  const firstUnconfirmed = acts.find((act) => !act.outlineConfirmed);
  const firstConfirmed = confirmedActs[0];
  const firstChapter = project.chapters[0];
  const reviewCount = project.novelAgentTasks.filter(
    (task) => task.type === "review-draft" || task.type === "revise-draft",
  ).length;
  const hasActs = acts.length > 0;
  const hasChapters = project.chapters.length > 0;
  const hasScenes = project.scenes.length > 0;
  const draftHref = sceneHref(project.id, firstChapter?.id);
  const reviewHrefValue = reviewHref(project.id, firstChapter?.id);

  return [
    {
      actionLabel: assets ? "继续补充" : "收集资料",
      detail: assets
        ? `已收集 ${assets} 项角色、地点、文风或世界资料；可随时继续补充。`
        : "可从角色、文风、世界观或地点开始；不填写也可以直接起步。",
      href: `/projects/${project.id}?mode=edit`,
      id: "assets",
      label: "创作资料池",
      state: assets ? "complete" : hasActs ? "ready" : "current",
    },
    {
      actionLabel: hasActs ? "查看剧情树" : "开始剧情树",
      detail: hasActs ? `已建立 ${acts.length} 幕，可继续扩展或调整方向。` : "选择小说类别，系统会自动加载相应观察点，再生成或手写第一幕起步方向。",
      href: `/projects/${project.id}/plot-tree`,
      id: "plot-tree",
      label: "剧情树起步",
      state: hasActs ? "complete" : "current",
    },
    {
      actionLabel: firstUnconfirmed ? "确认幕大纲" : "查看已确认大纲",
      detail: hasActs
        ? `已确认 ${confirmedActs.length}/${acts.length} 幕；确认后才能建立对应章节。`
        : "先建立第一幕后，可按幕填写结构段并确认。",
      href: firstUnconfirmed
        ? `/projects/${project.id}/plot-tree?actId=${firstUnconfirmed.id}`
        : `/projects/${project.id}/plot-tree${firstConfirmed ? `?actId=${firstConfirmed.id}` : ""}`,
      id: "outline",
      label: "幕大纲确认",
      state: !hasActs ? "waiting" : firstUnconfirmed ? "current" : "complete",
    },
    {
      actionLabel: hasChapters ? "进入正文" : "建立章节工作区",
      detail: hasChapters
        ? `已建立 ${project.chapters.length} 章、${project.scenes.length} 个场景；可生成或编辑正文。`
        : firstConfirmed
          ? "从已确认幕建立章节工作区，再按需要创建场景与正文。"
          : "等待至少一幕大纲确认。",
      href: hasChapters
        ? draftHref
        : firstConfirmed
          ? `/projects/${project.id}/plot-tree?actId=${firstConfirmed.id}`
          : `/projects/${project.id}/plot-tree`,
      id: "draft",
      label: "章节与正文",
      state: hasChapters ? (hasScenes ? "complete" : "current") : firstConfirmed ? "current" : "waiting",
    },
    {
      actionLabel: reviewCount ? "继续修订" : "审校正文",
      detail: reviewCount
        ? `已执行 ${reviewCount} 次审校或修订；结果可作为补丁确认，不会自动覆盖设定。`
        : hasScenes
          ? "进入正文后使用写作助手的“审校正文”或“修订正文”。"
          : "正文场景创建后即可进行证据化审校。",
      href: reviewHrefValue,
      id: "review",
      label: "审校与修订",
      state: reviewCount ? "complete" : hasScenes ? "current" : "waiting",
    },
  ];
}
