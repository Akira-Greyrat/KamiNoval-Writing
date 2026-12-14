import type { NarrativeThread, ProjectData } from "@kaminoval/domain";

export type ContinuityHealthSeverity = "info" | "warning" | "blocking";

export type ContinuityHealthCheck = {
  code:
    | "missing-fact-submission"
    | "index-lag"
    | "unsynced-chapter"
    | "ending-line-unbound"
    | "missing-required-thread"
    | "core-line-stalled"
    | "cross-act-line-stalled"
    | "parallel-line-progress";
  severity: ContinuityHealthSeverity;
  message: string;
  recommendation: string;
};

export type PlotTreeContinuityHealth = {
  checks: ContinuityHealthCheck[];
  score: number;
};

type HealthProject = Pick<
  ProjectData,
  "chapters" | "currentStateEntries" | "narrativeThreads" | "plotTree" | "storySystem"
>;

function isClosed(thread: NarrativeThread | undefined) {
  return thread?.status === "resolved" || thread?.status === "retired";
}

function lineFamily(project: HealthProject, thread: NarrativeThread) {
  if (project.plotTree.storyContract.mustResolveThreadIds.includes(thread.id))
    return "主线";
  if (thread.kind === "relationship") return "情感线";
  if (thread.kind === "rule" || thread.kind === "resource") return "世界观线";
  if (thread.kind === "clue") return "线索线";
  if (thread.kind === "promise") return "伏笔线";
  return "支线";
}

function scoreFor(checks: readonly ContinuityHealthCheck[]) {
  return Math.max(
    0,
    100 -
      checks.reduce(
        (total, check) =>
          total +
          (check.severity === "blocking"
            ? 32
            : check.severity === "warning"
              ? 12
              : 0),
        0,
      ),
  );
}

/**
 * A deterministic companion to AI quality review. It deliberately allows an
 * act to advance several threads; it only flags lines that stay idle too long.
 */
export function getPlotTreeContinuityHealth(
  project: HealthProject,
): PlotTreeContinuityHealth {
  const checks: ContinuityHealthCheck[] = [];
  const threadById = new Map(project.narrativeThreads.map((thread) => [thread.id, thread]));
  const changesByThread = new Map<string, number[]>();
  project.plotTree.acts.forEach((act, actIndex) => {
    for (const change of act.longLineChanges ?? []) {
      for (const threadId of change.threadIds ?? []) {
        const indexes = changesByThread.get(threadId) ?? [];
        indexes.push(actIndex);
        changesByThread.set(threadId, indexes);
      }
    }
  });
  const currentActIndex = Math.max(0, project.plotTree.acts.length - 1);

  const missingRequired = project.plotTree.storyContract.mustResolveThreadIds.filter(
    (threadId) => !threadById.has(threadId),
  );
  if (missingRequired.length) {
    checks.push({
      code: "missing-required-thread",
      severity: "blocking",
      message: `终局必回收线引用了 ${missingRequired.length} 条不存在的叙事线。`,
      recommendation: "在故事目标中移除失效引用，或先恢复对应叙事线。",
    });
  }

  const unboundRequired = project.plotTree.storyContract.mustResolveThreadIds.filter(
    (threadId) => threadById.has(threadId) && !changesByThread.has(threadId),
  );
  if (unboundRequired.length) {
    checks.push({
      code: "ending-line-unbound",
      severity: "warning",
      message: `${unboundRequired.length} 条终局必回收线尚未绑定到任何幕的长线变化。`,
      recommendation: "在至少一幕的“长线变化”中关联这些线，明确其推进、转折或回收位置。",
    });
  }

  const chaptersWithContent = project.chapters.filter((chapter) => chapter.content?.trim());
  const factByChapter = new Map(
    project.storySystem.commits.map((commit) => [commit.chapterId, commit]),
  );
  const missingFacts = chaptersWithContent.filter((chapter) => !factByChapter.has(chapter.id));
  if (missingFacts.length) {
    checks.push({
      code: "missing-fact-submission",
      severity: "warning",
      message: `${missingFacts.length} 章已保存正文但未生成事实提交。`,
      recommendation: "重新生成该章的事实提交，确认后让系统更新连续性读模型。",
    });
  }
  const unsyncedChapters = chaptersWithContent.filter((chapter) => {
    const commit = factByChapter.get(chapter.id);
    return commit && commit.status !== "accepted";
  });
  if (unsyncedChapters.length) {
    checks.push({
      code: "unsynced-chapter",
      severity: "warning",
      message: `${unsyncedChapters.length} 章正文的事实仍未接收同步。`,
      recommendation: "在连续性工作台或本幕连续性卡片中审阅并接受可用事实。",
    });
  }
  const accepted = project.storySystem.commits.filter((commit) => commit.status === "accepted");
  const lagging = accepted.filter(
    (commit) =>
      !project.currentStateEntries.some((entry) => entry.id === `story_fact_state_${commit.chapterId}`) ||
      !project.storySystem.memory.some((entry) => entry.commitId === commit.id) ||
      !project.storySystem.searchIndex.some((entry) => entry.commitId === commit.id),
  );
  if (lagging.length) {
    checks.push({
      code: "index-lag",
      severity: "warning",
      message: `${lagging.length} 条已接收事实未完整投影到当前状态、长期记忆或检索索引。`,
      recommendation: "执行“重试同步”，以已接收事实重建缺失的连续性投影。",
    });
  }

  const activeThreads = project.narrativeThreads.filter((thread) => !isClosed(thread));
  const coreStalled: string[] = [];
  const shortStalled: string[] = [];
  for (const thread of activeThreads) {
    const changes = changesByThread.get(thread.id) ?? [];
    const lastChange = changes.at(-1);
    const idleActs = lastChange === undefined ? currentActIndex + 1 : currentActIndex - lastChange;
    const family = lineFamily(project, thread);
    if (["主线", "情感线", "世界观线"].includes(family) && idleActs >= 3) {
      coreStalled.push(thread.title || thread.id);
    } else if (["支线", "伏笔线", "线索线"].includes(family) && idleActs >= 5) {
      shortStalled.push(thread.title || thread.id);
    }
  }
  if (coreStalled.length) {
    checks.push({
      code: "core-line-stalled",
      severity: "warning",
      message: `贯穿线连续 ${Math.min(currentActIndex + 1, 3)} 幕未见推进：${coreStalled.slice(0, 3).join("、")}。`,
      recommendation: "下一幕可并行推进主线、情感线和世界观线中的一条或多条，不要求只推进一条。",
    });
  }
  if (shortStalled.length) {
    checks.push({
      code: "cross-act-line-stalled",
      severity: "warning",
      message: `短跨幕线长期未更新：${shortStalled.slice(0, 3).join("、")}。`,
      recommendation: "决定让它在后续幕推进/回收，或将其标记为退场，避免悬置失控。",
    });
  }
  const newestChanges = project.plotTree.acts.at(-1)?.longLineChanges ?? [];
  const parallelCount = new Set(newestChanges.flatMap((change) => change.threadIds ?? [])).size;
  if (parallelCount >= 2) {
    checks.push({
      code: "parallel-line-progress",
      severity: "info",
      message: `最近一幕并行推进了 ${parallelCount} 条叙事线。`,
      recommendation: "保持各线的因果关联；无需为了均衡而强制每幕只推进一条线。",
    });
  }

  return { checks, score: scoreFor(checks) };
}
