import type { PlotTreeAct, ProjectData } from "@kaminoval/domain";

function chapterRange(act: PlotTreeAct) {
  return `第 ${act.chapterStart}–${act.chapterEnd} 章`;
}

/**
 * Records facts only after manuscript prose exists.  An act outline is a plan,
 * while continuity needs to describe what has actually been written.
 */
export function syncGeneratedActContinuity(
  project: ProjectData,
  act: PlotTreeAct,
  updatedAt: string,
) {
  const actChapters = project.chapters.filter(
    (chapter) => chapter.plotTreeActId === act.id,
  );
  const generatedChapters = actChapters.filter((chapter) =>
    chapter.content?.trim(),
  );
  if (!generatedChapters.length) return;

  const stateId = `plot_tree_act_state_${act.id}`;
  const facts = generatedChapters.map((chapter) => {
    const chapterNumber = act.chapterStart + actChapters.indexOf(chapter);
    const account =
      chapter.summary.trim() ||
      chapter.content?.trim().replace(/\s+/g, " ").slice(0, 180) ||
      "正文已生成。";
    return `第 ${chapterNumber} 章《${chapter.title}》：${account}`;
  });
  const latest = generatedChapters.at(-1)!;
  const state = {
    id: stateId,
    kind: "chapter" as const,
    subject: `正文进展 · ${act.title}`,
    state:
      latest.summary.trim() ||
      latest.content?.trim().replace(/\s+/g, " ").slice(0, 300) ||
      "正文已生成。",
    facts,
    openQuestions: ["随后续正文核对本幕收束、人物状态与下一幕承接。"],
    updatedAt,
  };
  const existingState = project.currentStateEntries.find(
    (entry) => entry.id === stateId,
  );
  if (existingState) Object.assign(existingState, state);
  else project.currentStateEntries.push(state);

  const generatedThreadId = `plot_tree_act_thread_${act.id}`;
  project.narrativeThreads = project.narrativeThreads.filter(
    (thread) => thread.id !== generatedThreadId,
  );
  for (const card of project.chapterControlCards.filter((entry) =>
    generatedChapters.some((chapter) => chapter.id === entry.chapterId),
  )) {
    card.relatedThreadIds = card.relatedThreadIds.filter(
      (threadId) => threadId !== generatedThreadId,
    );
    card.updatedAt = updatedAt;
  }
}

export function removeGeneratedActContinuity(
  project: ProjectData,
  actId: string,
) {
  project.narrativeThreads = project.narrativeThreads.filter(
    (thread) => thread.id !== `plot_tree_act_thread_${actId}`,
  );
  project.currentStateEntries = project.currentStateEntries.filter(
    (entry) => entry.id !== `plot_tree_act_state_${actId}`,
  );
  project.chapterControlCards.forEach((card) => {
    card.relatedThreadIds = card.relatedThreadIds.filter(
      (threadId) => threadId !== `plot_tree_act_thread_${actId}`,
    );
  });
}
