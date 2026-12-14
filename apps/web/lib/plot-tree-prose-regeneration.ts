type ChapterWithProse = {
  content?: string;
  id: string;
};

/**
 * A request needs confirmation only when it will overwrite saved prose.
 * Failed runs can therefore continue directly with their unfinished chapters.
 */
export function shouldConfirmActProseRegeneration({
  chapterIds,
  chapters,
}: {
  chapterIds: readonly string[];
  chapters: readonly ChapterWithProse[];
}) {
  const proseByChapterId = new Map(
    chapters.map((chapter) => [chapter.id, chapter.content?.trim()]),
  );

  return (
    chapterIds.length > 0 &&
    chapterIds.some((chapterId) => Boolean(proseByChapterId.get(chapterId)))
  );
}

export function selectActProseGenerationTargetIds({
  chapterIds,
  completedChapterIds,
  confirmed,
  retryingFailedGeneration,
}: {
  chapterIds: readonly string[];
  completedChapterIds: ReadonlySet<string>;
  confirmed: boolean;
  retryingFailedGeneration: boolean;
}) {
  if (confirmed || !retryingFailedGeneration) {
    return [...chapterIds];
  }

  return chapterIds.filter((chapterId) => !completedChapterIds.has(chapterId));
}

/**
 * A new batch may deliberately overwrite previously saved prose. Remove only
 * those requested chapters from its inherited progress so the sidebar reports
 * this run honestly while preserving progress from untouched chapters.
 */
export function resetRequestedChapterProgress({
  completedChapterIds,
  requestedChapterIds,
  validChapterIds,
}: {
  completedChapterIds: readonly string[];
  requestedChapterIds: readonly string[];
  validChapterIds: readonly string[];
}) {
  const requestedIds = new Set(requestedChapterIds);
  const validIds = new Set(validChapterIds);

  return completedChapterIds.filter(
    (chapterId) => validIds.has(chapterId) && !requestedIds.has(chapterId),
  );
}
