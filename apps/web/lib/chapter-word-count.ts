import type { ChapterWordCountRange } from "./workspace-ai-settings";

/** Manuscript only; spaces and paragraph breaks cannot satisfy the length gate. */
export function countChapterProseCharacters(draftText: string) {
  return Array.from(draftText.replace(/\s/gu, "")).length;
}

export function chapterWordCountInstruction(minimum: number, maximum: number) {
  return `本章正文篇幅是硬性要求：${minimum}–${maximum} 字（只计正文非空白字符，含标点，不计标题、摘要、JSON、说明或推理）。根据本章既有事件的信息量安排篇幅，过渡章也不得低于 ${minimum} 字。写作目标可放在区间中部，避免刚好踩边界。充分展开已有冲突的行动过程、人物判断、对话交锋和情绪变化；不得靠重复、空泛描写或新增支线凑字数，也不得以“精简”为由压缩成摘要。输出前核对正文篇幅，返回完整章节。`;
}

export function isChapterWordCountInRange(
  draftText: string,
  range: ChapterWordCountRange,
) {
  const count = countChapterProseCharacters(draftText);
  return count >= range.minimum && count <= range.maximum;
}

/**
 * Repair length independently of optional model-scored quality reviews. Never
 * truncate an ending, append blindly, or accept a short draft as completed.
 * The replacement envelope carries its own facts/continuity, not stale evidence.
 */
export async function enforceChapterWordCount<
  Result extends { options: Array<{ title: string; draftText?: string }> },
>(
  input: ChapterWordCountRange & {
    result: Result;
    revise: (draftText: string, prompt: string) => Promise<Result>;
  },
) {
  let result = input.result;
  for (let attempt = 0; attempt <= 2; attempt += 1) {
    const drafts = result.options.filter((option) => option.draftText?.trim());
    const draft =
      drafts.find(
        (option) => !isChapterWordCountInRange(option.draftText!, input),
      ) ?? drafts[0];
    // Missing prose remains the caller's existing parse/response error path.
    if (!draft?.draftText) return result;
    if (isChapterWordCountInRange(draft.draftText, input)) return result;
    const count = countChapterProseCharacters(draft.draftText);
    const message = `《${draft.title}》正文实际 ${count} 字，未达到设置的 ${input.minimum}–${input.maximum} 字范围；未将本次正文标记为完成，请重试。`;
    if (attempt === 2) throw new Error(message);
    const correction =
      count < input.minimum
        ? `当前正文仅 ${count} 字，至少还需展开 ${input.minimum - count} 字。不要续写下一章；在原有章节内部补全被压缩的行动、选择、对话与后果。`
        : `当前正文 ${count} 字，至少需要精简 ${count - input.maximum} 字。只删无新增信息的重复或冗余，保留章节结尾与全部必要情节。`;
    let revised: Result;
    try {
      revised = await input.revise(
        draft.draftText,
        [
          "[chapter-word-count-repair]",
          correction,
          chapterWordCountInstruction(input.minimum, input.maximum),
          "保留当前章节事件顺序、人物身份与关系、时间地点、世界规则、伏笔和章末结果。返回唯一 option 的完整 draftText，不是新增段落或改动说明；storyFacts、continuity、readerKnowledgeUpdates 和档案补丁仅使用本次修订正文的证据，按原输出协议重新生成。",
        ].join("\n\n"),
      );
    } catch (error) {
      throw new Error(`${message} 篇幅修订请求失败。`, { cause: error });
    }
    const replacement = revised.options.find((option) =>
      option.draftText?.trim(),
    );
    if (replacement) result = revised;
  }
  return result;
}
