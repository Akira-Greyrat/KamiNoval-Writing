import { createId } from "@kaminoval/common";
import type {
  NarrativeThread,
  ProjectData,
  StoryFactCommit,
  StoryFactReviewCheck,
  StoryFactReaderKnowledgeUpdate,
  StoryFactThreadUpdate,
} from "@kaminoval/domain";

const RESOLUTION_SIGNALS = [
  "回收",
  "解决",
  "终结",
  "和解",
  "兑现",
  "揭晓",
  "落幕",
];
const MAX_DERIVED_ENTRIES = 240;

function chapterNumber(project: ProjectData, chapterId: string) {
  const index = project.chapters.findIndex(
    (chapter) => chapter.id === chapterId,
  );
  return index >= 0 ? index + 1 : undefined;
}

function indicatesResolution(value: string) {
  return RESOLUTION_SIGNALS.some((signal) => value.includes(signal));
}

function unique<T>(items: readonly T[]) {
  return Array.from(new Set(items));
}

function commitKeywords(value: string) {
  return unique(
    value
      .split(/[\s，。；、：：“”"'（）()【】\[\]！？!?]+/)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2)
      .slice(0, 48),
  );
}

function reviewCommit(input: {
  actId?: string;
  actThreadIds: string[];
  project: ProjectData;
  threadUpdates: StoryFactThreadUpdate[];
}): StoryFactCommit["review"] {
  const checks: StoryFactReviewCheck[] = [];
  const knownThreadIds = new Set(
    input.project.narrativeThreads.map((thread) => thread.id),
  );
  const missingThreadIds = input.actThreadIds.filter(
    (id) => !knownThreadIds.has(id),
  );
  if (missingThreadIds.length) {
    checks.push({
      code: "missing-thread-reference",
      severity: "blocking",
      message: `本幕引用了不存在的叙事线：${missingThreadIds.join("、")}。请先修正大纲关联。`,
    });
  }
  if (input.actThreadIds.length > 0 && input.threadUpdates.length === 0) {
    checks.push({
      code: "unrecorded-long-line-change",
      severity: "warning",
      message:
        "本幕声明推进了长线，但没有可提交的叙事线更新；请核对正文是否真正落实。",
    });
  }
  if (input.actId) {
    const act = input.project.plotTree.acts.find(
      (candidate) => candidate.id === input.actId,
    );
    if (act?.storyPhase === "finale") {
      const unresolved =
        input.project.plotTree.storyContract.mustResolveThreadIds.filter(
          (id) => {
            const thread = input.project.narrativeThreads.find(
              (candidate) => candidate.id === id,
            );
            const planned = input.threadUpdates.find(
              (update) => update.threadId === id,
            );
            return (
              thread?.status !== "resolved" &&
              planned?.proposedStatus !== "resolved"
            );
          },
        );
      if (unresolved.length) {
        checks.push({
          code: "finale-required-lines-open",
          severity: "blocking",
          message: "终幕仍有必回收叙事线未被本次事实提交覆盖。",
        });
      }
    }
  }
  if (checks.length === 0) {
    checks.push({
      code: "continuity-ready",
      severity: "info",
      message: "已关联本幕长线；接受后会同步连续性、长期记忆和检索索引。",
    });
  }
  return {
    checks,
    status: checks.some((check) => check.severity === "blocking")
      ? "blocked"
      : checks.some((check) => check.severity === "warning")
        ? "needs-attention"
        : "ready",
  };
}

/** Creates an author-reviewable fact proposal from prose that was actually saved. */
export function createStoryFactProposal(input: {
  actId?: string;
  chapterId: string;
  chapterTitle: string;
  project: ProjectData;
  summary: string;
  extractedThreadUpdates?: Array<
    Pick<StoryFactThreadUpdate, "threadId" | "kind" | "evidence">
  >;
  readerKnowledgeUpdates?: StoryFactReaderKnowledgeUpdate[];
  updatedAt: string;
}): StoryFactCommit {
  const act = input.actId
    ? input.project.plotTree.acts.find(
        (candidate) => candidate.id === input.actId,
      )
    : undefined;
  const changes = act?.longLineChanges ?? [];
  const fallbackThreadUpdates = changes.flatMap((change) =>
    (change.threadIds ?? []).map((threadId) => {
      const resolves = indicatesResolution(`${change.title} ${change.change}`);
      return {
        threadId,
        kind: resolves ? "resolve" : "advance",
        evidence: change.change.slice(0, 1600),
        proposedStatus: resolves ? "resolved" : "active",
      } satisfies StoryFactThreadUpdate;
    }),
  );
  const actThreadIds = unique(
    changes.flatMap((change) => change.threadIds ?? []),
  );
  const threadUpdates: StoryFactThreadUpdate[] = input.extractedThreadUpdates
    ?.length
    ? input.extractedThreadUpdates.map((update) => ({
        ...update,
        proposedStatus:
          update.kind === "resolve"
            ? ("resolved" as const)
            : ("active" as const),
      }))
    : fallbackThreadUpdates;
  const uniqueUpdates = threadUpdates.filter(
    (update, index) =>
      threadUpdates.findIndex(
        (candidate) => candidate.threadId === update.threadId,
      ) === index,
  );
  return {
    id: createId("story_commit"),
    chapterId: input.chapterId,
    actId: input.actId,
    chapterTitle: input.chapterTitle.slice(0, 300),
    summary: (
      input.summary ||
      input.extractedThreadUpdates?.[0]?.evidence ||
      "正文已生成，等待确认故事事实。"
    ).slice(0, 5000),
    threadUpdates: uniqueUpdates,
    readerKnowledgeUpdates: (input.readerKnowledgeUpdates ?? []).slice(0, 24),
    review: reviewCommit({
      actId: input.actId,
      actThreadIds,
      project: input.project,
      threadUpdates: uniqueUpdates,
    }),
    status: "proposed",
    createdAt: input.updatedAt,
  };
}

function appendEvidence(
  thread: NarrativeThread,
  evidence: string,
  chapter: number | undefined,
) {
  const prefix = chapter ? `第 ${chapter} 章：` : "本章：";
  const line = `${prefix}${evidence}`.slice(0, 1800);
  if (!thread.evidence.includes(line)) thread.evidence.push(line);
}

function syncFactCurrentState(
  project: ProjectData,
  commit: StoryFactCommit,
  updatedAt: string,
) {
  const chapter = chapterNumber(project, commit.chapterId);
  const stateId = `story_fact_state_${commit.chapterId}`;
  const state = {
    id: stateId,
    kind: "chapter" as const,
    subject: `已确认事实 · ${commit.chapterTitle || `第 ${chapter ?? "?"} 章`}`,
    state: commit.summary,
    facts: commit.threadUpdates.map((update) => update.evidence),
    openQuestions: [],
    sourceChapterId: commit.chapterId,
    updatedAt,
  };
  const existingState = project.currentStateEntries.find(
    (candidate) => candidate.id === stateId,
  );
  if (existingState) Object.assign(existingState, state);
  else project.currentStateEntries.push(state);
}

/** Applies only an author-approved proposal and rebuilds its small derived read models. */
export function acceptStoryFactCommit(
  project: ProjectData,
  commitId: string,
  acceptedAt: string,
) {
  const commit = project.storySystem.commits.find(
    (candidate) => candidate.id === commitId,
  );
  if (!commit) throw new Error("故事事实提交不存在。");
  if (commit.status === "rejected")
    throw new Error("被拒绝的故事事实不能接受。");
  if (commit.review.status === "blocked")
    throw new Error("请先处理阻断性连续性问题，再接受事实提交。");
  if (commit.status === "accepted") return commit;

  const chapter = chapterNumber(project, commit.chapterId);
  for (const update of commit.threadUpdates) {
    const thread = project.narrativeThreads.find(
      (candidate) => candidate.id === update.threadId,
    );
    if (!thread) continue;
    appendEvidence(thread, update.evidence, chapter);
    if (update.proposedStatus === "resolved") {
      thread.status = "resolved";
      thread.resolutionNote = update.evidence;
    } else if (thread.status === "seeded") {
      thread.status = "active";
    }
    thread.updatedAt = acceptedAt;
  }

  commit.status = "accepted";
  commit.acceptedAt = acceptedAt;
  syncFactCurrentState(project, commit, acceptedAt);
  rebuildStorySystemReadModels(project, commit);
  return commit;
}

export function rejectStoryFactCommit(project: ProjectData, commitId: string) {
  const commit = project.storySystem.commits.find(
    (candidate) => candidate.id === commitId,
  );
  if (!commit) throw new Error("故事事实提交不存在。");
  if (commit.status === "accepted")
    throw new Error("已接受的故事事实不能直接拒绝；请用新的修订事实覆盖。");
  commit.status = "rejected";
  return commit;
}

export function rebuildStorySystemReadModels(
  project: ProjectData,
  commit: StoryFactCommit,
) {
  const linkedThreads = commit.threadUpdates
    .map(
      (update) =>
        project.narrativeThreads.find((thread) => thread.id === update.threadId)
          ?.title || update.threadId,
    )
    .filter(Boolean);
  const content = [
    commit.summary,
    ...commit.threadUpdates.map((update) => update.evidence),
    ...(commit.readerKnowledgeUpdates ?? []).map((update) => update.evidence),
  ]
    .filter(Boolean)
    .join("\n");
  const memory = {
    id: `story_memory_${commit.id}`,
    commitId: commit.id,
    chapterId: commit.chapterId,
    content: `${commit.chapterTitle}：${commit.summary}`.slice(0, 5000),
    threadIds: commit.threadUpdates.map((update) => update.threadId),
    createdAt: commit.acceptedAt ?? commit.createdAt,
  };
  const indexEntry = {
    id: `story_index_${commit.id}`,
    commitId: commit.id,
    chapterId: commit.chapterId,
    title: commit.chapterTitle,
    content: [content, ...linkedThreads]
      .filter(Boolean)
      .join("\n")
      .slice(0, 8000),
    keywords: commitKeywords(
      [commit.chapterTitle, content, ...linkedThreads].join(" "),
    ),
    updatedAt: commit.acceptedAt ?? commit.createdAt,
  };
  project.storySystem.memory = [
    memory,
    ...project.storySystem.memory.filter(
      (entry) => entry.commitId !== commit.id,
    ),
  ].slice(0, MAX_DERIVED_ENTRIES);
  project.storySystem.searchIndex = [
    indexEntry,
    ...project.storySystem.searchIndex.filter(
      (entry) => entry.commitId !== commit.id,
    ),
  ].slice(0, MAX_DERIVED_ENTRIES);
  const readerKnowledge = (commit.readerKnowledgeUpdates ?? []).map((update, index) => ({
    ...update,
    id: `story_reader_knowledge_${commit.id}_${index}`,
    commitId: commit.id,
    chapterId: commit.chapterId,
    updatedAt: commit.acceptedAt ?? commit.createdAt,
  }));
  project.storySystem.readerKnowledge = [
    ...readerKnowledge,
    ...project.storySystem.readerKnowledge.filter(
      (entry) => entry.commitId !== commit.id,
    ),
  ].slice(0, MAX_DERIVED_ENTRIES);
}

/**
 * Idempotently repairs the read models derived from author-accepted facts.
 * This is intentionally safe to run after an interrupted save: it does not
 * change the accepted fact itself or append duplicate narrative-line evidence.
 */
export function synchronizeAcceptedStoryFactProjections(
  project: ProjectData,
  updatedAt: string,
  commitIds?: readonly string[],
) {
  const requested = commitIds ? new Set(commitIds) : null;
  const commits = project.storySystem.commits.filter(
    (commit) =>
      commit.status === "accepted" &&
      (!requested || requested.has(commit.id)),
  );
  for (const commit of commits) {
    syncFactCurrentState(project, commit, updatedAt);
    rebuildStorySystemReadModels(project, commit);
  }
  return commits.length;
}
