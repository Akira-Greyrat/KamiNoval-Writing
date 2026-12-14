import { normalizeNovelAgentResult } from "../../../../packages/skills/src/novel-agent-runtime";

import type {
  NovelAgentCenterResult,
  NovelAgentUiArtifactPatch,
  NovelAgentUiOption,
} from "./types";

/**
 * Model reasoning is neither useful manuscript content nor an auditable user
 * result. Keep only the final visible response before parsing or recording it.
 */
export function visibleNovelAgentResponse(rawText: string) {
  return rawText
    .replace(
      /<(?:analysis|reasoning|think)\b[^>]*>[\s\S]*?<\/(?:analysis|reasoning|think)>\s*/giu,
      "",
    )
    .replace(/<(?:analysis|reasoning|think)\b[^>]*>[\s\S]*$/giu, "")
    .trim();
}

function manuscriptBodyFromRawText(rawText: string) {
  let trimmed = visibleNovelAgentResponse(rawText);
  if (!trimmed) return "";

  // A few compatible models put otherwise complete prose inside a Markdown
  // fence (usually ```text or ```markdown). Unwrap only a complete, single
  // fence, then keep rejecting structured output so malformed JSON can never
  // be mistaken for manuscript text.
  const fenced = trimmed.match(
    /^```(?:[a-z0-9_+-]+)?[ \t]*\r?\n([\s\S]*?)\r?\n?```$/iu,
  );
  if (fenced) trimmed = fenced[1]?.trim() ?? "";
  else if (/^```/u.test(trimmed)) return "";
  if (!trimmed || /^[{[]/u.test(trimmed)) return "";

  return trimmed
    .replace(/^#{1,6}\s*第[^\n]+\n+/u, "")
    .replace(/^第\s*[一二三四五六七八九十百千\d]+\s*章[^\n]*\n+/u, "")
    .replace(/^(?:以下(?:为|是)?|本章)?(?:正文|小说正文)[：:]\s*/u, "")
    .trim();
}

/**
 * Summarize an unusable chapter response without retaining its text. This is
 * persisted with the batch error so a provider-format problem can be diagnosed
 * on the next run without exposing generated content or reasoning.
 */
export function describeNovelAgentChapterResponse(rawText: string) {
  const trimmed = rawText.trim();
  const characterCount = Array.from(trimmed).length;
  if (!trimmed) return "模型响应为空。";

  const jsonText = trimmed
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "");
  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (Array.isArray(parsed)) {
      return `模型返回 JSON 数组（${parsed.length} 项；约 ${characterCount} 字符）。`;
    }
    if (parsed && typeof parsed === "object") {
      const fields = Object.keys(parsed as Record<string, unknown>)
        .slice(0, 8)
        .join("、");
      return `模型返回 JSON 对象（字段：${fields || "无"}；约 ${characterCount} 字符）。`;
    }
    return `模型返回 JSON 标量（约 ${characterCount} 字符）。`;
  } catch {
    return `模型返回非 JSON 内容（约 ${characterCount} 字符）。`;
  }
}

/**
 * Providers may return the requested manuscript body while ignoring the JSON
 * envelope. Accept substantial, clearly unstructured prose as a durable
 * fallback after stripping known reasoning wrappers, so a formatting miss does
 * not discard an otherwise usable chapter. Incomplete JSON is never accepted.
 */
export function recoverRawChapterDraft(
  rawText: string,
  input: {
    fallbackSummary: string;
    fallbackTitle: string;
    minimumCharacters: number;
    taskId: string;
  },
): NovelAgentUiOption | null {
  const draftText = manuscriptBodyFromRawText(rawText);
  const minimum = Math.max(20, Math.floor(input.minimumCharacters * 0.6));
  if (Array.from(draftText).length < minimum) return null;

  const id = `novel_option_${input.taskId}_raw`;
  const title = input.fallbackTitle.trim() || "未命名章节";
  return {
    artifactPatchIds: [],
    beats: [],
    chapterCount: undefined,
    draftText,
    id,
    label: title,
    longLineChanges: [],
    rationale: "兼容模型返回了完整正文，但未按 JSON 包装；已安全接收正文。",
    risks: [],
    summary: input.fallbackSummary.trim(),
    tags: [],
    title,
    trajectory: undefined,
    uiId: `novel-agent-option-${id}`,
  };
}

export function normalizeNovelAgentCenterResult(
  rawText: string,
  taskId: string,
): NovelAgentCenterResult {
  const normalized = normalizeNovelAgentResult(rawText, taskId);
  const options: NovelAgentUiOption[] = normalized.options.map(
    (option, index) => {
      const label = option.title.trim() || `Option ${index + 1}`;

      return {
        ...option,
        title: label,
        label,
        uiId: `novel-agent-option-${option.id}`,
      };
    },
  );
  const artifactPatches: NovelAgentUiArtifactPatch[] =
    normalized.artifactPatches.map((patch, index) => ({
      ...patch,
      label: patch.summary.trim() || `Artifact patch ${index + 1}`,
      uiId: `novel-agent-patch-${patch.id}`,
    }));

  return {
    ...normalized,
    artifactPatches,
    options,
  };
}
