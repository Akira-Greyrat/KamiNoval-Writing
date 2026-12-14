import { createId } from "@kaminoval/common";
import type {
  CurrentStateKind,
  NarrativeThreadKind,
  NarrativeThreadStatus,
  ProjectData,
} from "@kaminoval/domain";

export interface GeneratedChapterControl {
  chapterId: string;
  responsibility: string;
  openingState: string;
  closingState: string;
  protagonistGoal: string;
  protagonistMotive: string;
  protagonistPlan: string;
  obstacle: string;
  sceneUnits: string[];
  informationPlan: string;
  payoff: string;
  unresolved: string[];
  relatedThreadTitles: string[];
}

export interface GeneratedCurrentState {
  kind: CurrentStateKind;
  subject: string;
  state: string;
  facts: string[];
  openQuestions: string[];
  sourceChapterId?: string;
}

export interface GeneratedNarrativeThread {
  title: string;
  kind: NarrativeThreadKind;
  statement: string;
  status: NarrativeThreadStatus;
  evidence: string[];
  introducedIn?: string;
  expectedWindow?: string;
}

export interface GeneratedContinuity {
  chapterControls: GeneratedChapterControl[];
  currentStates: GeneratedCurrentState[];
  narrativeThreads: GeneratedNarrativeThread[];
}

const MAX_BACKFILL_CHAPTERS = 48;
const MAX_BACKFILL_PROSE_CHARACTERS = 8_000;

/** Builds a fact-only extraction request for already-saved manuscript chapters. */
export function buildContinuityBackfillPrompt(
  project: ProjectData,
  chapterIds?: readonly string[],
) {
  const chapters = project.chapters
    .filter(
      (chapter) =>
        chapter.content?.trim() &&
        (!chapterIds || chapterIds.includes(chapter.id)),
    )
    .slice(0, MAX_BACKFILL_CHAPTERS)
    .map((chapter) => {
      const prose = chapter.content?.trim() ?? "";
      return {
        chapterId: chapter.id,
        title: chapter.title,
        summary: chapter.summary,
        prose: prose.slice(0, MAX_BACKFILL_PROSE_CHARACTERS),
      };
    });
  const existingThreads = project.narrativeThreads.map((thread) => ({
    id: thread.id,
    title: thread.title,
    statement: thread.statement,
    status: thread.status,
  }));

  return {
    systemPrompt:
      "你是小说连续性记录员。只根据已保存正文中实际发生的事实生成严格 JSON，不得预测后续剧情，不得把大纲计划当作事实。",
    userPrompt: JSON.stringify(
      {
        task: "为 chapters 中每一章生成一张完整控制卡，不得遗漏章节或只返回状态、叙事线。逐项填写责任、开场/结尾、目标、动机、计划、阻力、场景单元、信息投放与回报；正文没有体现的项目明确写明未体现，不得编造。未收束问题和关联叙事线允许为空。",
        existingThreads,
        chapters,
        output: {
          options: [],
          continuity: {
            chapterControls: [
              {
                chapterId: "章节 ID",
                responsibility: "本章唯一责任",
                openingState: "开场状态",
                closingState: "结尾状态",
                protagonistGoal: "主角目标",
                protagonistMotive: "主角动机",
                protagonistPlan: "主角计划",
                obstacle: "阻力或代价",
                sceneUnits: ["场景单元"],
                informationPlan: "信息投放",
                payoff: "兑现点或回报",
                unresolved: ["未收束问题"],
                relatedThreadTitles: ["关联叙事线标题"],
              },
            ],
            currentStates: [
              {
                kind: "character",
                subject: "对象",
                state: "当前状态",
                facts: ["事实"],
                openQuestions: ["待确认问题"],
                sourceChapterId: "章节 ID",
              },
            ],
            narrativeThreads: [
              {
                title: "叙事线标题",
                kind: "clue",
                statement: "已发生的线索或压力",
                status: "active",
                evidence: ["正文证据"],
                introducedIn: "章节 ID",
                expectedWindow: "可选的后续回应窗口",
              },
            ],
          },
        },
      },
      null,
      2,
    ),
  };
}

/** A planning skeleton or a partial model response is not a completed card. */
export function isCompleteChapterControl(
  card?: Partial<GeneratedChapterControl> | null,
) {
  if (!card) return false;
  return (
    [
      card.responsibility,
      card.openingState,
      card.closingState,
      card.protagonistGoal,
      card.protagonistMotive,
      card.protagonistPlan,
      card.obstacle,
      card.informationPlan,
      card.payoff,
    ].every((value) => Boolean(value?.trim())) &&
    Boolean(card.sceneUnits?.some((value) => value.trim()))
  );
}

export function currentStateSourceLabel(
  project: Pick<ProjectData, "chapters">,
  sourceChapterId?: string,
) {
  if (!sourceChapterId) return "未关联章节";
  const chapterIndex = project.chapters.findIndex(
    (chapter) => chapter.id === sourceChapterId,
  );
  if (chapterIndex < 0) return "来源章节已删除";
  const chapter = project.chapters[chapterIndex];
  return `第 ${chapterIndex + 1} 章 · ${chapter.title}`;
}

export function currentStateEntriesForChapter(
  project: Pick<ProjectData, "currentStateEntries">,
  chapterId?: string,
) {
  if (!chapterId) return [];
  return project.currentStateEntries.filter(
    (entry) => entry.sourceChapterId === chapterId,
  );
}

function unique(values: readonly string[]) {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  );
}

function titleKey(value: string) {
  return value.trim().toLocaleLowerCase();
}

function statusRank(status: NarrativeThreadStatus) {
  return {
    seeded: 0,
    active: 1,
    "partially-resolved": 2,
    resolved: 3,
    retired: 4,
  }[status];
}

function findOrCreateThread(
  project: ProjectData,
  update: GeneratedNarrativeThread,
  updatedAt: string,
) {
  const existing = project.narrativeThreads.find(
    (thread) => titleKey(thread.title) === titleKey(update.title),
  );
  if (existing) {
    existing.kind = update.kind;
    existing.statement = update.statement || existing.statement;
    existing.evidence = unique([...existing.evidence, ...update.evidence]);
    existing.introducedIn ??= update.introducedIn;
    existing.expectedWindow = update.expectedWindow || existing.expectedWindow;
    if (statusRank(update.status) >= statusRank(existing.status)) {
      existing.status = update.status;
    }
    existing.updatedAt = updatedAt;
    return existing;
  }

  const thread = {
    id: createId("narrative_thread"),
    title: update.title,
    kind: update.kind,
    statement: update.statement,
    status: update.status,
    evidence: unique(update.evidence),
    introducedIn: update.introducedIn,
    expectedWindow: update.expectedWindow,
    updatedAt,
  };
  project.narrativeThreads.push(thread);
  return thread;
}

/**
 * Applies only prose-derived, structured updates. Author-confirmed cards stay
 * authoritative; generated state is merged by source chapter and subject.
 */
export function applyGeneratedContinuity(
  project: ProjectData,
  continuity: GeneratedContinuity,
  updatedAt: string,
) {
  const threadByTitle = new Map<string, string>();
  for (const update of continuity.narrativeThreads) {
    if (!update.title.trim() || !update.statement.trim()) continue;
    const thread = findOrCreateThread(project, update, updatedAt);
    threadByTitle.set(titleKey(thread.title), thread.id);
  }

  for (const control of continuity.chapterControls) {
    if (!isCompleteChapterControl(control)) continue;
    if (!project.chapters.some((chapter) => chapter.id === control.chapterId)) {
      continue;
    }
    const existing = project.chapterControlCards.find(
      (card) => card.chapterId === control.chapterId,
    );
    if (existing?.authorConfirmed) continue;
    const relatedThreadIds = unique(control.relatedThreadTitles)
      .map((title) => threadByTitle.get(titleKey(title)))
      .filter((id): id is string => Boolean(id));
    const card = {
      id: existing?.id ?? createId("chapter_control"),
      chapterId: control.chapterId,
      responsibility: control.responsibility,
      openingState: control.openingState,
      closingState: control.closingState,
      protagonistGoal: control.protagonistGoal,
      protagonistMotive: control.protagonistMotive,
      protagonistPlan: control.protagonistPlan,
      obstacle: control.obstacle,
      sceneUnits: unique(control.sceneUnits),
      informationPlan: control.informationPlan,
      payoff: control.payoff,
      unresolved: unique(control.unresolved),
      relatedThreadIds,
      authorConfirmed: false,
      updatedAt,
    };
    if (existing) Object.assign(existing, card);
    else project.chapterControlCards.push(card);
  }

  for (const update of continuity.currentStates) {
    if (!update.subject.trim() || !update.state.trim()) continue;
    const existing = project.currentStateEntries.find(
      (entry) =>
        entry.kind === update.kind &&
        entry.subject === update.subject &&
        entry.sourceChapterId === update.sourceChapterId,
    );
    const state = {
      id: existing?.id ?? createId("current_state"),
      kind: update.kind,
      subject: update.subject,
      state: update.state,
      facts: unique([...(existing?.facts ?? []), ...update.facts]),
      openQuestions: unique(update.openQuestions),
      sourceChapterId: update.sourceChapterId,
      updatedAt,
    };
    if (existing) Object.assign(existing, state);
    else project.currentStateEntries.push(state);
  }
}
