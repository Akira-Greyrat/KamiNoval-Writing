import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";
import type {
  ArtifactPatchRecord,
  NovelAgentTaskRecord,
  ProjectData,
} from "@kaminoval/domain";
import { syncChapterContentFromScenes } from "@kaminoval/domain";
import {
  aiRuntime,
  isSupportedAiProvider,
  type GenerateTextInput,
  type SupportedAiProvider,
} from "@kaminoval/providers";
import {
  appendSkillExecutionRecord,
  normalizeNovelAgentResult,
  prepareNovelAgentPrompt,
  prepareSnowflakeAssistantPrompt,
  prepareWritingAssistantPrompt,
} from "@kaminoval/skills";

import { loadEffectiveAiSettings } from "../../../../../lib/effective-ai-settings";
import {
  chapterWordCountInstruction,
  enforceChapterWordCount,
} from "../../../../../lib/chapter-word-count";
import {
  buildChapterQualityReviewRequest,
  buildChapterQualityRevisionRequest,
  chapterQualityReviewMaxTokens,
  needsChapterQualityRepair,
  shouldAdoptChapterQualityRevision,
} from "../../../../../lib/chapter-quality";
import {
  analyzeChapterProseQuality,
  buildChapterGenerationCraftBrief,
  buildChapterVariationBrief,
  formatChapterProseQualityEvidence,
} from "../../../../../lib/chapter-prose-quality";
import { applyArtifactPatches } from "../../../../../lib/novel-agent/artifact-patches";
import { buildNovelAgentTaskInput } from "../../../../../lib/novel-agent/context";
import {
  buildFirecrawlResultsBlock,
  searchWithFirecrawl,
  shouldUseFirecrawl,
} from "../../../../../lib/firecrawl";
import { getStorage } from "../../../../../lib/storage";
import {
  isWritingSelectionAiAction,
  WRITING_SELECTION_AI_ACTIONS,
  type WritingSelectionAiAction,
} from "../../../../../lib/writing-revision-guidance";

interface WritingAssistantPayload {
  assistantMessages?: Array<{
    content?: string;
    createdAt?: string;
    id?: string;
    meta?: string;
    role?: string;
  }>;
  assistantModel?: string;
  assistantProvider?: string;
  context?: string;
  locationId?: string;
  prompt?: string;
  richContent?: string;
  sceneId?: string;
  selectedText?: string;
  selectionOperation?: WritingSelectionAiAction;
  skillId?: string;
  scope?: "project" | "scene" | "snowflake";
  stageId?: string;
  stageOrder?: number;
  title?: string;
}

function selectionRewriteOperation(
  value: unknown,
): WritingSelectionAiAction | null {
  return isWritingSelectionAiAction(value) ? value : null;
}

type AssistantHistoryMessage = {
  content: string;
  role: "assistant" | "error" | "user";
};

const STANDARD_ASSISTANT_TIMEOUT_MS = 180_000;
const SNOWFLAKE_ASSISTANT_TIMEOUT_MS = 420_000;
const LONG_FORM_ASSISTANT_TIMEOUT_MS = 900_000;
const LONG_FORM_MIN_OUTPUT_TOKENS = 16_000;
const LONG_FORM_MAX_OUTPUT_TOKENS = 32_000;

function assistantTimeoutMs(baseTimeoutMs: number, minimumTimeoutMs: number) {
  return Math.max(baseTimeoutMs, minimumTimeoutMs);
}

function chapterGenerationMaxTokens(input: {
  maxTokens: number;
  targetWordCount: number;
}) {
  return Math.min(
    LONG_FORM_MAX_OUTPUT_TOKENS,
    Math.max(
      input.maxTokens,
      LONG_FORM_MIN_OUTPUT_TOKENS,
      Math.ceil(input.targetWordCount * 1.8),
    ),
  );
}

function wantsEventStream(request: Request) {
  const url = new URL(request.url);

  return (
    url.searchParams.get("stream") === "1" ||
    request.headers.get("accept")?.includes("text/event-stream") === true
  );
}

function encodeStreamEvent(
  event: "delta" | "done" | "error" | "meta" | "step",
  payload: Record<string, unknown>,
) {
  return `event: ${event}\ndata: ${JSON.stringify({ ...payload, type: event })}\n\n`;
}

function normalizeAssistantProvider(
  value: string | undefined,
): SupportedAiProvider | undefined {
  return value && isSupportedAiProvider(value) ? value : undefined;
}

function streamAssistantError(error: string, status = 500) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(encodeStreamEvent("error", { error })),
        );
        controller.close();
      },
    }),
    {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Content-Type": "text/event-stream; charset=utf-8",
      },
      status,
    },
  );
}

function streamAssistantGeneration(
  input: GenerateTextInput,
  options?: {
    headers?: HeadersInit;
    onComplete?: (result: {
      model: string;
      provider: SupportedAiProvider;
      text: string;
    }) => Promise<void>;
  },
) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        let completedResult: {
          model: string;
          provider: SupportedAiProvider;
          text: string;
        } | null = null;

        try {
          for await (const event of aiRuntime.streamText(input)) {
            if (event.type === "done") {
              completedResult = {
                model: event.model,
                provider: event.provider,
                text: event.text,
              };
            }

            controller.enqueue(
              encoder.encode(encodeStreamEvent(event.type, event)),
            );
          }

          if (completedResult && options?.onComplete) {
            await options.onComplete(completedResult);
          }
        } catch (error) {
          if (!input.signal?.aborted) {
            controller.enqueue(
              encoder.encode(
                encodeStreamEvent("error", {
                  error:
                    error instanceof Error
                      ? error.message
                      : "AI assistant is unavailable.",
                }),
              ),
            );
          }
        } finally {
          controller.close();
        }
      },
    }),
    {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Content-Type": "text/event-stream; charset=utf-8",
        ...options?.headers,
      },
    },
  );
}

function streamAssistantReply(payload: {
  appliedUpdates?: Array<{
    id: string;
    label: string;
    status: "applied";
    summary: string;
  }>;
  artifactPatches?: Array<
    ArtifactPatchRecord & { label?: string; uiId?: string }
  >;
  capabilities?: GenerateTextInput["capabilities"];
  model: string;
  projectUpdated?: boolean;
  provider: SupportedAiProvider;
  taskId?: string;
  text: string;
}) {
  const encoder = new TextEncoder();

  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            encodeStreamEvent("meta", {
              capabilities: payload.capabilities,
              model: payload.model,
              provider: payload.provider,
            }),
          ),
        );
        controller.enqueue(
          encoder.encode(encodeStreamEvent("delta", { delta: payload.text })),
        );
        controller.enqueue(
          encoder.encode(
            encodeStreamEvent("done", {
              appliedUpdates: payload.appliedUpdates,
              capabilities: payload.capabilities,
              artifactPatches: payload.artifactPatches,
              model: payload.model,
              projectUpdated: payload.projectUpdated,
              provider: payload.provider,
              taskId: payload.taskId,
              text: payload.text,
            }),
          ),
        );
        controller.close();
      },
    }),
    {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Content-Type": "text/event-stream; charset=utf-8",
      },
    },
  );
}

function patchWithUi(patch: ArtifactPatchRecord, index: number) {
  return {
    ...patch,
    label: patch.summary.trim() || `待确认更新 ${index + 1}`,
    uiId: `writing-assistant-patch-${patch.id}`,
  };
}

function appliedPatchWithUi(patch: ArtifactPatchRecord, index: number) {
  const summary = patch.summary.trim() || "已写入项目档案。";
  const artifactLabels: Record<ArtifactPatchRecord["kind"], string> = {
    character: "角色档案",
    chapter: "章节",
    scene: "场景",
    timeline: "时间线",
    location: "地点档案",
    "relationship-graph": "角色关系图谱",
    "chapter-canvas": "篇章画布",
    "writing-style": "文风档案",
    worldbuilding: "世界观",
  };

  return {
    id: `writing-assistant-applied-${patch.id}`,
    label: `${artifactLabels[patch.kind] ?? `项目档案更新 ${index + 1}`}已更新`,
    status: "applied" as const,
    summary,
  };
}

function systemPrompt() {
  return [
    "You are a fiction-writing assistant embedded inside a long-form drafting workspace.",
    "Use the supplied tool context and current draft to answer with concrete, ready-to-use writing help.",
    "Stay concise, specific, and literary.",
    "Do not explain hidden reasoning.",
    "Do not use Markdown headings unless the user explicitly asks for them.",
    "When generating Chinese content that may be saved into project artifacts such as character, writing-style, location, worldbuilding, timeline, or chapter records, use UTF-8 Chinese text: output real Chinese characters directly, not mojibake, Unicode escape sequences, HTML entities, percent-encoded text, or GBK/Latin-1 garbled text.",
  ].join(" ");
}

function isDirectProjectEditPrompt(prompt: string) {
  // Selection transforms deliberately use words such as “replace”, but they
  // operate only on editor text and must never activate project patch logic.
  if (
    /选中文本/u.test(prompt) &&
    /只输出(?:处理后|替换后)的正文/u.test(prompt)
  ) {
    return false;
  }

  const normalized = prompt.toLowerCase();
  const hasEditIntent =
    /修改|更新|写入|保存|应用|改成|改为|替换|补充|新增|加入|直接/.test(
      prompt,
    ) ||
    /\b(update|modify|edit|write|save|apply|replace|append|add)\b/u.test(
      normalized,
    );
  const hasProjectTarget =
    /the world|世界观|世界设定|篇章|章节|第\s*[\d一二三四五六七八九十百千万两〇零]+\s*[章节回]|场景|正文|角色档案|人物档案|文风档案|风格档案|地点档案|场地档案/.test(
      normalized,
    );

  return hasEditIntent && hasProjectTarget;
}

function isWorldbuildingEditPrompt(prompt: string) {
  return /the world|世界观|世界设定|世界规则|世界背景|世界档案/u.test(
    prompt.toLowerCase(),
  );
}

function isSceneEditPrompt(prompt: string) {
  return /正文|场景|续写|重写|改写|润色并写入|生成.*写入|写入.*正文|scene/u.test(
    prompt.toLowerCase(),
  );
}

function isChapterEditPrompt(prompt: string) {
  return /章节|篇章|chapter|第\s*[\d一二三四五六七八九十百千万两〇零]+\s*[章节回]/u.test(
    prompt.toLowerCase(),
  );
}

function isChapterBodySavePrompt(prompt: string) {
  return (
    isChapterEditPrompt(prompt) &&
    /保存|写入|生成|续写|正文|完成|整章|全文|chapter/u.test(prompt)
  );
}

function chineseIntegerValue(value: string) {
  const normalized = value
    .trim()
    .replace(/两/gu, "二")
    .replace(/[〇零]/gu, "零");

  if (/^\d+$/u.test(normalized)) {
    return Number(normalized);
  }

  const digitMap = new Map([
    ["零", 0],
    ["一", 1],
    ["二", 2],
    ["三", 3],
    ["四", 4],
    ["五", 5],
    ["六", 6],
    ["七", 7],
    ["八", 8],
    ["九", 9],
  ]);
  const unitMap = new Map([
    ["十", 10],
    ["百", 100],
    ["千", 1000],
    ["万", 10000],
  ]);
  let total = 0;
  let section = 0;
  let current = 0;

  for (const char of normalized) {
    if (digitMap.has(char)) {
      current = digitMap.get(char) ?? 0;
      continue;
    }

    const unit = unitMap.get(char);

    if (!unit) {
      return undefined;
    }

    if (unit === 10000) {
      section = (section + (current || 1)) * unit;
      total += section;
      section = 0;
    } else {
      section += (current || 1) * unit;
    }

    current = 0;
  }

  return total + section + current || undefined;
}

function resolveChapterTarget(
  project: ProjectData,
  prompt: string,
  fallbackChapter?: ProjectData["chapters"][number] | null,
) {
  const normalizedPrompt = prompt.toLowerCase().replace(/\s+/gu, "");
  const ordinal = extractRequestedChapterOrdinal(prompt);

  if (ordinal && ordinal >= 1) {
    const byOrder = project.chapters[ordinal - 1];

    if (byOrder) {
      return byOrder;
    }
  }

  const byTitle = project.chapters.find((chapter) => {
    const title = chapter.title.toLowerCase().replace(/\s+/gu, "");
    return title && normalizedPrompt.includes(title);
  });

  return byTitle ?? fallbackChapter ?? null;
}

function extractRequestedChapterOrdinal(prompt: string) {
  const ordinalMatch =
    prompt.match(/第\s*([\d一二三四五六七八九十百千万两〇零]+)\s*[章节回]/u) ??
    prompt.match(/\bchapter\s*(\d+)\b/iu);

  return ordinalMatch?.[1] ? chineseIntegerValue(ordinalMatch[1]) : undefined;
}

function ensureChapterTargetForSave(
  project: ProjectData,
  prompt: string,
  fallbackChapter?: ProjectData["chapters"][number] | null,
) {
  const existing = resolveChapterTarget(project, prompt, fallbackChapter);

  if (existing) {
    return existing;
  }

  const ordinal = extractRequestedChapterOrdinal(prompt);

  if (!ordinal || ordinal < 1) {
    return null;
  }

  while (project.chapters.length < ordinal) {
    project.chapters.push({
      id: createId("chapter"),
      sceneIds: [],
      summary: "",
      title: "",
    });
  }

  return project.chapters[ordinal - 1] ?? null;
}

function directProjectEditPrompt(prompt: string) {
  return [
    "DIRECT PROJECT EDIT MODE.",
    "The user is asking you to modify project canon/data directly.",
    "Return one option with artifactUpdates that write the requested change into the project.",
    "Do not only explain the change. The JSON must include options[0].artifactUpdates with concrete operations whenever the user asks to write, save, update, or apply project data.",
    "Prefer bounded, non-destructive field updates. If the target id is ambiguous, update the broad worldbuilding profile or explain the ambiguity in summary while still proposing the safest applicable patch.",
    "When the target is The World / 世界观 / 世界设定, use kind=worldbuilding and operations only on these fields: overview, rules, history, conflicts, factions, timeline, glossary, openQuestions.",
    'For The World text fields use set-field or merge-field; for list fields use append-array-items. Example artifact update: {"kind":"worldbuilding","risk":"medium","summary":"更新 The World 世界观设定","operations":[{"op":"set-field","field":"overview","value":"..."},{"op":"set-field","field":"rules","value":"..."},{"op":"append-array-items","field":"timeline","items":["..."]}]}',
    "When the target is a chapter / 第 X 章 / 篇章, separate metadata from prose: chapter title goes to kind=chapter field title, chapter synopsis goes to kind=chapter field summary, and full novel prose goes to draftText and/or kind=scene field context. Never put planning notes, chapter title labels, one-line positioning, emotional-curve notes, foreshadowing registers, or save confirmations into scene.context.",
    "If the user asks to save or generate a full chapter, draftText must contain the complete chapter prose only, with no JSON explanations and no planning notes. Do not truncate the chapter; continue until the requested chapter content is complete.",
    "When the target is chapter body text, a specified scene, continuation draft, rewrite, or generated prose, write into scene records with kind=scene and targetId=sceneId if a scene id is supplied. Supported scene fields are title, context, richContent, conflict, dialogueScript. Use context for plain text prose and richContent for HTML prose when available.",
    "When the target is a character dossier / 角色档案 / 人物档案, use kind=character with targetId=characterId and fields name, appearance, personality, backstory, motivation, behaviorPatterns, promptTemplate.",
    "When the target is a location dossier / 地点档案, use kind=location with targetId=locationId and fields name, description, atmosphere, visualTags, connectedTo.",
    "When the target is a writing-style dossier / 文风档案, use kind=writing-style with targetId=styleId when known; otherwise update the active writing style. Supported fields include name, summary, pointOfView, tense, narrativeDistance, sentenceRhythm, diction, imageryStyle, dialogueStyle, pacing, promptDirectives, preferredPatterns, avoidances, sampleExcerpts.",
    "All Chinese field values written into project artifacts must be UTF-8 Chinese text: output real Chinese characters directly, not mojibake, Unicode escape sequences, HTML entities, percent-encoded text, or GBK/Latin-1 garbled text.",
    "Do not ask the user to copy text manually.",
    "",
    prompt,
  ].join("\n");
}

function removeJsonFence(text: string) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "")
    .trim();
}

function textFromJsonishGeneratedEdit(text: string) {
  try {
    const parsed = JSON.parse(removeJsonFence(text)) as Record<string, unknown>;
    const options = Array.isArray(parsed.options) ? parsed.options : [];
    const firstOption =
      options[0] && typeof options[0] === "object"
        ? (options[0] as Record<string, unknown>)
        : null;
    const candidates = [
      firstOption?.draftText,
      firstOption?.summary,
      firstOption?.rationale,
      parsed.reviewMarkdown,
      parsed.revisionMarkdown,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  } catch {
    // Fall back to raw text below.
  }

  return removeJsonFence(text);
}

const WORLD_TEXT_FALLBACK_FIELDS = [
  "overview",
  "rules",
  "history",
  "conflicts",
] as const;
const WORLD_ARRAY_FALLBACK_FIELDS = [
  "factions",
  "timeline",
  "glossary",
  "openQuestions",
] as const;

type WorldTextFallbackField = (typeof WORLD_TEXT_FALLBACK_FIELDS)[number];
type WorldArrayFallbackField = (typeof WORLD_ARRAY_FALLBACK_FIELDS)[number];

const WORLD_SECTION_LABELS: Array<{
  field: WorldArrayFallbackField | WorldTextFallbackField;
  labels: string[];
}> = [
  {
    field: "overview",
    labels: ["overview", "概述", "世界概览", "世界观概述", "世界设定"],
  },
  {
    field: "rules",
    labels: ["rules", "rule", "运行规则", "规则", "法则", "机制"],
  },
  {
    field: "history",
    labels: ["history", "历史", "历史背景", "背景"],
  },
  {
    field: "conflicts",
    labels: ["conflicts", "conflict", "核心矛盾", "矛盾", "冲突"],
  },
  {
    field: "factions",
    labels: ["factions", "faction", "阵营", "势力", "势力 / 阵营"],
  },
  {
    field: "timeline",
    labels: ["world timeline", "timeline", "世界时间线", "时间线", "年表"],
  },
  {
    field: "glossary",
    labels: ["glossary", "术语表", "术语"],
  },
  {
    field: "openQuestions",
    labels: [
      "open questions",
      "open question",
      "待确认问题",
      "开放问题",
      "悬而未决",
    ],
  },
];

function isWorldTextFallbackField(
  field: string,
): field is WorldTextFallbackField {
  return WORLD_TEXT_FALLBACK_FIELDS.includes(field as WorldTextFallbackField);
}

function isWorldArrayFallbackField(
  field: string,
): field is WorldArrayFallbackField {
  return WORLD_ARRAY_FALLBACK_FIELDS.includes(field as WorldArrayFallbackField);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeJsonStringFragment(value: string) {
  try {
    return JSON.parse(`"${value}"`) as string;
  } catch {
    return value
      .replace(/\\"/g, '"')
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t")
      .trim();
  }
}

function cleanWorldbuildingGeneratedText(text: string) {
  return text
    .replace(/^Unable to parse model output as JSON\.\s*/iu, "")
    .replace(/^Raw output:\s*/imu, "")
    .replace(/（已写入）|\(已写入\)|已写入/gu, "")
    .trim();
}

function cleanWorldbuildingSection(value: string) {
  return cleanWorldbuildingGeneratedText(value)
    .replace(/^\s*[-–—]{3,}\s*/u, "")
    .replace(/\s*[-–—]{3,}\s*$/u, "")
    .trim();
}

function parseWorldbuildingListItems(value: string) {
  const cleaned = cleanWorldbuildingSection(value);
  const lines = cleaned
    .split(/\r?\n/u)
    .map((line) =>
      line
        .trim()
        .replace(/^\|/u, "")
        .replace(/\|$/u, "")
        .replace(/^[-*•]\s*/u, "")
        .replace(/^\d+[.、]\s*/u, "")
        .trim(),
    )
    .filter((line) => line && !/^[-:| ]+$/u.test(line));

  if (lines.length > 1) {
    return lines;
  }

  return cleaned
    .split(/\s*[；;]\s*|\s+\/\s+|、/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function extractWorldbuildingJsonOperations(text: string) {
  const operations: Array<Record<string, unknown>> = [];
  const raw = removeJsonFence(text);

  for (const field of WORLD_TEXT_FALLBACK_FIELDS) {
    const fieldThenValue = new RegExp(
      `"field"\\s*:\\s*"${field}"[\\s\\S]{0,240}?"value"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`,
      "u",
    );
    const valueThenField = new RegExp(
      `"value"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"[\\s\\S]{0,240}?"field"\\s*:\\s*"${field}"`,
      "u",
    );
    const match = raw.match(fieldThenValue) ?? raw.match(valueThenField);
    const value = match?.[1] ? decodeJsonStringFragment(match[1]).trim() : "";

    if (value) {
      operations.push({ op: "set-field", field, value });
    }
  }

  for (const field of WORLD_ARRAY_FALLBACK_FIELDS) {
    const match = raw.match(
      new RegExp(
        `"field"\\s*:\\s*"${field}"[\\s\\S]{0,240}?"items"\\s*:\\s*\\[([\\s\\S]*?)(?:\\]|$)`,
        "u",
      ),
    );
    const items = match?.[1]
      ? [...match[1].matchAll(/"((?:\\.|[^"\\])*)"/gu)]
          .map((itemMatch) => decodeJsonStringFragment(itemMatch[1]).trim())
          .filter(Boolean)
      : [];

    if (items.length > 0) {
      operations.push({ op: "append-array-items", field, items });
    }
  }

  return operations;
}

function extractWorldbuildingSectionOperations(text: string) {
  const raw = cleanWorldbuildingGeneratedText(
    textFromJsonishGeneratedEdit(text),
  );
  const matches: Array<{
    end: number;
    field: WorldArrayFallbackField | WorldTextFallbackField;
    index: number;
  }> = [];

  for (const entry of WORLD_SECTION_LABELS) {
    for (const label of entry.labels) {
      const pattern = new RegExp(
        `(?:^|\\n)\\s*(?:#{1,6}\\s*)?(?:[-*•]\\s*)?(?:\\*\\*)?\\s*${escapeRegExp(label)}\\s*(?:\\*\\*)?\\s*[:：]?\\s*`,
        "giu",
      );
      let match: RegExpExecArray | null;

      while ((match = pattern.exec(raw))) {
        matches.push({
          end: match.index + match[0].length,
          field: entry.field,
          index: match.index,
        });
      }
    }
  }

  const operations: Array<Record<string, unknown>> = [];
  const seenFields = new Set<string>();

  for (const match of matches.sort((left, right) => left.index - right.index)) {
    if (seenFields.has(match.field)) {
      continue;
    }

    const nextMatch = matches.find(
      (candidate) => candidate.index > match.index,
    );
    const section = cleanWorldbuildingSection(
      raw.slice(match.end, nextMatch?.index ?? raw.length),
    );

    if (!section) {
      continue;
    }

    seenFields.add(match.field);

    if (isWorldTextFallbackField(match.field)) {
      operations.push({
        op: "set-field",
        field: match.field,
        value: section,
      });
    } else {
      const items = parseWorldbuildingListItems(section);

      if (items.length > 0) {
        operations.push({
          op: "append-array-items",
          field: match.field,
          items,
        });
      }
    }
  }

  return operations;
}

function extractWorldbuildingOperations(text: string, prompt: string) {
  const structured = extractWorldbuildingJsonOperations(text);

  if (structured.length > 0) {
    return structured;
  }

  const sectioned = extractWorldbuildingSectionOperations(text);

  if (sectioned.length > 0) {
    return sectioned;
  }

  const value = cleanWorldbuildingGeneratedText(
    textFromJsonishGeneratedEdit(text),
  );

  if (
    !value ||
    /^(收到|好的|好嘞|已完成|已保存|任务已完成)[\s\S]{0,80}$/u.test(value)
  ) {
    return [];
  }

  return [
    {
      op: "merge-field",
      field: fallbackWorldbuildingField(prompt),
      value,
    },
  ];
}

function fallbackWorldbuildingField(prompt: string) {
  if (/运行规则|规则|法则|制度|禁忌|魔法|科技/u.test(prompt)) {
    return "rules";
  }

  if (/历史|背景|年表|断代|王朝|旧案|过去/u.test(prompt)) {
    return "history";
  }

  if (/矛盾|冲突|危机|问题|对立|战争/u.test(prompt)) {
    return "conflicts";
  }

  return "overview";
}

function createFallbackWorldbuildingPatch(input: {
  generatedText: string;
  prompt: string;
  taskId: string;
}): ArtifactPatchRecord | null {
  const operations = extractWorldbuildingOperations(
    input.generatedText,
    input.prompt,
  );

  if (operations.length === 0) {
    return null;
  }

  return {
    id: createId("artifact_patch"),
    taskId: input.taskId,
    kind: "worldbuilding",
    risk: "medium",
    summary: "写入 The World 世界观设定",
    operationsJson: JSON.stringify(operations),
    status: "proposed",
    createdAt: new Date().toISOString(),
  };
}

function createFallbackScenePatch(input: {
  generatedText: string;
  prompt: string;
  sceneId?: string;
  taskId: string;
}): ArtifactPatchRecord | null {
  const value = cleanWorldbuildingGeneratedText(
    textFromJsonishGeneratedEdit(input.generatedText),
  );

  if (
    !input.sceneId ||
    !value ||
    /^(收到|好的|好嘞|已完成|已保存|任务已完成)[\s\S]{0,80}$/u.test(value)
  ) {
    return null;
  }

  const field = /冲突|矛盾/u.test(input.prompt)
    ? "conflict"
    : /对白|对话/u.test(input.prompt)
      ? "dialogueScript"
      : "context";

  return {
    id: createId("artifact_patch"),
    taskId: input.taskId,
    kind: "scene",
    targetId: input.sceneId,
    risk: "medium",
    summary: "写入当前场景正文",
    operationsJson: JSON.stringify([{ op: "set-field", field, value }]),
    status: "proposed",
    createdAt: new Date().toISOString(),
  };
}

function createFallbackChapterPatch(input: {
  chapterId?: string;
  generatedText: string;
  taskId: string;
}): ArtifactPatchRecord | null {
  const value = cleanWorldbuildingGeneratedText(
    textFromJsonishGeneratedEdit(input.generatedText),
  );

  if (
    !input.chapterId ||
    !value ||
    /^(收到|好的|好嘞|已完成|已保存|任务已完成)[\s\S]{0,80}$/u.test(value)
  ) {
    return null;
  }

  return {
    id: createId("artifact_patch"),
    taskId: input.taskId,
    kind: "chapter",
    targetId: input.chapterId,
    risk: "medium",
    summary: "写入篇章摘要",
    operationsJson: JSON.stringify([
      { op: "set-field", field: "summary", value },
    ]),
    status: "proposed",
    createdAt: new Date().toISOString(),
  };
}

interface ChapterSavePayload {
  body?: string;
  summary?: string;
  title?: string;
}

interface CharacterCanonValidation {
  allowedNames: string[];
  invalidNames: string[];
}

const COMMON_NON_CHARACTER_LATIN_NAMES = new Set(
  [
    "AI",
    "API",
    "JSON",
    "UTF",
    "UTF-8",
    "HTML",
    "Markdown",
    "Chapter",
    "Scene",
    "World",
    "The",
    "Draft",
    "Option",
    "Summary",
    "Body",
    "Title",
    "Assistant",
    "User",
    "System",
    "Anthropic",
    "Claude",
    "DeepSeek",
    "Firecrawl",
    "KamiNoval",
  ].map((entry) => entry.toLowerCase()),
);

function normalizeCanonName(value: string) {
  return value.trim().replace(/\s+/gu, " ").toLowerCase();
}

function addLatinNameVariants(names: Set<string>, value: string) {
  const normalized = value.trim();

  if (!normalized) {
    return;
  }

  names.add(normalizeCanonName(normalized));

  for (const match of normalized.matchAll(
    /\b[A-Z][a-zA-Z]+(?:[-'][A-Z]?[a-zA-Z]+)?\b/gu,
  )) {
    const word = match[0]?.trim();

    if (word && word.length > 2) {
      names.add(normalizeCanonName(word));
    }
  }
}

function collectAllowedCharacterNames(project: ProjectData) {
  return project.characters
    .map((character) => character.name.trim())
    .filter(Boolean);
}

function collectDeletedCharacterNames(project: ProjectData) {
  return project.workspaceItems
    .map((item) => {
      const restoreData = asRecord(item.restoreData);
      const character = asRecord(restoreData?.character);

      return firstText(
        restoreData?.type === "character" ? character?.name : undefined,
      );
    })
    .filter(Boolean);
}

function collectAllowedProperNames(project: ProjectData) {
  const names = new Set<string>();

  for (const character of project.characters) {
    addLatinNameVariants(names, character.name);
  }

  for (const location of project.locations) {
    addLatinNameVariants(names, location.name);
  }

  addLatinNameVariants(names, project.name);
  for (const chapter of project.chapters) {
    addLatinNameVariants(names, chapter.title);
  }

  return names;
}

function buildCharacterCanonBlock(project: ProjectData) {
  const allowedNames = collectAllowedCharacterNames(project);
  const deletedNames = collectDeletedCharacterNames(project);

  return [
    "<character_canon_policy>",
    "Current character dossiers are the only valid named-character canon for chapter prose.",
    allowedNames.length > 0
      ? `Allowed character names: ${allowedNames.join("、")}.`
      : "Allowed character names: none. No named character may be introduced directly.",
    deletedNames.length > 0
      ? `Deleted/non-canon character names that must not be used: ${deletedNames.join("、")}.`
      : "",
    "Do not use deleted, historical, assistant-memory-only, draft-only, or scene-note-only character names unless they are listed above.",
    "If a new named character is needed, stop before writing/saving prose and ask the user whether to create a new character dossier first. After confirmation, create the character dossier and then regenerate/save the prose.",
    "If old context, assistant history, chapter canvas, timeline, worldbuilding, or current draft mentions a name not listed above, treat that name as non-canon and ignore it for generated chapter prose.",
    "</character_canon_policy>",
  ].join("\n");
}

function extractLikelyLatinCharacterNames(text: string) {
  const names = new Set<string>();
  const withoutCode = text.replace(/```[\s\S]*?```/gu, " ");

  for (const match of withoutCode.matchAll(
    /\b[A-Z][a-zA-Z]+(?:[-'][A-Z]?[a-zA-Z]+)?(?:\s+[A-Z][a-zA-Z]+(?:[-'][A-Z]?[a-zA-Z]+)?){0,2}\b/gu,
  )) {
    const name = match[0]?.trim();

    if (!name || name.length < 3) {
      continue;
    }

    const words = name.split(/\s+/u);

    if (
      words.every((word) =>
        COMMON_NON_CHARACTER_LATIN_NAMES.has(word.toLowerCase()),
      )
    ) {
      continue;
    }

    names.add(name);
  }

  return [...names];
}

function validateChapterCharacterCanon(
  project: ProjectData,
  text: string,
): CharacterCanonValidation {
  const allowedNames = collectAllowedCharacterNames(project);
  const allowedProperNames = collectAllowedProperNames(project);
  const deletedNames = collectDeletedCharacterNames(project).filter(
    (name) =>
      text.includes(name) &&
      !allowedNames.some(
        (allowedName) =>
          normalizeCanonName(allowedName) === normalizeCanonName(name),
      ),
  );
  const invalidLatinNames = extractLikelyLatinCharacterNames(text).filter(
    (name) => {
      const normalized = normalizeCanonName(name);

      if (COMMON_NON_CHARACTER_LATIN_NAMES.has(normalized)) {
        return false;
      }

      if (allowedProperNames.has(normalized)) {
        return false;
      }

      const words = name.split(/\s+/u);

      return !words.every((word) =>
        allowedProperNames.has(normalizeCanonName(word)),
      );
    },
  );

  return {
    allowedNames,
    invalidNames: [...new Set([...deletedNames, ...invalidLatinNames])],
  };
}

function buildCharacterCanonBlockedReply(validation: CharacterCanonValidation) {
  return [
    "我没有写入章节正文。",
    `检测到生成内容使用了未在当前角色档案中的具名角色：${validation.invalidNames.join("、")}。`,
    validation.allowedNames.length > 0
      ? `当前允许使用的角色档案：${validation.allowedNames.join("、")}。`
      : "当前项目还没有可用的角色档案。",
    "为避免把已删除或未登记角色重新写回正文，请先确认：是否把这些角色新增为角色档案？",
    "如果确认新增，我会先生成对应角色卡并写入角色档案，再重新生成并保存章节正文；如果不新增，我会改写为只使用现有角色。",
  ].join("\n");
}

function extractPendingCharacterNamesFromHistory(
  messages: AssistantHistoryMessage[],
) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];

    if (message?.role !== "assistant") {
      continue;
    }

    const match = message.content.match(
      /未在当前角色档案中的具名角色：([^\n。]+)/u,
    );

    if (!match?.[1]) {
      continue;
    }

    return match[1]
      .split(/[、,，]/u)
      .map((name) => name.trim())
      .filter(Boolean);
  }

  return [];
}

function isCharacterCanonConfirmationPrompt(prompt: string) {
  return /^(?:确认|可以|同意|新增|添加|创建|继续|好|是|yes|ok|okay)(?:[\s。！!，,]|$)/iu.test(
    prompt.trim(),
  );
}

interface PendingCharacterDossier {
  appearance?: string;
  backstory?: string;
  behaviorPatterns?: string[];
  motivation?: string;
  name: string;
  personality?: string;
  promptTemplate?: string;
}

function parsePendingCharacterDossiers(
  rawText: string,
  names: string[],
): Map<string, PendingCharacterDossier> {
  try {
    const parsed = JSON.parse(removeJsonFence(rawText)) as unknown;
    const parsedRecord = asRecord(parsed);
    const entries = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsedRecord?.characters)
        ? parsedRecord.characters
        : [];
    const dossiers = new Map<string, PendingCharacterDossier>();

    for (const entry of entries) {
      const record = asRecord(entry);
      const name = firstText(record?.name);

      if (
        !name ||
        !names.some(
          (candidate) =>
            normalizeCanonName(candidate) === normalizeCanonName(name),
        )
      ) {
        continue;
      }

      dossiers.set(normalizeCanonName(name), {
        name,
        appearance: firstText(record?.appearance),
        personality: firstText(record?.personality),
        backstory: firstText(record?.backstory),
        motivation: firstText(record?.motivation),
        behaviorPatterns: Array.isArray(record?.behaviorPatterns)
          ? record.behaviorPatterns.filter(
              (item): item is string =>
                typeof item === "string" && item.trim().length > 0,
            )
          : [],
        promptTemplate: firstText(record?.promptTemplate),
      });
    }

    return dossiers;
  } catch {
    return new Map();
  }
}

function createCharacterFromPendingName(
  name: string,
  dossier?: PendingCharacterDossier,
): ProjectData["characters"][number] {
  return {
    id: createId("character"),
    name,
    appearance:
      dossier?.appearance ||
      "待细化：由写作助手在新增角色确认流程中创建，请继续补充外观、标志性道具与视觉记忆点。",
    personality:
      dossier?.personality ||
      "待细化：需要根据章节用途补充性格核心、表达习惯、弱点与情绪触发点。",
    backstory:
      dossier?.backstory ||
      "待细化：该角色因章节生成需要被确认新增，具体身世与既有世界观关系需在后续生成中完善。",
    motivation:
      dossier?.motivation ||
      "待细化：请根据当前章节冲突补充短期目标、长期欲望与不可退让的底线。",
    behaviorPatterns: dossier?.behaviorPatterns?.length
      ? dossier.behaviorPatterns
      : [
          "进入场景前先明确其目标、筹码与风险。",
          "行动必须服务于当前章节冲突，避免作为无设定的临时工具人出现。",
          "每次出场后回写其与主角、地点或世界观规则之间的新联系。",
        ],
    flavorTags: [],
    capabilities: [],
    periods: [],
    relationships: [],
    promptTemplate:
      dossier?.promptTemplate ||
      "作为已确认新增的角色，后续写作必须先补全其人物档案，再让其参与章节正文。",
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstText(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return "";
}

function isGenericOptionTitle(value: string) {
  return /^(option|方案|选项)\s*[\d一二三四五六七八九十]*$/iu.test(
    value.trim(),
  );
}

function extractBookTitle(value: string) {
  const match = value.match(/《([^》]{1,80})》/u);
  return match?.[1]?.trim() ?? "";
}

function stripLineLabel(line: string) {
  return line
    .replace(/^\s*(?:[-*•]\s*)?(?:#{1,6}\s*)?/u, "")
    .replace(/^\s*(?:章节标题|标题|章标题|chapter title)\s*[:：]\s*/iu, "")
    .trim();
}

function normalizeChapterTitle(value: string) {
  const labelled = stripLineLabel(value);
  const bookTitle = extractBookTitle(labelled);
  const title = (bookTitle || labelled)
    .replace(/^\s*(?:保存|写入|更新|应用|生成|完成)\s*/u, "")
    .replace(/\s*(?:到|至)\s+(?:chapter|scene)_[\w-]+[\s\S]*$/iu, "")
    .replace(
      /^\s*第\s*[\d一二三四五六七八九十百千万两〇零]+\s*[章节回]\s*[：:、.\-—·]?\s*/u,
      "",
    )
    .replace(/^[：:、.\-—·\s]+/u, "")
    .replace(/^["“”'‘’]+|["“”'‘’]+$/gu, "")
    .trim();

  return title && !isGenericOptionTitle(title) ? title : "";
}

function isHorizontalRule(line: string) {
  return /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/u.test(line);
}

function isDraftWrapperHeading(line: string) {
  return /(?:方案|选项|候选|版本|完整稿|草稿|提案|draft|option|candidate)/iu.test(
    stripLineLabel(line),
  );
}

function isMetadataHeading(line: string) {
  return /^(?:一句话定位|章节摘要|摘要|梗概|段落情绪曲线|情绪曲线|伏笔登记|清理工作|写作说明|更新说明|正文说明|场景说明|角色使用|出场人物|地点说明|结构说明)(?:$|\s|[:：])/u.test(
    stripLineLabel(line)
      .replace(/[：:].*$/u, "")
      .trim(),
  );
}

function isLikelyChapterHeading(line: string) {
  const title = stripLineLabel(line);

  if (!title || isDraftWrapperHeading(line) || isMetadataHeading(line)) {
    return false;
  }

  return /^(?:第\s*[\d一二三四五六七八九十百千万两〇零]+\s*[章节回](?:$|\s|[：:、\-—《“])|chapter\s*\d+\b)/iu.test(
    title,
  );
}

function extractTitleFromChapterHeading(line: string) {
  const title = stripLineLabel(line);
  const bookTitle = extractBookTitle(title);

  if (bookTitle) {
    return normalizeChapterTitle(bookTitle);
  }

  return normalizeChapterTitle(title);
}

function stripTrailingMetadataSections(value: string) {
  const marker = new RegExp(
    String.raw`\n\s*(?:[-*•]\s*)?(?:#{1,6}\s*)?(?:一句话定位|章节摘要|摘要|梗概|段落情绪曲线|情绪曲线|伏笔登记|清理工作|写作说明|更新说明|正文说明|场景说明|角色使用|出场人物|地点说明|结构说明)(?:$|\s|[:：])`,
    "iu",
  );
  const match = marker.exec(value);

  return value.slice(0, match?.index ?? value.length).trim();
}

function trimLeadingNonProseLines(value: string) {
  const lines = value.split(/\r?\n/u);

  while (lines.length > 0) {
    const line = lines[0] ?? "";

    if (
      !line.trim() ||
      isHorizontalRule(line) ||
      isDraftWrapperHeading(line) ||
      isMetadataHeading(line) ||
      isLikelyChapterHeading(line)
    ) {
      lines.shift();
      continue;
    }

    break;
  }

  return lines.join("\n").trim();
}

function extractChapterProseFromMixedDraft(value: string) {
  const lines = value.replace(/\r\n/gu, "\n").split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    if (!isLikelyChapterHeading(lines[index] ?? "")) {
      continue;
    }

    const body = trimLeadingNonProseLines(
      stripTrailingMetadataSections(lines.slice(index + 1).join("\n")),
    );

    if (body.length >= 20) {
      return body;
    }
  }

  return "";
}

function extractTitleFromMixedDraft(value: string) {
  const lines = value.replace(/\r\n/gu, "\n").split("\n");

  for (const line of lines) {
    if (isLikelyChapterHeading(line)) {
      const title = extractTitleFromChapterHeading(line);

      if (title) {
        return title;
      }
    }
  }

  const wrapperWithBookTitle = lines.find(
    (line) => isDraftWrapperHeading(line) && extractBookTitle(line),
  );

  return wrapperWithBookTitle
    ? normalizeChapterTitle(wrapperWithBookTitle)
    : "";
}

function cleanChapterBody(value: string) {
  const cleaned = cleanWorldbuildingGeneratedText(value)
    .replace(
      /^\s*(?:已完成|已保存|保存成功|下面是正文|正文如下)[:：。\s]*/u,
      "",
    )
    .trim();

  return trimLeadingNonProseLines(
    extractChapterProseFromMixedDraft(cleaned) ||
      stripTrailingMetadataSections(cleaned),
  );
}

function extractLabeledValue(text: string, labels: string[]) {
  for (const label of labels) {
    const pattern = new RegExp(
      `(?:^|\\n)\\s*(?:[-*•]\\s*)?(?:#{1,6}\\s*)?${label}\\s*[:：]\\s*([^\\n]+)`,
      "iu",
    );
    const match = text.match(pattern);

    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }

  return "";
}

function extractLabeledBlock(text: string, labels: string[]) {
  const stopLabels = [
    "章节标题",
    "标题",
    "章标题",
    "一句话定位",
    "段落情绪曲线",
    "伏笔登记",
    "清理工作",
    "摘要",
    "章节摘要",
    "梗概",
    "写作说明",
    "更新说明",
  ];

  for (const label of labels) {
    const pattern = new RegExp(
      `(?:^|\\n)\\s*(?:[-*•]\\s*)?(?:#{1,6}\\s*)?${label}\\s*[:：]?\\s*`,
      "iu",
    );
    const match = pattern.exec(text);

    if (!match) {
      continue;
    }

    const start = match.index + match[0].length;
    const rest = text.slice(start);
    const stopPattern = new RegExp(
      `\\n\\s*(?:[-*•]\\s*)?(?:#{1,6}\\s*)?(?:${stopLabels.join("|")})\\s*[:：]`,
      "iu",
    );
    const stop = stopPattern.exec(rest);
    const block = rest.slice(0, stop?.index ?? rest.length).trim();

    if (block) {
      return block;
    }
  }

  return "";
}

function looksLikeMetadataOnly(text: string) {
  const labels = text.match(
    /(?:章节标题|一句话定位|段落情绪曲线|伏笔登记|清理工作|章节摘要|写作说明)\s*[:：]/gu,
  );

  return (
    (labels?.length ?? 0) >= 2 &&
    !/(?:正文|章节正文|正文内容|正式正文)\s*[:：]/u.test(text)
  );
}

function extractPayloadFromArtifactUpdates(updates: unknown[]) {
  const payload: ChapterSavePayload = {};

  for (const update of updates) {
    const record = asRecord(update);
    const kind = firstText(record?.kind);
    const operations = Array.isArray(record?.operations)
      ? record.operations
      : [];

    for (const operation of operations) {
      const op = asRecord(operation);
      const field = firstText(op?.field);
      const value = firstText(op?.value, op?.text);

      if (!field || !value) {
        continue;
      }

      if (kind === "chapter" && field === "title") {
        payload.title = normalizeChapterTitle(value) || payload.title;
      } else if (kind === "chapter" && field === "summary") {
        payload.summary = value;
      } else if (
        kind === "scene" &&
        ["context", "richContent", "dialogueScript"].includes(field)
      ) {
        payload.body = cleanChapterBody(value);
      }
    }
  }

  return payload;
}

function mergeChapterSavePayload(
  primary: ChapterSavePayload,
  fallback: ChapterSavePayload,
): ChapterSavePayload {
  return {
    title: primary.title || fallback.title,
    summary: primary.summary || fallback.summary,
    body: primary.body || fallback.body,
  };
}

function parsePatchOperations(patch: ArtifactPatchRecord) {
  try {
    const parsed = JSON.parse(patch.operationsJson) as unknown;

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function extractPayloadFromArtifactPatchRecords(
  patches: ArtifactPatchRecord[],
) {
  return extractPayloadFromArtifactUpdates(
    patches.map((patch) => ({
      kind: patch.kind,
      operations: parsePatchOperations(patch),
    })),
  );
}

function extractChapterSavePayload(rawText: string): ChapterSavePayload {
  const raw = removeJsonFence(rawText);

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const firstOption = Array.isArray(parsed.options)
      ? asRecord(parsed.options[0])
      : null;
    const payloadFromUpdates = extractPayloadFromArtifactUpdates(
      Array.isArray(firstOption?.artifactUpdates)
        ? firstOption.artifactUpdates
        : Array.isArray(parsed.artifactUpdates)
          ? parsed.artifactUpdates
          : [],
    );
    const title = normalizeChapterTitle(
      firstText(
        firstOption?.chapterTitle,
        firstOption?.title,
        parsed.chapterTitle,
        parsed.title,
        payloadFromUpdates.title,
      ),
    );
    const summary = firstText(
      firstOption?.chapterSummary,
      firstOption?.summary,
      parsed.chapterSummary,
      parsed.summary,
      payloadFromUpdates.summary,
    );
    const body = cleanChapterBody(
      firstText(
        firstOption?.chapterBody,
        firstOption?.body,
        firstOption?.draftText,
        parsed.chapterBody,
        parsed.body,
        parsed.draftText,
        payloadFromUpdates.body,
      ),
    );

    return {
      ...(title ? { title } : {}),
      ...(summary ? { summary } : {}),
      ...(body && !looksLikeMetadataOnly(body) ? { body } : {}),
    };
  } catch {
    // Fall back to labelled/raw text parsing below.
  }

  const cleaned = cleanWorldbuildingGeneratedText(raw);
  const title = normalizeChapterTitle(
    extractLabeledValue(cleaned, [
      "章节标题",
      "章标题",
      "标题",
      "chapter title",
    ]) || extractTitleFromMixedDraft(cleaned),
  );
  const summary = extractLabeledValue(cleaned, [
    "章节摘要",
    "摘要",
    "梗概",
    "一句话定位",
  ]);
  const labelledBody = cleanChapterBody(
    extractLabeledBlock(cleaned, ["章节正文", "正文内容", "正式正文", "正文"]),
  );

  if (labelledBody && !looksLikeMetadataOnly(labelledBody)) {
    return {
      ...(title ? { title } : {}),
      ...(summary ? { summary } : {}),
      body: labelledBody,
    };
  }

  if (looksLikeMetadataOnly(cleaned) || /^[{\[]/u.test(cleaned)) {
    return {
      ...(title ? { title } : {}),
      ...(summary ? { summary } : {}),
    };
  }

  return {
    ...(title ? { title } : {}),
    ...(summary ? { summary } : {}),
    ...(cleaned ? { body: cleaned } : {}),
  };
}

function findChapterBodyScene(
  project: ProjectData,
  chapter: ProjectData["chapters"][number],
) {
  const bySceneIds = chapter.sceneIds
    .map((sceneId) => project.scenes.find((scene) => scene.id === sceneId))
    .find(Boolean);

  return (
    bySceneIds ??
    project.scenes.find((scene) => scene.chapterId === chapter.id) ??
    null
  );
}

function ensureChapterBodyScene(
  project: ProjectData,
  chapter: ProjectData["chapters"][number],
  suggestedTitle?: string,
) {
  const existing = findChapterBodyScene(project, chapter);

  if (existing) {
    if (!chapter.sceneIds.includes(existing.id)) {
      chapter.sceneIds.push(existing.id);
    }

    return existing;
  }

  const scene: ProjectData["scenes"][number] = {
    id: createId("scene"),
    title: suggestedTitle || `${chapter.title || "未命名章节"} 正文`,
    chapterId: chapter.id,
    locationId: project.locations[0]?.id ?? "",
    characters: [],
    context: "",
    conflict: "",
    dialogueMode: "guided",
    dialogueScript: "",
    granularity: "chapter",
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
  };

  project.scenes.push(scene);
  chapter.sceneIds.push(scene.id);
  project.narrative.sceneOrder.push(scene.id);

  return scene;
}

function summarizeBodyForCanvas(body: string, maxLength = 180) {
  const normalized = body.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "";
  }

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1).trimEnd()}…`
    : normalized;
}

function syncSceneIntoChapterCanvas(input: {
  chapter?: ProjectData["chapters"][number] | null;
  project: ProjectData;
  scene: ProjectData["scenes"][number];
}) {
  let changed = 0;
  const chapter =
    input.chapter ??
    (input.scene.chapterId
      ? (input.project.chapters.find(
          (candidate) => candidate.id === input.scene.chapterId,
        ) ?? null)
      : null);

  if (chapter) {
    if (input.scene.chapterId !== chapter.id) {
      input.scene.chapterId = chapter.id;
      changed += 1;
    }

    if (!chapter.sceneIds.includes(input.scene.id)) {
      chapter.sceneIds.push(input.scene.id);
      changed += 1;
    }

    if (syncChapterContentFromScenes(input.project, chapter.id)) {
      changed += 1;
    }

    if (!chapter.summary.trim()) {
      const summary = summarizeBodyForCanvas(
        input.scene.context || input.scene.dialogueScript || "",
      );

      if (summary) {
        chapter.summary = summary;
        changed += 1;
      }
    }
  }

  if (!input.project.narrative.sceneOrder.includes(input.scene.id)) {
    input.project.narrative.sceneOrder.push(input.scene.id);
    changed += 1;
  }

  return changed;
}

function syncAppliedScenePatchesIntoChapterCanvas(input: {
  fallbackChapter?: ProjectData["chapters"][number] | null;
  patches: ArtifactPatchRecord[];
  project: ProjectData;
}) {
  let changed = 0;

  for (const patch of input.patches) {
    if (patch.kind !== "scene" || !patch.targetId) {
      continue;
    }

    const scene = input.project.scenes.find(
      (candidate) => candidate.id === patch.targetId,
    );

    if (!scene) {
      continue;
    }

    const chapter =
      (scene.chapterId
        ? (input.project.chapters.find(
            (candidate) => candidate.id === scene.chapterId,
          ) ?? null)
        : null) ??
      input.fallbackChapter ??
      null;

    changed += syncSceneIntoChapterCanvas({
      chapter,
      project: input.project,
      scene,
    });
  }

  return changed;
}

function applyChapterSavePayload(input: {
  chapter: ProjectData["chapters"][number];
  payload: ChapterSavePayload;
  project: ProjectData;
}) {
  let applied = 0;
  let sceneId: string | undefined;

  if (input.payload.title) {
    input.chapter.title = input.payload.title;
    applied += 1;
  }

  if (input.payload.summary) {
    input.chapter.summary = input.payload.summary;
    applied += 1;
  }

  if (input.payload.body) {
    const scene = ensureChapterBodyScene(
      input.project,
      input.chapter,
      input.payload.title || input.chapter.title,
    );
    scene.title = input.payload.title || scene.title || input.chapter.title;
    scene.context = input.payload.body;
    scene.richContent = undefined;
    if (!input.payload.summary && !input.chapter.summary.trim()) {
      input.chapter.summary = summarizeBodyForCanvas(input.payload.body);
      applied += 1;
    }
    applied += syncSceneIntoChapterCanvas({
      chapter: input.chapter,
      project: input.project,
      scene,
    });
    sceneId = scene.id;
    applied += 1;
  }

  return { applied, sceneId };
}

function sanitizeChapterBodyArtifactPatches(
  patches: ArtifactPatchRecord[],
): ArtifactPatchRecord[] {
  return patches
    .map((patch) => {
      if (patch.kind !== "scene") {
        return patch;
      }

      try {
        const operations = JSON.parse(patch.operationsJson) as unknown;

        if (!Array.isArray(operations)) {
          return patch;
        }

        const nextOperations = operations
          .map((operation) => {
            const record = asRecord(operation);
            const field = firstText(record?.field);
            const value = firstText(record?.value, record?.text);

            if (
              !["context", "richContent", "dialogueScript"].includes(field) ||
              !value
            ) {
              return operation;
            }

            const cleanedValue = cleanChapterBody(value);

            if (!cleanedValue || looksLikeMetadataOnly(cleanedValue)) {
              return null;
            }

            if (cleanedValue === value.trim()) {
              return operation;
            }

            if (typeof record?.value === "string") {
              return { ...record, value: cleanedValue };
            }

            return { ...record, text: cleanedValue };
          })
          .filter((operation) => {
            if (operation === null) {
              return false;
            }

            const record = asRecord(operation);
            const field = firstText(record?.field);
            const value = firstText(record?.value, record?.text);

            return !(
              ["context", "richContent", "dialogueScript"].includes(field) &&
              value &&
              looksLikeMetadataOnly(value)
            );
          });

        if (nextOperations.length === operations.length) {
          return patch;
        }

        return {
          ...patch,
          operationsJson: JSON.stringify(nextOperations),
          summary:
            nextOperations.length > 0
              ? patch.summary
              : "Skipped scene body update because generated text only contained chapter metadata.",
        };
      } catch {
        return patch;
      }
    })
    .filter((patch) => {
      if (patch.kind !== "scene") {
        return true;
      }

      try {
        const operations = JSON.parse(patch.operationsJson) as unknown;
        return Array.isArray(operations) && operations.length > 0;
      } catch {
        return true;
      }
    });
}

function cleanStoredNovelAgentResult(
  result: ReturnType<typeof normalizeNovelAgentResult>,
) {
  return {
    id: result.id,
    taskId: result.taskId,
    options: result.options,
    qualityReview: result.qualityReview,
    storyFacts: result.storyFacts,
    continuity: result.continuity,
    reviewMarkdown: result.reviewMarkdown,
    revisionMarkdown: result.revisionMarkdown,
    createdAt: result.createdAt,
  };
}

function buildProjectEditReply(input: {
  applied: number;
  proposed: number;
  rejected: number;
  skipped: number;
}) {
  const lines = [
    input.applied > 0 ? "已按下列卡片更新项目内容。" : "没有直接写入项目档案。",
  ];

  if (input.proposed > 0) {
    lines.push(
      `另有 ${input.proposed} 项因为风险较高或需要确认，已保留为待确认更新。`,
    );
  }

  if (input.rejected > 0) {
    lines.push(`${input.rejected} 项更新已拒绝。`);
  }

  if (input.skipped > 0 && input.applied === 0 && input.proposed === 0) {
    lines.push("没有找到可应用的结构化更新，请指定要修改的档案或字段。");
  }

  return lines.join("\n");
}

function findSceneContext(
  project: ProjectData,
  sceneId: string,
  locationId: string,
) {
  const scene = project.scenes.find((entry) => entry.id === sceneId) ?? null;
  const chapter = scene?.chapterId
    ? (project.chapters.find((entry) => entry.id === scene.chapterId) ?? null)
    : null;
  const location =
    project.locations.find((entry) => entry.id === locationId) ??
    (scene?.locationId
      ? (project.locations.find((entry) => entry.id === scene.locationId) ??
        null)
      : null);
  const attachedCharacters = (scene?.characters ?? [])
    .map((entry) =>
      project.characters.find(
        (character) => character.id === entry.characterId,
      ),
    )
    .filter((entry): entry is ProjectData["characters"][number] =>
      Boolean(entry),
    );
  const sessionMessages =
    project.assistantSessions.find(
      (entry) => entry.scope === "scene" && entry.sceneId === sceneId,
    )?.messages ?? [];

  return {
    attachedCharacters,
    chapter,
    location,
    scene,
    sessionMessages,
  };
}

function sanitizePayloadAssistantMessages(
  messages: WritingAssistantPayload["assistantMessages"],
): AssistantHistoryMessage[] {
  return (messages ?? [])
    .filter(
      (message) =>
        message.role === "assistant" ||
        message.role === "error" ||
        message.role === "user",
    )
    .map((message) => ({
      content: String(message.content ?? "").slice(0, 12_000),
      role: message.role as AssistantHistoryMessage["role"],
    }))
    .filter((message) => message.content.trim())
    .slice(-60);
}

function findProjectSessionMessages(project: ProjectData) {
  return (
    project.assistantSessions.find((entry) => entry.scope === "project")
      ?.messages ?? []
  );
}

function resolveRequestSessionMessages(input: {
  fallbackMessages?: AssistantHistoryMessage[];
  payload: WritingAssistantPayload;
  project: ProjectData;
  sceneMessages?: AssistantHistoryMessage[];
  snowflakeMessages?: AssistantHistoryMessage[];
}) {
  const payloadMessages = sanitizePayloadAssistantMessages(
    input.payload.assistantMessages,
  );

  if (payloadMessages.length > 0) {
    return payloadMessages;
  }

  if (input.payload.scope === "snowflake") {
    return input.snowflakeMessages ?? findProjectSessionMessages(input.project);
  }

  if (input.payload.scope === "scene") {
    return input.sceneMessages ?? [];
  }

  return input.fallbackMessages ?? findProjectSessionMessages(input.project);
}

function buildAssistantHistoryBlock(messages: AssistantHistoryMessage[]) {
  const history = messages
    .filter((message) => message.content.trim())
    .slice(-20)
    .map((message) => {
      const role =
        message.role === "user"
          ? "User"
          : message.role === "assistant"
            ? "Assistant"
            : "System/Error";

      return `${role}: ${message.content.trim().slice(0, 3000)}`;
    })
    .join("\n\n");

  return history ? `<assistant_history>\n${history}\n</assistant_history>` : "";
}

function findSnowflakeSessionMessages(
  project: ProjectData,
  payload: WritingAssistantPayload,
) {
  const prepared = prepareSnowflakeAssistantPrompt({
    project,
    stageId: payload.stageId?.trim(),
    stageOrder: payload.stageOrder,
  });
  const sessionMessages = findProjectSessionMessages(project);

  return {
    sessionMessages,
    stageId: prepared.stage.id,
    stageOrder: prepared.stage.order,
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const stream = wantsEventStream(request);

  try {
    const { projectId } = await context.params;
    const payload = (await request.json()) as WritingAssistantPayload;
    const prompt = payload.prompt?.trim() || "";
    const requestedModel = payload.assistantModel?.trim() || "";
    const requestedProvider = normalizeAssistantProvider(
      payload.assistantProvider?.trim(),
    );
    const sceneId = payload.sceneId?.trim() || "";
    const title = payload.title?.trim() || "";
    const contextText = payload.context?.trim() || "";
    const locationId = payload.locationId?.trim() || "";
    const scope =
      payload.scope === "snowflake"
        ? "snowflake"
        : payload.scope === "scene"
          ? "scene"
          : "project";

    if (!prompt) {
      return NextResponse.json(
        {
          error: "Please enter what you want the assistant to do first.",
        },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    const { attachedCharacters, chapter, location, scene, sessionMessages } =
      findSceneContext(project, sceneId, locationId);
    const projectSessionMessages = findProjectSessionMessages(project);
    const requestSessionMessages = resolveRequestSessionMessages({
      fallbackMessages: projectSessionMessages,
      payload,
      project,
      sceneMessages: sessionMessages,
    });
    const aiSettings = await loadEffectiveAiSettings(storage);
    const autoUpdateProject = aiSettings.autoUpdateProject === true;
    const activeProvider = requestedProvider ?? aiSettings.provider;
    const activeModel = requestedModel || aiSettings.model;
    const activeProfile = aiRuntime.resolveModelProfile(
      activeModel,
      activeProvider,
    );
    const apiKey = aiSettings.apiKey;

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Please configure the current provider API key in settings first.",
        },
        { status: 400 },
      );
    }

    // A selection rewrite is an editor-only transformation. It must run before
    // the project-edit heuristics below: words such as “replace” are expected
    // in this request, but must never turn the result into artifact patches or
    // a project-update confirmation that could be inserted into the document.
    const selectionOperation = selectionRewriteOperation(
      payload.selectionOperation,
    );
    if (selectionOperation) {
      const selectedText = payload.selectedText?.trim() || "";

      if (!selectedText) {
        return NextResponse.json(
          { error: "Please select text before requesting an AI rewrite." },
          { status: 400 },
        );
      }

      const generationInput: GenerateTextInput = {
        apiKey,
        baseUrl: aiSettings.baseUrl,
        capabilities: activeProfile
          ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
          : undefined,
        maxTokens: Math.max(
          aiSettings.maxTokens,
          selectionOperation.startsWith("expand-") ? 2400 : 1200,
        ),
        model: activeModel,
        provider: activeProvider,
        proxyEnabled: aiSettings.proxyEnabled,
        proxyUrl: aiSettings.proxyUrl,
        reasoningEffort: aiSettings.reasoningEffort,
        reasoningProtocol: aiSettings.reasoningProtocol,
        signal: request.signal,
        systemPrompt: [
          "You are a precise Chinese fiction revision engine.",
          "Return only the finished replacement prose for the selected passage.",
          "Never return explanations, headings, Markdown, quotes, JSON, project-update summaries, or instructions.",
          "Never create, modify, summarize, or mention project records, characters, chapters, scenes, timelines, or worldbuilding outside the passage itself.",
          "Preserve the source language and write real UTF-8 Chinese characters when the source is Chinese.",
          "When revising fiction, do not turn a clue into a chain of explanation and confirmation: preserve or strengthen only the visible effect on action, relationship, risk, or an unresolved cost. Keep dialogue anchored in each speaker's immediate interest, fear, or misunderstanding instead of making characters jointly summarize a theme. Do not invent conflicts, facts, or events merely to make prose seem less formulaic.",
        ].join(" "),
        temperature: Math.min(aiSettings.temperature, 0.75),
        timeoutMs: assistantTimeoutMs(
          aiSettings.streamIdleTimeoutMs,
          STANDARD_ASSISTANT_TIMEOUT_MS,
        ),
        userPrompt: [
          `Operation: ${WRITING_SELECTION_AI_ACTIONS[selectionOperation].instruction}`,
          contextText
            ? `Document context (reference only; do not rewrite it):\n${contextText}`
            : "",
          `Selected passage to transform:\n${selectedText}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
      };

      if (stream) {
        return streamAssistantGeneration(generationInput, {
          headers: { "X-Kami-Selection-Rewrite": "1" },
        });
      }

      const result = await aiRuntime.generateText(generationInput);
      return NextResponse.json({
        capabilities: result.capabilities,
        model: result.model,
        provider: result.provider,
        reply: result.text.trim(),
        selectionRewrite: true,
      });
    }

    const pendingCharacterNames = extractPendingCharacterNamesFromHistory(
      requestSessionMessages,
    );

    if (
      pendingCharacterNames.length > 0 &&
      isCharacterCanonConfirmationPrompt(prompt)
    ) {
      const existingNames = new Set(
        project.characters.map((character) =>
          normalizeCanonName(character.name),
        ),
      );
      const namesToCreate = pendingCharacterNames.filter(
        (name) => !existingNames.has(normalizeCanonName(name)),
      );
      let generatedDossiers = new Map<string, PendingCharacterDossier>();

      if (namesToCreate.length > 0) {
        try {
          const dossierResult = await aiRuntime.generateText({
            apiKey,
            baseUrl: aiSettings.baseUrl,
            capabilities: activeProfile
              ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
              : undefined,
            maxTokens: Math.max(aiSettings.maxTokens, 3500),
            model: activeModel,
            provider: activeProvider,
            proxyEnabled: aiSettings.proxyEnabled,
            proxyUrl: aiSettings.proxyUrl,
            reasoningEffort: aiSettings.reasoningEffort,
            reasoningProtocol: aiSettings.reasoningProtocol,
            signal: request.signal,
            systemPrompt: [
              "You create concise but usable fiction character dossiers.",
              "Return only valid JSON.",
              "All Chinese field values must be UTF-8 Chinese text.",
            ].join(" "),
            temperature: Math.min(aiSettings.temperature, 0.7),
            timeoutMs: assistantTimeoutMs(
              aiSettings.streamIdleTimeoutMs,
              STANDARD_ASSISTANT_TIMEOUT_MS,
            ),
            userPrompt: [
              "为用户确认新增的角色生成角色档案。只返回 JSON 数组，不要 Markdown。",
              `角色名称：${namesToCreate.join("、")}`,
              `项目：${project.name}`,
              `类型：${project.genre || "未指定"}`,
              `世界观概述：${project.worldbuilding.overview || project.description || "未指定"}`,
              `现有角色：${collectAllowedCharacterNames(project).join("、") || "暂无"}`,
              "每个对象必须包含 name, appearance, personality, backstory, motivation, behaviorPatterns, promptTemplate。",
              "behaviorPatterns 必须是 3-6 条中文字符串，用来推理该角色在冲突中的行动方向。",
              "不要生成未列出的其他角色。",
            ].join("\n"),
          });
          generatedDossiers = parsePendingCharacterDossiers(
            dossierResult.text,
            namesToCreate,
          );
        } catch {
          generatedDossiers = new Map();
        }
      }
      const addedCharacters = namesToCreate.map((name) =>
        createCharacterFromPendingName(
          name,
          generatedDossiers.get(normalizeCanonName(name)),
        ),
      );

      if (addedCharacters.length > 0 && autoUpdateProject) {
        project.characters.unshift(...addedCharacters);
        project.modifiedAt = new Date().toISOString();
        await storage.saveProject(project);
      }

      const reply = [
        addedCharacters.length > 0 && autoUpdateProject
          ? `已先把 ${addedCharacters.map((character) => character.name).join("、")} 添加到角色档案。`
          : addedCharacters.length > 0
            ? "自动更新项目内容已关闭，本次生成的角色档案仅保留在对话中，未写入角色档案。"
            : "这些角色已经存在于当前角色档案中。",
        "现在它们已进入角色白名单。请再次发送“重新生成并保存该章节”，我会基于已登记角色重新生成正文并写入章节；后续也可以让我继续补全这些角色的外观、行为模式、关系和时间线。",
      ].join("\n");

      if (stream) {
        return streamAssistantReply({
          model: activeModel,
          projectUpdated: addedCharacters.length > 0 && autoUpdateProject,
          provider: activeProvider,
          text: reply,
        });
      }

      return NextResponse.json({
        model: activeModel,
        projectUpdated: addedCharacters.length > 0 && autoUpdateProject,
        provider: activeProvider,
        reply,
      });
    }

    if (isDirectProjectEditPrompt(prompt)) {
      const wantsChapterBodySave = isChapterBodySavePrompt(prompt);
      const initialChapterCount = project.chapters.length;
      const targetChapter = wantsChapterBodySave
        ? autoUpdateProject
          ? ensureChapterTargetForSave(project, prompt, chapter)
          : resolveChapterTarget(project, prompt, chapter)
        : resolveChapterTarget(project, prompt, chapter);
      const createdPlaceholderChapterCount = Math.max(
        0,
        project.chapters.length - initialChapterCount,
      );
      const targetChapterScene = targetChapter
        ? findChapterBodyScene(project, targetChapter)
        : null;
      const shouldSaveChapterBody =
        wantsChapterBodySave && Boolean(targetChapter);
      const taskInput = buildNovelAgentTaskInput(project, {
        assistantModel: activeModel,
        assistantProvider: activeProvider,
        chapterId: targetChapter?.id,
        currentDraft: contextText || payload.richContent || "",
        optionCount: 1,
        prompt: directProjectEditPrompt(
          [
            buildCharacterCanonBlock(project),
            buildAssistantHistoryBlock(requestSessionMessages),
            targetChapter
              ? `<resolved_target kind="chapter" id="${targetChapter.id}" title="${targetChapter.title}"${targetChapterScene ? ` sceneId="${targetChapterScene.id}" sceneTitle="${targetChapterScene.title}"` : ""} />`
              : "",
            shouldSaveChapterBody
              ? [
                  "The user wants this saved as chapter content. Generate complete chapter prose in draftText/body. Metadata must stay separate from prose.",
                  chapterWordCountInstruction(
                    aiSettings.chapterWordCountMinimum,
                    aiSettings.chapterWordCountMaximum,
                  ),
                ].join("\n")
              : "",
            "",
            shouldSaveChapterBody && targetChapter
              ? `${prompt}\n\n${buildChapterVariationBrief({
                  chapters: project.chapters,
                  chapterControls: project.chapterControlCards,
                  currentChapterId: targetChapter.id,
                })}\n\n${buildChapterGenerationCraftBrief()}`
              : prompt,
          ]
            .filter(Boolean)
            .join("\n"),
        ),
        sceneId,
        // Saving a complete manuscript is generation, not summarization. This
        // keeps the legacy writing-assistant entry point on the same chapter
        // skill and continuity-aware context bundle as the novel-agent route.
        taskType: shouldSaveChapterBody
          ? "generate-chapter"
          : "summarize-draft",
      });
      const promptBundle = prepareNovelAgentPrompt(project, taskInput);
      const generationInput: GenerateTextInput = {
        apiKey,
        baseUrl: aiSettings.baseUrl,
        capabilities: activeProfile
          ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
          : undefined,
        maxTokens: shouldSaveChapterBody
          ? chapterGenerationMaxTokens({
              maxTokens: aiSettings.maxTokens,
              targetWordCount: aiSettings.chapterWordCountMaximum,
            })
          : Math.max(aiSettings.maxTokens, 6000),
        model: activeModel,
        provider: activeProvider,
        proxyEnabled: aiSettings.proxyEnabled,
        proxyUrl: aiSettings.proxyUrl,
        reasoningEffort: aiSettings.reasoningEffort,
        reasoningProtocol: aiSettings.reasoningProtocol,
        signal: request.signal,
        systemPrompt: promptBundle.system,
        temperature: Math.min(aiSettings.temperature, 0.6),
        timeoutMs: shouldSaveChapterBody
          ? assistantTimeoutMs(
              aiSettings.streamIdleTimeoutMs,
              LONG_FORM_ASSISTANT_TIMEOUT_MS,
            )
          : assistantTimeoutMs(
              aiSettings.streamIdleTimeoutMs,
              STANDARD_ASSISTANT_TIMEOUT_MS,
            ),
        userPrompt: promptBundle.user,
      };
      const generated = await aiRuntime.generateText(generationInput);
      let generatedText = generated.text;
      const taskId = createId("novel_task");
      const createdAt = new Date().toISOString();
      const taskRecord: NovelAgentTaskRecord = {
        id: taskId,
        type: taskInput.taskType,
        sceneId: taskInput.sceneId,
        chapterId: taskInput.chapterId,
        selectedText: taskInput.selection?.text,
        prompt,
        contextManifest: promptBundle.contextManifest,
        modelProvider: generated.provider,
        modelId: generated.model,
        createdAt,
      };
      let normalizedResult = normalizeNovelAgentResult(generatedText, taskId);
      let chapterSavePayload = shouldSaveChapterBody
        ? mergeChapterSavePayload(
            extractChapterSavePayload(generatedText),
            extractPayloadFromArtifactPatchRecords(
              normalizedResult.artifactPatches,
            ),
          )
        : {};
      if (shouldSaveChapterBody && chapterSavePayload.body?.trim()) {
        // Legacy assistant responses may put prose in body or a chapter patch.
        // Gate the exact payload that will be saved, not its JSON envelope.
        const parseLengthCandidate = (text: string) => {
          const normalized = normalizeNovelAgentResult(text, taskId);
          const payload = mergeChapterSavePayload(
            extractChapterSavePayload(text),
            extractPayloadFromArtifactPatchRecords(normalized.artifactPatches),
          );
          return {
            text,
            normalized,
            payload,
            options: [
              {
                title: payload.title || targetChapter?.title || "未命名章节",
                draftText: payload.body,
              },
            ],
          };
        };
        const checked = await enforceChapterWordCount({
          result: parseLengthCandidate(generatedText),
          minimum: aiSettings.chapterWordCountMinimum,
          maximum: aiSettings.chapterWordCountMaximum,
          revise: async (draftText, repairRequest) => {
            const repairTask = buildNovelAgentTaskInput(project, {
              chapterId: taskInput.chapterId,
              currentDraft: draftText,
              optionCount: 1,
              prompt: `${taskInput.userPrompt}\n\n${repairRequest}`,
              sceneId: taskInput.sceneId,
              taskType: "generate-chapter",
            });
            const repairPrompt = prepareNovelAgentPrompt(project, repairTask);
            const repaired = await aiRuntime.generateText({
              ...generationInput,
              systemPrompt: repairPrompt.system,
              userPrompt: repairPrompt.user,
            });
            return parseLengthCandidate(repaired.text);
          },
        });
        generatedText = checked.text;
        normalizedResult = checked.normalized;
        chapterSavePayload = checked.payload;
      }
      if (
        shouldSaveChapterBody &&
        chapterSavePayload.body?.trim()
      ) {
        const reviewChapterQuality = async (
          draftText: string,
          phase: "initial" | "final",
        ) => {
          const proseAnalysis = analyzeChapterProseQuality({
            chapters: project.chapters,
            chapterControls: project.chapterControlCards,
            currentChapterId: taskInput.chapterId ?? "",
            currentContent: draftText,
          });
          const qualityTaskInput = buildNovelAgentTaskInput(project, {
            assistantModel: activeModel,
            assistantProvider: activeProvider,
            chapterId: taskInput.chapterId,
            currentDraft: draftText,
            optionCount: 1,
            plotTreeActId: taskInput.plotTreeActId,
            prompt: buildChapterQualityReviewRequest({
              deterministicEvidence:
                formatChapterProseQualityEvidence(proseAnalysis),
              phase,
              originalRequest: taskInput.userPrompt,
            }),
            sceneId: taskInput.sceneId,
            taskType: "review-draft",
          });
          const qualityPrompt = prepareNovelAgentPrompt(
            project,
            qualityTaskInput,
          );
          const qualityGenerated = await aiRuntime.generateText({
            ...generationInput,
            maxTokens: chapterQualityReviewMaxTokens(aiSettings.maxTokens),
            systemPrompt: qualityPrompt.system,
            temperature: Math.min(aiSettings.temperature, 0.35),
            userPrompt: qualityPrompt.user,
          });

          return normalizeNovelAgentResult(
            qualityGenerated.text,
            `${taskId}_quality_${phase}`,
          ).qualityReview;
        };
        const initialReview = await reviewChapterQuality(
          chapterSavePayload.body,
          "initial",
        ).catch(() => undefined);
        normalizedResult = {
          ...normalizedResult,
          qualityReview: initialReview ?? normalizedResult.qualityReview,
        };

        if (needsChapterQualityRepair(initialReview)) {
          const revisionTaskInput = buildNovelAgentTaskInput(project, {
            assistantModel: activeModel,
            assistantProvider: activeProvider,
            chapterId: taskInput.chapterId,
            currentDraft: chapterSavePayload.body,
            optionCount: 1,
            plotTreeActId: taskInput.plotTreeActId,
            prompt: buildChapterQualityRevisionRequest({
              originalRequest: taskInput.userPrompt,
              review: initialReview!,
            }),
            sceneId: taskInput.sceneId,
            taskType: "revise-draft",
          });
          const revisionPrompt = prepareNovelAgentPrompt(
            project,
            revisionTaskInput,
          );
          const revisionGenerated = await aiRuntime
            .generateText({
              ...generationInput,
              systemPrompt: revisionPrompt.system,
              temperature: Math.min(aiSettings.temperature, 0.55),
              userPrompt: revisionPrompt.user,
            })
            .catch(() => null);

          if (revisionGenerated) {
            const revisionResult = normalizeNovelAgentResult(
              revisionGenerated.text,
              `${taskId}_quality_revision`,
            );
            const revisedPayload = mergeChapterSavePayload(
              extractChapterSavePayload(revisionGenerated.text),
              extractPayloadFromArtifactPatchRecords(
                revisionResult.artifactPatches,
              ),
            );

            if (revisedPayload.body?.trim()) {
              const finalReview = await reviewChapterQuality(
                revisedPayload.body,
                "final",
              ).catch(() => undefined);
              if (
                shouldAdoptChapterQualityRevision(initialReview, finalReview, {
                  draftText: revisedPayload.body,
                  minimum: aiSettings.chapterWordCountMinimum,
                  maximum: aiSettings.chapterWordCountMaximum,
                })
              ) {
                generatedText = revisionGenerated.text;
                chapterSavePayload = revisedPayload;
                normalizedResult = {
                  ...revisionResult,
                  qualityReview: finalReview,
                };
              }
            }
          }
        }
      }
      const hasCompleteChapterBody = Boolean(chapterSavePayload.body?.trim());

      if (!autoUpdateProject) {
        const generatedReply =
          chapterSavePayload.body?.trim() ||
          normalizedResult.revisionMarkdown?.trim() ||
          generatedText.trim();
        const reply = [
          "自动更新项目内容已关闭，本次生成仅保留在对话中，未写入项目档案。",
          shouldSaveChapterBody && !hasCompleteChapterBody
            ? "同时未识别到可安全保存的完整章节正文。"
            : "如需自动写入，请在「设置 → 写作 → 生成参数」开启“自动更新项目内容”。",
          generatedReply,
        ]
          .filter(Boolean)
          .join("\n\n");

        project.novelAgentTasks.push(taskRecord);
        project.novelAgentResults.push(
          cleanStoredNovelAgentResult(normalizedResult),
        );
        project.modifiedAt = new Date().toISOString();
        await storage.saveProject(project);

        if (stream) {
          return streamAssistantReply({
            capabilities: generated.capabilities,
            model: generated.model,
            projectUpdated: false,
            provider: generated.provider,
            taskId,
            text: reply,
          });
        }

        return NextResponse.json({
          capabilities: generated.capabilities,
          model: generated.model,
          projectUpdated: false,
          provider: generated.provider,
          reply,
          taskId,
        });
      }
      const characterCanonValidation =
        shouldSaveChapterBody && hasCompleteChapterBody
          ? validateChapterCharacterCanon(
              project,
              [
                chapterSavePayload.title,
                chapterSavePayload.summary,
                chapterSavePayload.body,
              ]
                .filter(Boolean)
                .join("\n\n"),
            )
          : {
              allowedNames: collectAllowedCharacterNames(project),
              invalidNames: [],
            };

      if (characterCanonValidation.invalidNames.length > 0) {
        const reply = buildCharacterCanonBlockedReply(characterCanonValidation);

        if (stream) {
          return streamAssistantReply({
            capabilities: generated.capabilities,
            model: generated.model,
            projectUpdated: false,
            provider: generated.provider,
            text: reply,
          });
        }

        return NextResponse.json({
          capabilities: generated.capabilities,
          model: generated.model,
          projectUpdated: false,
          provider: generated.provider,
          reply,
        });
      }
      const initialFallbackPatch =
        normalizedResult.artifactPatches.length === 0 && !shouldSaveChapterBody
          ? isWorldbuildingEditPrompt(prompt)
            ? createFallbackWorldbuildingPatch({
                generatedText: generated.text,
                prompt,
                taskId,
              })
            : isSceneEditPrompt(prompt)
              ? createFallbackScenePatch({
                  generatedText: generated.text,
                  prompt,
                  sceneId: sceneId || scene?.id,
                  taskId,
                })
              : isChapterEditPrompt(prompt)
                ? createFallbackChapterPatch({
                    chapterId: targetChapter?.id,
                    generatedText: generated.text,
                    taskId,
                  })
                : null
          : null;
      const rawArtifactPatches = initialFallbackPatch
        ? [...normalizedResult.artifactPatches, initialFallbackPatch]
        : normalizedResult.artifactPatches;
      const artifactPatches = shouldSaveChapterBody
        ? sanitizeChapterBodyArtifactPatches(rawArtifactPatches)
        : rawArtifactPatches;
      let patchApplication = applyArtifactPatches(project, artifactPatches, {
        allowHighRisk: true,
      });
      let updatedPatches = patchApplication.updatedPatches;
      let canvasSyncCount = syncAppliedScenePatchesIntoChapterCanvas({
        fallbackChapter: targetChapter,
        patches: patchApplication.applied,
        project,
      });

      if (
        patchApplication.applied.length === 0 &&
        !initialFallbackPatch &&
        !shouldSaveChapterBody &&
        (isWorldbuildingEditPrompt(prompt) ||
          isSceneEditPrompt(prompt) ||
          isChapterEditPrompt(prompt))
      ) {
        const fallbackPatch = isWorldbuildingEditPrompt(prompt)
          ? createFallbackWorldbuildingPatch({
              generatedText: generated.text,
              prompt,
              taskId,
            })
          : isSceneEditPrompt(prompt)
            ? createFallbackScenePatch({
                generatedText: generated.text,
                prompt,
                sceneId: sceneId || scene?.id,
                taskId,
              })
            : createFallbackChapterPatch({
                chapterId: targetChapter?.id,
                generatedText: generated.text,
                taskId,
              });

        if (fallbackPatch) {
          const fallbackApplication = applyArtifactPatches(
            project,
            [fallbackPatch],
            {
              allowHighRisk: true,
            },
          );
          patchApplication = {
            applied: [
              ...patchApplication.applied,
              ...fallbackApplication.applied,
            ],
            proposed: [
              ...patchApplication.proposed,
              ...fallbackApplication.proposed,
            ],
            rejected: [
              ...patchApplication.rejected,
              ...fallbackApplication.rejected,
            ],
            skipped: [
              ...patchApplication.skipped,
              ...fallbackApplication.skipped,
            ],
            updatedPatches: [
              ...patchApplication.updatedPatches,
              ...fallbackApplication.updatedPatches,
            ],
          };
          updatedPatches = patchApplication.updatedPatches;
          canvasSyncCount += syncAppliedScenePatchesIntoChapterCanvas({
            fallbackChapter: targetChapter,
            patches: fallbackApplication.applied,
            project,
          });
        }
      }
      const chapterSaveApplication =
        shouldSaveChapterBody && targetChapter
          ? applyChapterSavePayload({
              chapter: targetChapter,
              payload: chapterSavePayload,
              project,
            })
          : { applied: 0, sceneId: undefined };
      const appliedCount =
        patchApplication.applied.length +
        chapterSaveApplication.applied +
        canvasSyncCount;
      const proposedArtifactPatches =
        patchApplication.proposed.map(patchWithUi);
      const appliedUpdates = patchApplication.applied.map(appliedPatchWithUi);

      if (chapterSaveApplication.applied > 0 && targetChapter) {
        appliedUpdates.push({
          id: `writing-assistant-applied-chapter-${targetChapter.id}-${taskId}`,
          label: `正文已写入《${targetChapter.title || "未命名章节"}》`,
          status: "applied",
          summary: chapterSaveApplication.sceneId
            ? `已保存到场景 ${chapterSaveApplication.sceneId}。`
            : "已保存章节正文。",
        });
      }

      if (canvasSyncCount > 0) {
        appliedUpdates.push({
          id: `writing-assistant-applied-canvas-${taskId}`,
          label: "篇章画布已同步",
          status: "applied",
          summary: `已同步 ${canvasSyncCount} 处场景关联。`,
        });
      }
      const replyLines = [
        buildProjectEditReply({
          applied: appliedCount,
          proposed: patchApplication.proposed.length,
          rejected: patchApplication.rejected.length,
          skipped: patchApplication.skipped.length,
        }),
      ];

      if (chapterSaveApplication.applied > 0 && targetChapter) {
        replyLines.push(
          `章节已更新：${targetChapter.title || "未命名章节"}${
            chapterSaveApplication.sceneId
              ? `；正文已写入场景 ${chapterSaveApplication.sceneId}`
              : ""
          }。`,
        );
      } else if (canvasSyncCount > 0) {
        replyLines.push("篇章画布关联已同步。");
      } else if (shouldSaveChapterBody) {
        replyLines.push(
          "没有检测到可保存的完整章节正文（需要 draftText/body、明确的“正文”块或可用场景正文补丁），为避免把标题、摘要或说明误写入章节，因此未更新正文。",
        );
      }

      const reply = replyLines.filter(Boolean).join("\n");

      if (appliedCount === 0 && createdPlaceholderChapterCount > 0) {
        project.chapters.splice(
          initialChapterCount,
          createdPlaceholderChapterCount,
        );
      }

      project.novelAgentTasks.push(taskRecord);
      project.novelAgentResults.push(
        cleanStoredNovelAgentResult(normalizedResult),
      );
      project.artifactPatchHistory.push(...updatedPatches);
      project.modifiedAt = new Date().toISOString();
      await storage.saveProject(project);

      if (stream) {
        return streamAssistantReply({
          appliedUpdates,
          artifactPatches: proposedArtifactPatches,
          capabilities: generated.capabilities,
          model: generated.model,
          projectUpdated: appliedCount > 0,
          provider: generated.provider,
          taskId,
          text: reply,
        });
      }

      return NextResponse.json({
        appliedUpdates,
        artifactPatches: proposedArtifactPatches,
        capabilities: generated.capabilities,
        model: generated.model,
        projectUpdated: appliedCount > 0,
        provider: generated.provider,
        taskId,
        reply,
      });
    }

    if (scope === "snowflake") {
      const {
        sessionMessages: snowflakeSessionMessages,
        stageId,
        stageOrder,
      } = findSnowflakeSessionMessages(project, payload);
      const scopedSessionMessages = resolveRequestSessionMessages({
        fallbackMessages: requestSessionMessages,
        payload,
        project,
        snowflakeMessages: snowflakeSessionMessages,
      });
      const preparedPrompt = prepareSnowflakeAssistantPrompt({
        project,
        prompt,
        sessionMessages: scopedSessionMessages,
        stageId,
        stageOrder,
      });
      const generationInput: GenerateTextInput = {
        apiKey,
        baseUrl: aiSettings.baseUrl,
        capabilities: activeProfile
          ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
          : undefined,
        maxTokens: Math.max(aiSettings.maxTokens, 2500),
        model: activeModel,
        provider: activeProvider,
        proxyEnabled: aiSettings.proxyEnabled,
        proxyUrl: aiSettings.proxyUrl,
        reasoningEffort: aiSettings.reasoningEffort,
        reasoningProtocol: aiSettings.reasoningProtocol,
        signal: request.signal,
        systemPrompt: preparedPrompt.systemPrompt,
        temperature: Math.min(aiSettings.temperature, 0.9),
        timeoutMs: assistantTimeoutMs(
          aiSettings.streamIdleTimeoutMs,
          SNOWFLAKE_ASSISTANT_TIMEOUT_MS,
        ),
        userPrompt: preparedPrompt.userPrompt,
      };

      if (stream) {
        return streamAssistantGeneration(generationInput);
      }

      const result = await aiRuntime.generateText(generationInput);

      return NextResponse.json({
        capabilities: result.capabilities,
        model: result.model,
        provider: result.provider,
        reply: result.text.trim(),
      });
    }

    const preparedPrompt = prepareWritingAssistantPrompt({
      attachedCharacters,
      chapter,
      contextText,
      location,
      project,
      prompt,
      scene,
      sessionMessages: requestSessionMessages,
      skillId: payload.skillId?.trim(),
      title: title || scene?.title || "Untitled scene",
    });
    const assistantHistoryContext = buildAssistantHistoryBlock(
      requestSessionMessages,
    );
    const firecrawlContext = shouldUseFirecrawl({
      prompt,
      skillId: payload.skillId?.trim(),
    })
      ? `\n\n${buildFirecrawlResultsBlock(
          await searchWithFirecrawl({
            limit: 5,
            query: prompt,
            signal: request.signal,
          }),
        )}`
      : "";

    const generationInput: GenerateTextInput = {
      apiKey,
      baseUrl: aiSettings.baseUrl,
      capabilities: activeProfile
        ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
        : undefined,
      maxTokens: Math.max(
        aiSettings.maxTokens,
        preparedPrompt.skill?.id === "summarize-scene" ||
          preparedPrompt.skill?.id === "outline-scene"
          ? 1800
          : 6000,
      ),
      model: activeModel,
      provider: activeProvider,
      proxyEnabled: aiSettings.proxyEnabled,
      proxyUrl: aiSettings.proxyUrl,
      reasoningEffort: aiSettings.reasoningEffort,
      reasoningProtocol: aiSettings.reasoningProtocol,
      signal: request.signal,
      systemPrompt: systemPrompt(),
      temperature: Math.min(aiSettings.temperature, 0.9),
      timeoutMs: assistantTimeoutMs(
        aiSettings.streamIdleTimeoutMs,
        STANDARD_ASSISTANT_TIMEOUT_MS,
      ),
      userPrompt: `${preparedPrompt.userPrompt}${
        assistantHistoryContext ? `\n\n${assistantHistoryContext}` : ""
      }${firecrawlContext}`,
    };

    if (stream) {
      return streamAssistantGeneration(generationInput, {
        async onComplete(result) {
          if (!preparedPrompt.skill) {
            return;
          }

          appendSkillExecutionRecord(project, {
            model: result.model,
            output: result.text,
            prompt: preparedPrompt.prompt,
            provider: result.provider,
            sceneId: sceneId || scene?.id || createId("scene"),
            skillId: preparedPrompt.skill.id,
            title: title || scene?.title || "Untitled scene",
            toolRuns: preparedPrompt.toolRuns,
          });
          project.modifiedAt = new Date().toISOString();
          await storage.saveProject(project);
        },
      });
    }

    const result = await aiRuntime.generateText(generationInput);

    if (preparedPrompt.skill) {
      appendSkillExecutionRecord(project, {
        model: result.model,
        output: result.text,
        prompt: preparedPrompt.prompt,
        provider: result.provider,
        sceneId: sceneId || scene?.id || createId("scene"),
        skillId: preparedPrompt.skill.id,
        title: title || scene?.title || "Untitled scene",
        toolRuns: preparedPrompt.toolRuns,
      });
      project.modifiedAt = new Date().toISOString();
      await storage.saveProject(project);
    }

    return NextResponse.json({
      capabilities: result.capabilities,
      model: result.model,
      provider: result.provider,
      reply: result.text.trim(),
    });
  } catch (error) {
    if (stream) {
      return streamAssistantError(
        error instanceof Error ? error.message : "AI assistant is unavailable.",
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "AI assistant is unavailable.",
      },
      { status: 500 },
    );
  }
}
