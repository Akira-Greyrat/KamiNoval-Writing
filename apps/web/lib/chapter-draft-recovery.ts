/** A chapter is saveable only when it has actual manuscript prose. */
export function hasSaveableChapterDraft(
  options: ReadonlyArray<{ draftText?: string | undefined }>,
) {
  return options.some((option) => Boolean(option.draftText?.trim()));
}

/**
 * Chapter prose is the primary deliverable. Keeping it out of a large agent
 * JSON envelope prevents a provider from returning only the cheaper planning
 * metadata while omitting the text that the author asked to create.
 */
export function chapterProsePrimaryInstruction(chapterNumber?: number) {
  const chapterLabel = chapterNumber ? `第 ${chapterNumber} 章` : "当前章节";

  return [
    "[chapter-prose-primary]",
    `本次唯一交付物是${chapterLabel}的完整、可直接保存的小说正文。`,
    "只输出正文文本；不要输出 JSON、options、storyFacts、continuity、artifactUpdates、标题、摘要、提纲、分析、推理过程或说明。",
    "即使其他上下文提到结构化 Agent 输出，本次正文优先模式也覆盖该格式要求：先完整写完正文，应用会在本地安全封装和保存。",
  ].join("\n");
}
