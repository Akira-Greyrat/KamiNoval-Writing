import type {
  ChapterEndingMode,
  PlotTreeAct,
  ProjectData,
} from "@kaminoval/domain";

const ENDING_MODES: readonly ChapterEndingMode[] = [
  "information-gap",
  "consequence",
  "relationship-afterglow",
  "event-hook",
  "quiet",
  "resolution",
];

const endingModeLabels: Record<ChapterEndingMode, string> = {
  "event-hook": "事件钩子",
  "information-gap": "信息缺口",
  consequence: "行动后果",
  "relationship-afterglow": "关系余波",
  quiet: "平静留白",
  resolution: "阶段性收束",
};

function chaptersForAct(project: ProjectData, actId: string) {
  return project.chapters.filter((chapter) => chapter.plotTreeActId === actId);
}

function cardForChapter(project: ProjectData, chapterId: string) {
  return project.chapterControlCards.find((card) => card.chapterId === chapterId);
}

function nextEndingMode(
  chapterIndex: number,
  chapterCount: number,
  blocked: readonly ChapterEndingMode[],
) {
  const preferred =
    chapterIndex === chapterCount - 1
      ? ("resolution" as const)
      : ENDING_MODES[chapterIndex % ENDING_MODES.length]!;
  const candidates = [
    preferred,
    ...ENDING_MODES.filter((mode) => mode !== preferred),
  ];
  return candidates.find((mode) => !blocked.includes(mode)) ?? preferred;
}

function pressuresForChapter(chapterIndex: number, chapterCount: number) {
  if (chapterCount <= 1) return { closingPressure: 3, openingPressure: 3 };
  const progression = chapterIndex / (chapterCount - 1);
  const openingPressure = progression < 0.25 ? 2 : progression > 0.75 ? 4 : 3;
  const closingPressure =
    chapterIndex === chapterCount - 1 ? 2 : progression < 0.4 ? 3 : 4;
  return { closingPressure, openingPressure };
}

/**
 * Creates per-chapter rhythm drafts from an accepted act, without treating
 * those forecasts as story facts or replacing author-confirmed decisions.
 */
export function draftActChapterRhythmPlans(
  project: ProjectData,
  act: PlotTreeAct,
  updatedAt: string,
) {
  const chapters = chaptersForAct(project, act.id);
  let drafted = 0;

  for (const [chapterIndex, chapter] of chapters.entries()) {
    const card = cardForChapter(project, chapter.id);
    if (!card || card.planning?.status === "confirmed") continue;
    if (card.planning?.status === "draft") continue;

    const previousModes = chapters
      .slice(Math.max(0, chapterIndex - 2), chapterIndex)
      .flatMap((previousChapter) => {
        const mode = cardForChapter(project, previousChapter.id)?.planning
          ?.endingMode;
        return mode ? [mode] : [];
      });
    const endingMode = nextEndingMode(
      chapterIndex,
      chapters.length,
      previousModes,
    );
    const previousMode = previousModes.at(-1);
    card.planning = {
      version: 1,
      status: "draft",
      ...pressuresForChapter(chapterIndex, chapters.length),
      endingMode,
      bannedRepetition: previousMode
        ? [`连续使用“${endingModeLabels[previousMode]}”收束`]
        : [],
      readerKnowledgeChanges: [],
      updatedAt,
    };
    drafted += 1;
  }

  return drafted;
}

/**
 * Revises only an unconfirmed draft immediately before prose generation.
 * It uses saved preceding prose and accepted reader knowledge as constraints,
 * never as permission to overwrite an author-confirmed plan.
 */
export function calibrateChapterRhythmPlanForGeneration(
  project: ProjectData,
  act: PlotTreeAct,
  chapterId: string,
  updatedAt: string,
) {
  const chapters = chaptersForAct(project, act.id);
  const chapterIndex = chapters.findIndex((chapter) => chapter.id === chapterId);
  const card = cardForChapter(project, chapterId);
  if (chapterIndex < 0 || card?.planning?.status !== "draft") return false;

  const priorChapters = chapters.slice(
    Math.max(0, chapterIndex - 2),
    chapterIndex,
  );
  const precedingModes = priorChapters.flatMap((chapter) => {
    const mode = cardForChapter(project, chapter.id)?.planning?.endingMode;
    return mode ? [mode] : [];
  });
  const precedingWithProse = priorChapters.at(-1)?.content?.trim();
  const nextPlan = {
    ...card.planning,
    endingMode: nextEndingMode(chapterIndex, chapters.length, precedingModes),
    bannedRepetition: [...card.planning.bannedRepetition],
    updatedAt,
  };

  if (precedingWithProse) {
    const priorPressure = cardForChapter(
      project,
      priorChapters.at(-1)!.id,
    )?.planning?.closingPressure;
    if (priorPressure && priorPressure >= 4) nextPlan.openingPressure = 2;
  }

  const readerSubjects = project.storySystem.readerKnowledge
    .filter(
      (entry) =>
        !entry.threadId || card.relatedThreadIds.includes(entry.threadId),
    )
    .slice(0, 2)
    .map((entry) => entry.subject);
  for (const subject of readerSubjects) {
    const instruction = `重复解释已确认信息：${subject}`;
    if (!nextPlan.bannedRepetition.includes(instruction)) {
      nextPlan.bannedRepetition.push(instruction);
    }
  }
  nextPlan.bannedRepetition = nextPlan.bannedRepetition.slice(0, 12);

  const changed =
    nextPlan.endingMode !== card.planning.endingMode ||
    nextPlan.openingPressure !== card.planning.openingPressure ||
    nextPlan.bannedRepetition.join("\n") !==
      card.planning.bannedRepetition.join("\n");
  if (changed) card.planning = nextPlan;
  return changed;
}
