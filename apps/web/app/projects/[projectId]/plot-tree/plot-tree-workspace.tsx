"use client";

import {
  CheckIcon,
  CheckCircledIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  Cross1Icon,
  DotFilledIcon,
  LightningBoltIcon,
  LockClosedIcon,
  MixerHorizontalIcon,
  Pencil1Icon,
  PlusIcon,
  ReloadIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import { Select } from "radix-ui";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

import { getPlotTreeStoryProgress } from "@kaminoval/domain";
import type {
  ArtifactPatchRecord,
  ChapterGenerationRecord,
  NovelAgentQualityReview,
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
  NovelAgentOptionRecord,
  PlotTreeAct,
  PlotTreeBeat,
  PlotTreeData,
  PlotTreeStoryContract,
  ProjectData,
} from "@kaminoval/domain";
import type { GenreCapabilityPackInfo } from "@kaminoval/skills";
import { SectionLabel } from "@kaminoval/ui";

import { Button } from "@/components/ui/button";
import { SettingsSelect } from "@/components/ui/settings-controls";
import { TagsInputNoEdit } from "@/components/ui/tags-input-no-edit";
import {
  dispatchAssistantSidebarEvent,
  dispatchAssistantTraceEvent,
} from "@/lib/assistant-sidebar";
import { selectGenreCapabilityPacks } from "@/lib/genre-capability-selection";
import { getPlotTreeContinuityHealth } from "@/lib/plot-tree-continuity-health";
import { hasConfirmedPlotTreeOutline } from "@/lib/plot-tree-outline-confirmation";
import { isOutlineQualityReviewRequest } from "@/lib/novel-agent/context";
import { analyzeActNarrativeRhythm } from "@/lib/chapter-prose-quality";
import {
  openingRecommendationGenreTags,
  openingRecommendationHistory,
} from "@/lib/plot-tree-opening-history";
import { buildOpeningSuggestionPrompt } from "@/lib/plot-tree-opening-prompt";
import {
  PLOT_TREE_WORLD_UPDATE_TASK_MARKER,
  isPlotTreeWorldUpdateTask,
} from "@/lib/plot-tree-world-update";
import {
  selectActProseGenerationTargetIds,
  shouldConfirmActProseRegeneration,
} from "@/lib/plot-tree-prose-regeneration";
import { KamiNovalConfirmDialog } from "../../../kaminoval-confirm-dialog";
import { useNovelAgent } from "../scenes/use-novel-agent";

type ChapterGenerationTarget = {
  chapterId: string;
  chapterNumber: number;
  sceneId: string;
};
type ChapterProseGenerationProgress = {
  completed: number;
  currentChapterNumber?: number;
  error?: string;
  stage?:
    | "complete"
    | "generating"
    | "preparing"
    | "reviewing"
    | "revising"
    | "saving";
  status: "complete" | "failed" | "idle" | "running";
  statusMessage?: string;
  total: number;
  updatedAt?: string;
};
type ActionResult = {
  actId?: string;
  beats?: PlotTreeBeat[];
  chapters?: ChapterGenerationTarget[];
  content?: string;
  error?: string;
  revisedAct?: Pick<
    PlotTreeAct,
    "chapterEnd" | "chapterStart" | "summary" | "title"
  >;
  saved?: boolean;
  summary?: string;
};
type PlotTreeAction = (formData: FormData) => Promise<ActionResult>;
type PlotTreeProject = Pick<
  ProjectData,
  | "id"
  | "name"
  | "description"
  | "genre"
  | "worldbuilding"
  | "characters"
  | "locations"
  | "chapters"
  | "plotTree"
  | "novelAgentTasks"
  | "novelAgentResults"
  | "chapterGenerationRecords"
  | "artifactPatchHistory"
  | "chapterControlCards"
  | "narrativeThreads"
  | "currentStateEntries"
  | "storySystem"
  | "status"
>;
type QualityReportItem = {
  criteria: string[];
  label: string;
  score: number;
  text: string;
  findings: string[];
  recommendations: string[];
};
type QualityInspection =
  | { status: "idle" }
  | { status: "running" }
  | { message: string; status: "error" }
  | {
      completedAt: number;
      items: QualityReportItem[];
      overallSummary: string;
      status: "complete";
    };
type WorldUpdateStatus = "complete" | "idle" | "none" | "ready" | "running";
type SelectedDirection = Pick<
  NovelAgentOptionRecord,
  | "beats"
  | "chapterCount"
  | "id"
  | "longLineChanges"
  | "title"
  | "summary"
  | "trajectory"
> & { taskId?: string };
type DeleteTarget =
  | { actId: string; description: string; kind: "act"; title: string }
  | { description: string; kind: "volume"; title: string; volumeId: string };

const STARTER_GENRE_OPTIONS = [
  "玄幻",
  "仙侠",
  "都市",
  "科幻",
  "悬疑",
  "历史",
  "言情",
  "奇幻",
  "武侠",
  "推理",
  "末世",
  "校园",
  "军事",
  "游戏",
  "职场",
  "轻小说",
];
const STARTER_OPENING_OPTIONS = [
  "悬念钩子",
  "危机开场",
  "人物登场",
  "异常事件",
  "倒叙切入",
  "世界观展示",
];
const STRUCTURAL_BEAT_CATEGORIES = [
  "建置",
  "触发",
  "冲突",
  "转折",
  "高潮",
  "收束",
] as const;
const selectedActStorageKey = (projectId: string) =>
  `kaminoval:plot-tree:selected-act:${projectId}`;
const proseGenerationIntentStorageKey = (projectId: string, actId: string) =>
  `kaminoval:plot-tree:prose-generation:${projectId}:${actId}`;
const PROSE_GENERATION_INTENT_GRACE_MS = 20_000;
const isGeneratedActProgressThread = (threadId: string) =>
  threadId.startsWith("plot_tree_act_thread_");

type ProseGenerationIntent = {
  completed: number;
  startedAt: number;
  total: number;
};

function chapterGenerationRecordStatus(record: ChapterGenerationRecord) {
  if (record.status === "running") return "生成中";
  if (record.status === "failed") return "未保存";
  return record.parseMode === "raw-fallback" ? "已按正文降级保存" : "已保存";
}

function readRememberedActId(projectId: string) {
  if (typeof window === "undefined") return "";
  try {
    return (
      window.sessionStorage.getItem(selectedActStorageKey(projectId)) ?? ""
    );
  } catch {
    return "";
  }
}

function rememberActId(projectId: string, actId: string) {
  if (typeof window === "undefined") return;
  try {
    const key = selectedActStorageKey(projectId);
    if (actId) window.sessionStorage.setItem(key, actId);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Session storage is a convenience only; unavailable browser storage must
    // never prevent outline editing.
  }
}

function readProseGenerationIntent(projectId: string, actId: string) {
  if (typeof window === "undefined") return null;
  try {
    const value = window.sessionStorage.getItem(
      proseGenerationIntentStorageKey(projectId, actId),
    );
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<ProseGenerationIntent>;
    const startedAt = parsed.startedAt;
    const completed = parsed.completed;
    const total = parsed.total;
    if (
      typeof startedAt !== "number" ||
      typeof completed !== "number" ||
      typeof total !== "number" ||
      !Number.isFinite(startedAt) ||
      !Number.isFinite(completed) ||
      !Number.isFinite(total)
    )
      return null;
    return {
      completed: Math.max(0, Math.floor(completed)),
      startedAt,
      total: Math.max(0, Math.floor(total)),
    };
  } catch {
    return null;
  }
}

function rememberProseGenerationIntent(
  projectId: string,
  actId: string,
  intent: Omit<ProseGenerationIntent, "startedAt"> & {
    startedAt?: number;
  },
) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      proseGenerationIntentStorageKey(projectId, actId),
      JSON.stringify({ ...intent, startedAt: intent.startedAt ?? Date.now() }),
    );
  } catch {
    // The server-side progress record remains authoritative when browser
    // session storage is unavailable.
  }
}

function forgetProseGenerationIntent(projectId: string, actId: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(
      proseGenerationIntentStorageKey(projectId, actId),
    );
  } catch {
    // Browser storage is only an early-recovery bridge between page mounts.
  }
}

const AI_QUALITY_DIMENSIONS = [
  {
    label: "故事脉络与因果承接",
    criteria: [
      "与已确认幕、章节和时间线的事实不矛盾",
      "关键事件具备起因、行动与结果",
      "重要揭示或反转有前置线索",
      "结尾压力能自然承接后续故事",
    ],
  },
  {
    label: "冲突、目标与代价",
    criteria: [
      "主角目标与阻力明确",
      "冲突至少有一层升级或选择",
      "关键收益、胜利或突破伴随合理代价",
      "冲突结果改变人物处境或下一步行动",
    ],
  },
  {
    label: "角色动机与关系",
    criteria: [
      "行动符合角色档案中的动机、能力与行为边界",
      "关键决定有足够心理或事件铺垫",
      "关系变化与既有关系状态相容",
      "涉及角色都有可区分的叙事作用",
    ],
  },
  {
    label: "世界观规则与事实一致性",
    criteria: [
      "能力、物品、势力与地点遵守已知规则",
      "实体出场和状态变化符合时间锚点",
      "新信息不覆盖既有世界观事实",
      "不确定信息会标记为待确认而非当作既定事实",
    ],
  },
  {
    label: "结构节奏与读者信息",
    criteria: [
      "建置、触发、升级、转折、收束职责清楚",
      "信息释放让读者理解当前目标与风险",
      "张力与缓冲的安排服务于本幕功能",
      "标题、概述与结构段清晰可继续扩写",
    ],
  },
  {
    label: "连续性健康与同步",
    criteria: [
      "已保存正文有可审阅的事实提交，并已接收同步",
      "已接收事实完整投影到当前状态、长期记忆与检索索引",
      "终局必回收线已关联到实际幕的长线变化",
      "主线、情感线、世界观线可并行推进；短跨幕线不会长期悬置",
    ],
  },
] as const;

function continuityQualityItem(project: PlotTreeProject): QualityReportItem {
  const health = getPlotTreeContinuityHealth(project);
  const dimension = AI_QUALITY_DIMENSIONS.find(
    (item) => item.label === "连续性健康与同步",
  )!;
  const findings = health.checks.map((check) => check.message);
  const recommendations = Array.from(
    new Set(health.checks.map((check) => check.recommendation)),
  );
  return {
    criteria: [...dimension.criteria],
    findings:
      findings.length > 0
        ? findings
        : ["已接收事实、检索投影与长线绑定均处于健康状态。"],
    label: dimension.label,
    recommendations:
      recommendations.length > 0
        ? recommendations
        : ["继续在每次正文确认后同步事实，并按实际变化更新长线。"],
    score: health.score,
    text: findings[0] ?? "已接收事实、检索投影与长线绑定均处于健康状态。",
  };
}

function qualityInspectionFromReview(
  review: NovelAgentQualityReview,
  completedAt: number,
  continuity?: QualityReportItem,
): QualityInspection | null {
  if (review.items.length < AI_QUALITY_DIMENSIONS.length) return null;

  const items = AI_QUALITY_DIMENSIONS.map((dimension) => {
    const item = review.items.find(
      (candidate) =>
        candidate.label.replace(/\s/gu, "") ===
        dimension.label.replace(/\s/gu, ""),
    );
    if (!item) return null;
    const baseItem = {
      criteria: [...dimension.criteria],
      findings: item.evidence,
      label: dimension.label,
      recommendations: item.recommendations,
      score: clampScore(item.score),
      text: item.evidence[0] ?? "AI 未提供可核对的得分依据。",
    };
    if (dimension.label !== "连续性健康与同步" || !continuity) return baseItem;
    return {
      ...baseItem,
      findings: Array.from(
        new Set([...continuity.findings, ...baseItem.findings]),
      ),
      recommendations: Array.from(
        new Set([...continuity.recommendations, ...baseItem.recommendations]),
      ).slice(0, 4),
      score: Math.min(baseItem.score, continuity.score),
      text: continuity.text,
    };
  });

  if (items.some((item) => item === null)) return null;
  return {
    completedAt,
    items: items as QualityReportItem[],
    overallSummary: review.overallSummary,
    status: "complete",
  };
}

function persistedQualityInspection(
  project: PlotTreeProject,
  actId?: string,
): QualityInspection | null {
  if (!actId) return null;
  const taskById = new Map(
    project.novelAgentTasks.map((task) => [task.id, task]),
  );
  const result = project.novelAgentResults
    .filter((candidate) => {
      const task = taskById.get(candidate.taskId);
      return (
        (task?.plotTreeActId === actId || task?.chapterId === actId) &&
        isOutlineQualityReviewRequest(task?.type, task?.prompt) &&
        Boolean(candidate.qualityReview)
      );
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];

  return result?.qualityReview
    ? qualityInspectionFromReview(
        result.qualityReview,
        Date.parse(result.createdAt) || Date.now(),
        continuityQualityItem(project),
      )
    : null;
}

function persistedWorldUpdate(project: PlotTreeProject, actId?: string) {
  if (!actId) return null;
  const task = project.novelAgentTasks
    .filter(
      (candidate) =>
        (candidate.plotTreeActId === actId || candidate.chapterId === actId) &&
        isPlotTreeWorldUpdateTask(candidate),
    )
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  if (!task) return null;

  return {
    patches: project.artifactPatchHistory.filter(
      (patch) => patch.taskId === task.id && isWorldUpdatePatch(patch),
    ),
    task,
  };
}

function normalizeStarterTag(value: string) {
  return value.trim().replace(/\s+/gu, " ").slice(0, 24);
}

function uniqueStarterTags(tags: readonly string[]) {
  return Array.from(new Set(tags.map(normalizeStarterTag).filter(Boolean)));
}

function storedGenreTags(project: Pick<PlotTreeProject, "genre">) {
  return uniqueStarterTags(project.genre.split(/[、，,;；/|｜]+/u));
}

function projectGenreTags(project: PlotTreeProject) {
  const genreTags = storedGenreTags(project);
  const world = [
    project.worldbuilding.overview,
    project.worldbuilding.rules,
    project.worldbuilding.history,
    project.worldbuilding.conflicts,
    ...project.worldbuilding.factions,
    ...project.worldbuilding.glossary,
  ].join("\n");
  const inferred = [
    [/修行|灵根|仙门|渡劫|法器|宗门|灵气/u, "仙侠"],
    [/魔法|精灵|龙族|神祇|奇幻|巫师|异界/u, "奇幻"],
    [/星际|宇宙|科技|人工智能|赛博|未来|机甲/u, "科幻"],
    [/案件|凶手|失踪|谜案|侦探|真相|犯罪/u, "悬疑"],
    [/朝廷|王朝|古代|皇城|史书|战国|宫廷/u, "历史"],
    [/江湖|门派|武功|侠客|剑客/u, "武侠"],
    [/丧尸|末日|灾变|废土|幸存/u, "末世"],
    [/校园|学生|社团|班级/u, "校园"],
    [/都市|现代|职场|公司|写字楼/u, "都市"],
    [/恋爱|情感|婚约|爱人/u, "言情"],
  ].flatMap(([pattern, tag]) =>
    pattern instanceof RegExp && pattern.test(world) ? [tag as string] : [],
  );

  return Array.from(new Set([...genreTags, ...inferred]));
}

function defaultGenreTags(packs: readonly GenreCapabilityPackInfo[]) {
  return Array.from(new Set(packs.flatMap((pack) => pack.genreHints)));
}

function actLabel(act: PlotTreeAct, index: number) {
  return act.title.trim() || `第 ${index + 1} 幕`;
}

function actRange(act: PlotTreeAct) {
  return act.chapterStart === act.chapterEnd
    ? `第 ${act.chapterStart} 章`
    : `第 ${act.chapterStart}–${act.chapterEnd} 章`;
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, value));
}

function qualityCheck({
  beats,
  summary,
  title,
}: {
  beats: PlotTreeBeat[];
  summary: string;
  title: string;
}): QualityReportItem[] {
  const populatedBeats = beats.filter(
    (beat) => beat.label.trim() && beat.content.trim(),
  );
  const combined = populatedBeats.map((beat) => beat.content.trim()).join("\n");
  const hasCausalLink = /因为|因此|于是|导致|使得|之后|结果|但|却/u.test(
    combined,
  );
  const hasPressure = /冲突|阻力|代价|危机|威胁|受阻|对抗|选择/u.test(combined);
  const hasTurn = /转折|发现|揭露|意外|反转|决定|选择/u.test(combined);
  const hasClosure = /收束|结果|代价|余波|留下|决定|结束/u.test(combined);
  const labels = populatedBeats.map((beat) => beat.label.trim());
  const duplicateLabels = new Set(labels).size !== labels.length;
  const logicFindings: string[] = [];
  const logicRecommendations: string[] = [];
  let logicScore = 100;
  if (!title.trim()) {
    logicScore -= 22;
    logicFindings.push("未填写幕标题，无法判断本幕叙事焦点。");
    logicRecommendations.push("补充一个包含核心事件或变化的幕标题。");
  }
  if (summary.trim().length < 40) {
    logicScore -= 14;
    logicFindings.push("幕概述不足 40 字，起因、行动或结果信息不完整。");
    logicRecommendations.push(
      "在概述中补足“为何发生、主角做了什么、造成什么结果”。",
    );
  }
  if (populatedBeats.length < 3) {
    logicScore -= 24;
    logicFindings.push("有效结构段不足 3 段，无法形成完整的事件链。");
    logicRecommendations.push("至少补齐建置、触发与结果（或转折）三个结构段。");
  }
  if (!hasCausalLink) {
    logicScore -= 13;
    logicFindings.push("结构段中未识别到因果或承接关系词。");
    logicRecommendations.push(
      "在相邻结构段中明确“因为、因此、导致、结果”等因果关系。",
    );
  }
  if (duplicateLabels) {
    logicScore -= 8;
    logicFindings.push("存在重复的结构段名称，段落功能不易区分。");
    logicRecommendations.push(
      "为重复段落重命名，分别标明建置、冲突、转折或收束等功能。",
    );
  }
  if (logicFindings.length === 0)
    logicFindings.push("标题、概述和结构段形成了可追溯的因果链。");
  if (logicRecommendations.length === 0)
    logicRecommendations.push(
      "当前因果链完整；后续修改剧情事实后重新检测即可。",
    );

  const pacingFindings: string[] = [];
  const pacingRecommendations: string[] = [];
  let pacingScore = 100;
  if (populatedBeats.length < 3 || populatedBeats.length > 8) {
    pacingScore -= 18;
    pacingFindings.push(
      "结构段数量不在建议的 3–8 段范围内，节奏可能过急或过碎。",
    );
    pacingRecommendations.push(
      "将结构段调整为 3–8 段，每段只承担一个主要变化。",
    );
  }
  if (!hasPressure) {
    pacingScore -= 20;
    pacingFindings.push("未识别到阻力、代价或关键选择，张力来源不足。");
    pacingRecommendations.push(
      "为主角的首次行动加入具体阻力、失败代价或必须做出的选择。",
    );
  }
  if (!hasTurn) {
    pacingScore -= 15;
    pacingFindings.push("未识别到转折或信息变化，中段推进可能平直。");
    pacingRecommendations.push(
      "在中段加入新线索、误判、揭露或决定，改变人物处境。",
    );
  }
  if (!hasClosure) {
    pacingScore -= 12;
    pacingFindings.push("缺少阶段性结果或余波，下一幕缺少明确承接。");
    pacingRecommendations.push(
      "在结尾写明行动结果，并留下必须进入下一幕才能处理的压力。",
    );
  }
  if (pacingFindings.length === 0)
    pacingFindings.push("阻力、变化与余波都已出现，推进节奏完整。");
  if (pacingRecommendations.length === 0)
    pacingRecommendations.push(
      "当前节奏完整；保持阻力、转折与余波之间的递进关系。",
    );

  const readabilityFindings: string[] = [];
  const readabilityRecommendations: string[] = [];
  let readabilityScore = 100;
  const emptyBeats = beats.length - populatedBeats.length;
  if (emptyBeats > 0) {
    readabilityScore -= Math.min(30, emptyBeats * 12);
    readabilityFindings.push(`${emptyBeats} 个结构段未填写名称或内容。`);
    readabilityRecommendations.push(
      "补全每个结构段的名称、人物行动和可观察的结果。",
    );
  }
  if (populatedBeats.some((beat) => beat.content.trim().length < 16)) {
    readabilityScore -= 14;
    readabilityFindings.push("至少一个结构段描述不足 16 字，信息密度不足。");
    readabilityRecommendations.push(
      "为过短段落补充人物、行动、阻力或结果中的至少两项。",
    );
  }
  if (title.trim().length > 48) {
    readabilityScore -= 9;
    readabilityFindings.push("幕标题超过 48 字，核心事件不易快速识别。");
    readabilityRecommendations.push(
      "保留核心人物和事件，将标题压缩到 48 字以内。",
    );
  }
  if (summary.trim().length > 1200) {
    readabilityScore -= 8;
    readabilityFindings.push("幕概述超过 1200 字，阅读与校对成本偏高。");
    readabilityRecommendations.push(
      "将概述拆成起因、行动、转折和结果四个更短的叙事单元。",
    );
  }
  if (readabilityFindings.length === 0)
    readabilityFindings.push("所有结构段都有明确名称与可读的剧情变化。");
  if (readabilityRecommendations.length === 0)
    readabilityRecommendations.push(
      "当前结构清晰；继续保持每段均包含可见行动或结果。",
    );

  return [
    {
      label: "逻辑连贯性",
      score: clampScore(logicScore),
      text: logicFindings[0]!,
      findings: logicFindings,
      criteria: [
        "幕标题明确叙事焦点",
        "概述包含起因、行动与结果",
        "至少 3 个有效结构段",
        "结构段之间存在可追溯的因果承接",
      ],
      recommendations: logicRecommendations,
    },
    {
      label: "节奏与张力",
      score: clampScore(pacingScore),
      text: pacingFindings[0]!,
      findings: pacingFindings,
      criteria: [
        "结构段数量控制在 3–8 段",
        "存在阻力、代价或关键选择",
        "中段出现转折或信息变化",
        "结尾形成结果、余波或下一幕压力",
      ],
      recommendations: pacingRecommendations,
    },
    {
      label: "可读性评估",
      score: clampScore(readabilityScore),
      text: readabilityFindings[0]!,
      findings: readabilityFindings,
      criteria: [
        "每个结构段都有名称和内容",
        "结构段描述不少于 16 字",
        "标题不超过 48 字",
        "概述不超过 1200 字",
      ],
      recommendations: readabilityRecommendations,
    },
  ];
}

function isWorldUpdatePatch(patch: Pick<ArtifactPatchRecord, "kind">) {
  return [
    "character",
    "location",
    "relationship-graph",
    "timeline",
    "worldbuilding",
  ].includes(patch.kind);
}

function worldUpdateTargetLabel(
  patch: Pick<ArtifactPatchRecord, "kind" | "targetId">,
  project: PlotTreeProject,
) {
  if (patch.kind === "character") {
    const character = (project.characters ?? []).find(
      (entry) => entry.id === patch.targetId,
    );
    return `${character?.name ?? (patch.targetId ? "未找到角色" : "未指定角色")} · 角色档案`;
  }
  if (patch.kind === "location") {
    const location = (project.locations ?? []).find(
      (entry) => entry.id === patch.targetId,
    );
    return `${location?.name ?? (patch.targetId ? "未找到地点" : "未指定地点")} · 地点档案`;
  }
  if (patch.kind === "timeline") return "世界观档案 · 时间线";
  if (patch.kind === "relationship-graph") return "世界观档案 · 关系图谱";
  return "世界观档案";
}

function recommendationHistory(
  plotTree: PlotTreeData,
  tasks: NovelAgentTaskRecord[],
  results: NovelAgentResultRecord[],
  actId: string,
) {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const resultByTask = new Map(
    results.map((result) => [result.taskId, result]),
  );
  return plotTree.recommendationBatches
    .filter((batch) => batch.actId === actId)
    .flatMap((batch) => {
      const task = taskById.get(batch.taskId);
      const result = resultByTask.get(batch.taskId);
      return task && result ? [{ batch, task, result }] : [];
    })
    .sort((left, right) =>
      right.batch.createdAt.localeCompare(left.batch.createdAt),
    );
}

function optionDirectionTags(
  option: Pick<NovelAgentOptionRecord, "tags" | "title">,
  patches: ArtifactPatchRecord[],
  optionId: string,
) {
  const tags = new Set<string>();
  for (const tag of option.tags ?? []) {
    const normalized = tag.trim();
    if (normalized) tags.add(normalized);
  }
  for (const patch of patches) {
    if (patch.optionId !== optionId) continue;
    if (patch.kind === "character") tags.add("新角色");
    if (patch.kind === "location") tags.add("新地点");
  }
  if (tags.size === 0 && option.title.trim())
    tags.add(option.title.trim().slice(0, 12));
  return [...tags];
}

export function PlotTreeWorkspace({
  acceptActStoryFactsAction,
  applyQualityRecommendationsAction,
  confirmActAction,
  createChapterDraftsAction,
  createFirstActAction,
  createVolumeAction,
  deleteActAction,
  deleteVolumeAction,
  fineTuneActAction,
  generateNextActAction,
  initialSelectedActId,
  project,
  genreCapabilityPacks,
  saveActAction,
  saveStoryContractAction,
  markStoryCompletedAction,
  reopenStoryAction,
  retryStoryFactProjectionsAction,
  saveGenreTagsAction,
}: {
  acceptActStoryFactsAction: PlotTreeAction;
  applyQualityRecommendationsAction: PlotTreeAction;
  confirmActAction: PlotTreeAction;
  createChapterDraftsAction: PlotTreeAction;
  createFirstActAction: PlotTreeAction;
  createVolumeAction: PlotTreeAction;
  deleteActAction: PlotTreeAction;
  deleteVolumeAction: PlotTreeAction;
  fineTuneActAction: PlotTreeAction;
  generateNextActAction: PlotTreeAction;
  initialSelectedActId?: string;
  project: PlotTreeProject;
  genreCapabilityPacks: readonly GenreCapabilityPackInfo[];
  saveActAction: PlotTreeAction;
  saveStoryContractAction: PlotTreeAction;
  markStoryCompletedAction: () => Promise<ActionResult>;
  reopenStoryAction: () => Promise<ActionResult>;
  retryStoryFactProjectionsAction: PlotTreeAction;
  saveGenreTagsAction: PlotTreeAction;
}) {
  const router = useRouter();
  const editorRef = useRef<HTMLFormElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const tuneInputRef = useRef<HTMLInputElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const qualityDetailTriggerRef = useRef<HTMLButtonElement>(null);
  const qualityModalRef = useRef<HTMLElement>(null);
  const generationRecordTriggerRef = useRef<HTMLButtonElement>(null);
  const generationRecordModalRef = useRef<HTMLElement>(null);
  const volumeMenuRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(
    project.plotTree.acts.some((act) => act.id === initialSelectedActId)
      ? (initialSelectedActId ?? "")
      : (project.plotTree.acts.at(-1)?.id ?? ""),
  );
  const [opening, setOpening] = useState("");
  const worldSuggestedGenres = useMemo(
    () => projectGenreTags({ ...project, genre: "" }),
    [project],
  );
  const [genreTags, setGenreTags] = useState(() => projectGenreTags(project));
  const [genreOptions, setGenreOptions] = useState(() =>
    Array.from(
      new Set([
        ...STARTER_GENRE_OPTIONS,
        ...defaultGenreTags(genreCapabilityPacks),
        ...projectGenreTags(project),
      ]),
    ),
  );
  const [openingStyle, setOpeningStyle] = useState("");
  const [instruction, setInstruction] = useState("");
  const [customDirection, setCustomDirection] = useState("");
  const [selectedDirection, setSelectedDirection] =
    useState<SelectedDirection | null>(null);
  const [feedback, setFeedback] = useState("");
  const [historyVisible, setHistoryVisible] = useState(false);
  const [openingHistoryVisible, setOpeningHistoryVisible] = useState(false);
  const [qualityInspection, setQualityInspection] = useState<QualityInspection>(
    { status: "idle" },
  );
  const [qualityDetailsVisible, setQualityDetailsVisible] = useState(false);
  const [narrativeRhythmReportVisible, setNarrativeRhythmReportVisible] =
    useState(false);
  const [generationRecordsVisible, setGenerationRecordsVisible] =
    useState(false);
  const [qualityRevisionPending, setQualityRevisionPending] = useState(false);
  const [fineTunePending, setFineTunePending] = useState(false);
  const [outlineSaveState, setOutlineSaveState] = useState<
    "idle" | "saving" | "saved"
  >("idle");
  const [worldUpdateStatus, setWorldUpdateStatus] =
    useState<WorldUpdateStatus>("idle");
  const [selectedWorldPatchIds, setSelectedWorldPatchIds] = useState<string[]>(
    [],
  );
  const [volumeMenu, setVolumeMenu] = useState<{
    actId?: string;
    volumeId: string;
    x: number;
    y: number;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [editingBeatId, setEditingBeatId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [storyGoalsOpen, setStoryGoalsOpen] = useState(false);
  const [storyContractDraft, setStoryContractDraft] =
    useState<PlotTreeStoryContract>(project.plotTree.storyContract);
  const storyContractDraftRef = useRef<PlotTreeStoryContract>(
    project.plotTree.storyContract,
  );
  const storyContractDirtyRef = useRef(false);
  const storyContractSaveTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  // Serializing writes prevents a slower, older click from overwriting the
  // latest tag selection after a rapid sequence of edits.
  const genreTagSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const outlineSaveNoticeTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const [beats, setBeats] = useState<PlotTreeBeat[]>(
    () => project.plotTree.acts[0]?.beats ?? [],
  );
  const [volumeExpansion, setVolumeExpansion] = useState<
    Record<string, boolean>
  >(() =>
    Object.fromEntries(
      project.plotTree.volumes.map((volume) => [volume.id, true]),
    ),
  );
  const [pending, startTransition] = useTransition();
  const [confirmingOutline, setConfirmingOutline] = useState(false);
  const [confirmingProseRegeneration, setConfirmingProseRegeneration] =
    useState(false);
  const [proseGeneration, setProseGeneration] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [proseGenerationStatusActId, setProseGenerationStatusActId] =
    useState("");
  const proseGenerationTerminalRefreshRef = useRef("");
  const [recommendationActId, setRecommendationActId] = useState<string | null>(
    null,
  );
  const [openingPreparationPending, setOpeningPreparationPending] =
    useState(false);
  const [singleChapterId, setSingleChapterId] = useState("");
  const [singleChapterRegeneratingId, setSingleChapterRegeneratingId] =
    useState<string | null>(null);
  const continuityHealth = useMemo(
    () => getPlotTreeContinuityHealth(project),
    [project],
  );
  const agent = useNovelAgent({ projectId: project.id });
  const qualityAgent = useNovelAgent({ projectId: project.id });
  const qualityRevisionAgent = useNovelAgent({ projectId: project.id });
  const worldAgent = useNovelAgent({ projectId: project.id });
  const visibleGenreCapabilityPacks = useMemo(
    () => selectGenreCapabilityPacks(genreCapabilityPacks, genreTags),
    [genreCapabilityPacks, genreTags],
  );

  useEffect(() => {
    if (!qualityDetailsVisible) return;

    const modal = qualityModalRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusable = () =>
      Array.from(
        modal?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex='-1'])",
        ) ?? [],
      ).filter((element) => !element.hasAttribute("hidden"));
    const frame = window.requestAnimationFrame(() => focusable()[0]?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const controls = focusable();
      if (controls.length === 0) return;
      const first = controls[0]!;
      const last = controls.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      (qualityDetailTriggerRef.current ?? previousFocus)?.focus();
    };
  }, [qualityDetailsVisible]);

  useEffect(() => {
    if (!generationRecordsVisible) return;

    const modal = generationRecordModalRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusable = () =>
      Array.from(
        modal?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex='-1'])",
        ) ?? [],
      ).filter((element) => !element.hasAttribute("hidden"));
    const frame = window.requestAnimationFrame(() => focusable()[0]?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const controls = focusable();
      if (controls.length === 0) return;
      const first = controls[0]!;
      const last = controls.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      (generationRecordTriggerRef.current ?? previousFocus)?.focus();
    };
  }, [generationRecordsVisible]);

  useEffect(() => {
    if (!volumeMenu) return;

    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!volumeMenuRef.current?.contains(event.target as Node))
        setVolumeMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVolumeMenu(null);
    };
    const close = () => setVolumeMenu(null);

    document.addEventListener("pointerdown", closeOnOutsidePress, true);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress, true);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [volumeMenu]);

  useLayoutEffect(() => {
    const requested =
      initialSelectedActId &&
      project.plotTree.acts.some((act) => act.id === initialSelectedActId)
        ? initialSelectedActId
        : "";
    const remembered = requested ? "" : readRememberedActId(project.id);
    const next =
      project.plotTree.acts.find(
        (act) => act.id === (requested || remembered),
      ) ?? project.plotTree.acts.at(-1);

    if (!next) {
      setSelectedId("");
      setBeats([]);
      rememberActId(project.id, "");
      return;
    }

    setSelectedId(next.id);
    setBeats(next.beats);
    rememberActId(project.id, next.id);
  }, [initialSelectedActId, project.id, project.plotTree.acts]);

  const selected =
    project.plotTree.acts.find((act) => act.id === selectedId) ??
    project.plotTree.acts.at(-1);
  const selectedChapters = useMemo(
    () =>
      selected
        ? project.chapters.filter(
            (chapter) => chapter.plotTreeActId === selected.id,
          )
        : [],
    [project.chapters, selected?.id],
  );
  const generatedSelectedChapters = useMemo(
    () => selectedChapters.filter((chapter) => chapter.content?.trim()),
    [selectedChapters],
  );
  const selectedGenerationRecords = useMemo(
    () =>
      project.chapterGenerationRecords
        .filter((record) => record.actId === selected?.id)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    [project.chapterGenerationRecords, selected?.id],
  );
  const narrativeRhythmReport = useMemo(
    () =>
      analyzeActNarrativeRhythm({
        chapterControls: project.chapterControlCards,
        chapters: selectedChapters,
      }),
    [project.chapterControlCards, selectedChapters],
  );

  useEffect(() => {
    if (!selected) {
      setProseGeneration(null);
      setProseGenerationStatusActId("");
      return;
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    const actId = selected.id;
    const total = Math.max(0, selected.chapterEnd - selected.chapterStart + 1);

    const restoreProgress = async () => {
      const intent = readProseGenerationIntent(project.id, actId);
      if (intent && !cancelled) {
        setProseGeneration({
          completed: Math.min(intent.completed, total),
          total: intent.total || total,
        });
      } else if (!cancelled) {
        // A generation indicator belongs to one act only. Do not let a
        // recently selected act borrow another act's in-memory progress.
        setProseGeneration(null);
      }

      try {
        const response = await fetch(
          `/api/projects/${project.id}/plot-tree/generate-chapters?actId=${encodeURIComponent(actId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Unable to read chapter progress.");
        const payload = (await response.json()) as {
          progress?: ChapterProseGenerationProgress;
        };
        const progress = payload.progress;
        if (cancelled) return;

        if (progress?.status === "running") {
          proseGenerationTerminalRefreshRef.current = "";
          rememberProseGenerationIntent(project.id, actId, {
            completed: progress.completed,
            total: progress.total || total,
          });
          setProseGeneration({
            completed: progress.completed,
            total: progress.total || total,
          });
          retryTimer = window.setTimeout(() => void restoreProgress(), 1500);
          return;
        }

        if (
          (progress?.status === "complete" || progress?.status === "failed") &&
          selected.proseGeneration?.status === "running" &&
          proseGenerationTerminalRefreshRef.current !== actId
        ) {
          // This instance was restored after a tab switch, so no original
          // request callback remains to refresh the server-rendered snapshot.
          proseGenerationTerminalRefreshRef.current = actId;
          router.refresh();
        }

        // The client stores an intent immediately before starting the long
        // request. On a route remount the API can still briefly report idle
        // before that request has persisted its durable progress record.
        // Keep controls locked only for this short hand-off window.
        const pendingIntent = readProseGenerationIntent(project.id, actId);
        if (
          pendingIntent &&
          Date.now() - pendingIntent.startedAt <
            PROSE_GENERATION_INTENT_GRACE_MS
        ) {
          setProseGeneration({
            completed: Math.min(pendingIntent.completed, total),
            total: pendingIntent.total || total,
          });
          retryTimer = window.setTimeout(() => void restoreProgress(), 750);
          return;
        }

        forgetProseGenerationIntent(project.id, actId);
        setProseGeneration(null);
      } catch {
        if (cancelled) return;
        const pendingIntent = readProseGenerationIntent(project.id, actId);
        if (
          pendingIntent &&
          Date.now() - pendingIntent.startedAt <
            PROSE_GENERATION_INTENT_GRACE_MS
        ) {
          setProseGeneration({
            completed: Math.min(pendingIntent.completed, total),
            total: pendingIntent.total || total,
          });
          retryTimer = window.setTimeout(() => void restoreProgress(), 750);
          return;
        }
        setProseGeneration(null);
      } finally {
        if (!cancelled) setProseGenerationStatusActId(actId);
      }
    };

    void restoreProgress();
    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [project.id, selected?.chapterEnd, selected?.chapterStart, selected?.id]);
  const volumes = useMemo(
    () =>
      [...project.plotTree.volumes].sort(
        (left, right) => left.order - right.order,
      ),
    [project.plotTree.volumes],
  );
  const history = useMemo(
    () =>
      selected
        ? recommendationHistory(
            project.plotTree,
            project.novelAgentTasks,
            project.novelAgentResults,
            selected.id,
          )
        : [],
    [
      project.novelAgentResults,
      project.novelAgentTasks,
      project.plotTree,
      selected,
    ],
  );
  const openingHistory = useMemo(
    () =>
      openingRecommendationHistory(
        project.novelAgentTasks,
        project.novelAgentResults,
      ),
    [project.novelAgentResults, project.novelAgentTasks],
  );
  const savedQualityInspection = useMemo(
    () => persistedQualityInspection(project, selected?.id),
    [project, selected?.id],
  );
  const savedWorldUpdate = useMemo(
    () => persistedWorldUpdate(project, selected?.id),
    [project, selected?.id],
  );
  const actContinuity = useMemo(() => {
    if (!selected) {
      return {
        acceptedCount: 0,
        blockedCount: 0,
        generatedChapterCount: 0,
        pendingCommitIds: [] as string[],
        pendingCount: 0,
      };
    }
    const latestCommitByChapterId = new Map<
      string,
      (typeof project.storySystem.commits)[number]
    >();
    for (const commit of [...project.storySystem.commits]
      .filter((candidate) => candidate.actId === selected.id)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))) {
      if (!latestCommitByChapterId.has(commit.chapterId)) {
        latestCommitByChapterId.set(commit.chapterId, commit);
      }
    }
    const commits = [...latestCommitByChapterId.values()];
    const pending = commits.filter((commit) => commit.status === "proposed");
    return {
      acceptedCount: commits.filter((commit) => commit.status === "accepted")
        .length,
      blockedCount: pending.filter(
        (commit) => commit.review.status === "blocked",
      ).length,
      generatedChapterCount: project.chapters.filter(
        (chapter) =>
          chapter.plotTreeActId === selected.id &&
          Boolean(chapter.content?.trim()),
      ).length,
      pendingCommitIds: pending.map((commit) => commit.id),
      pendingCount: pending.length,
    };
  }, [project.chapters, project.storySystem.commits, selected]);
  const agentOptions = agent.result?.options ?? [];
  // The agent API assigns its own task ID, so it must not be compared with the
  // client-only chapter marker sent for opening recommendations. This workspace
  // only exposes opening options while no act exists; once an act exists, the
  // next-act panel remains scoped to that act's task ID below.
  const openingOptions = project.plotTree.acts.length === 0 ? agentOptions : [];
  const selectedOptions =
    selected && recommendationActId === selected.id ? agentOptions : [];
  const recommendationPatches =
    agent.result?.artifactPatches ?? project.artifactPatchHistory;
  const worldPatches =
    savedWorldUpdate?.patches ??
    worldAgent.result?.artifactPatches.filter(isWorldUpdatePatch) ??
    [];
  const proposedWorldPatches = worldPatches.filter(
    (patch) => patch.status === "proposed",
  );
  const selectedWorldPatches = proposedWorldPatches.filter((patch) =>
    selectedWorldPatchIds.includes(patch.id),
  );
  const worldPatchTaskId =
    savedWorldUpdate?.task.id ??
    selectedWorldPatches[0]?.taskId ??
    worldPatches[0]?.taskId;
  const proseCreatedActIds = useMemo(
    () =>
      new Set(
        project.plotTree.acts.flatMap((act) =>
          act.proseGeneration?.status === "complete" ? [act.id] : [],
        ),
      ),
    [project.plotTree.acts],
  );
  const storyProgress = useMemo(
    () =>
      getPlotTreeStoryProgress({
        plotTree: project.plotTree,
        narrativeThreads: project.narrativeThreads,
      }),
    [project.narrativeThreads, project.plotTree],
  );
  const hasValidChapterBudget =
    storyContractDraft.lengthMode === "target-range" &&
    Number.isInteger(storyContractDraft.targetChapterMin) &&
    Number.isInteger(storyContractDraft.targetChapterMax) &&
    (storyContractDraft.targetChapterMin ?? 0) > 0 &&
    (storyContractDraft.targetChapterMax ?? 0) >=
      (storyContractDraft.targetChapterMin ?? 0);

  useEffect(() => {
    if (
      generatedSelectedChapters.some(
        (chapter) => chapter.id === singleChapterId,
      )
    )
      return;
    setSingleChapterId(generatedSelectedChapters[0]?.id ?? "");
  }, [generatedSelectedChapters, singleChapterId]);

  useEffect(() => {
    setQualityInspection(savedQualityInspection ?? { status: "idle" });
    setQualityDetailsVisible(false);
  }, [savedQualityInspection, selected?.id]);

  useEffect(() => {
    if (!savedWorldUpdate) {
      setWorldUpdateStatus("idle");
      setSelectedWorldPatchIds([]);
      return;
    }

    const patches = savedWorldUpdate.patches;
    const proposed = patches.filter((patch) => patch.status === "proposed");
    setSelectedWorldPatchIds(proposed.map((patch) => patch.id));
    setWorldUpdateStatus(
      proposed.length > 0 ? "ready" : patches.length > 0 ? "complete" : "none",
    );
  }, [project, savedWorldUpdate, selected?.id]);

  useEffect(() => {
    if (storyContractDirtyRef.current) return;
    storyContractDraftRef.current = project.plotTree.storyContract;
    setStoryContractDraft(project.plotTree.storyContract);
  }, [project.plotTree.storyContract]);

  useEffect(
    () => () => {
      if (storyContractSaveTimerRef.current) {
        clearTimeout(storyContractSaveTimerRef.current);
      }
      if (outlineSaveNoticeTimerRef.current) {
        clearTimeout(outlineSaveNoticeTimerRef.current);
      }
    },
    [],
  );

  function run(
    action: PlotTreeAction,
    values: Record<string, string>,
    onComplete?: (result: ActionResult) => void,
  ) {
    startTransition(async () => {
      const formData = new FormData();
      Object.entries(values).forEach(([key, value]) =>
        formData.set(key, value),
      );
      const result = await action(formData);
      if (result.error) return setFeedback(result.error);
      if (result.actId) {
        setSelectedId(result.actId);
        rememberActId(project.id, result.actId);
        if (result.beats) setBeats(result.beats);
      }
      setFeedback(result.content ?? "已保存到剧情树。");
      onComplete?.(result);
      // Every server action wired through `run` revalidates the affected
      // project paths. Calling router.refresh here immediately performs the
      // same full project render a second time and makes ordinary clicks feel
      // blocked on large novels.
    });
  }

  function selectAct(act: PlotTreeAct) {
    setSelectedId(act.id);
    rememberActId(project.id, act.id);
    setBeats(act.beats);
    setCustomDirection("");
    setSelectedDirection(null);
    setFeedback("");
    setHistoryVisible(false);
    setQualityInspection({ status: "idle" });
    setQualityDetailsVisible(false);
    setWorldUpdateStatus("idle");
    setSelectedWorldPatchIds([]);
    setEditingBeatId(null);
    setSettingsOpen(true);
    agent.dismissWorkspace();
    qualityAgent.dismissWorkspace();
    qualityRevisionAgent.dismissWorkspace();
    worldAgent.dismissWorkspace();
  }

  function selectRecommendation(
    option: Pick<
      NovelAgentOptionRecord,
      | "beats"
      | "chapterCount"
      | "id"
      | "longLineChanges"
      | "title"
      | "summary"
      | "trajectory"
    >,
    taskId?: string,
  ) {
    setSelectedDirection({ ...option, taskId });
    // A recommended direction is a selection, not a value to be copied into
    // the custom-direction field. Keeping these states separate lets users
    // compare a recommendation with their own wording without losing either.
  }

  function selectHistoricalOpeningRecommendation(
    option: Parameters<typeof selectRecommendation>[0],
    task: Pick<NovelAgentTaskRecord, "prompt">,
    taskId: string,
  ) {
    const historicalTags = openingRecommendationGenreTags(task.prompt);
    if (historicalTags.length) updatePersistedGenreTags(historicalTags);
    selectRecommendation(option, taskId);
  }

  function clearRecommendationSelection() {
    setSelectedDirection(null);
    setRecommendationActId(null);
  }

  function storyContractValues(contract: PlotTreeStoryContract) {
    return {
      endingMode: contract.endingMode,
      lengthMode: contract.lengthMode,
      mainOutcome: contract.mainOutcome,
      mustResolveThreadIds: JSON.stringify(contract.mustResolveThreadIds),
      protagonistDestination: contract.protagonistDestination,
      sequelThreadIds: JSON.stringify(contract.sequelThreadIds),
      targetChapterMax: contract.targetChapterMax
        ? String(contract.targetChapterMax)
        : "",
      targetChapterMin: contract.targetChapterMin
        ? String(contract.targetChapterMin)
        : "",
    };
  }

  async function saveStoryContractNow(
    contract = storyContractDraftRef.current,
  ) {
    const formData = new FormData();
    Object.entries(storyContractValues(contract)).forEach(([key, value]) =>
      formData.set(key, value),
    );

    try {
      const result = await saveStoryContractAction(formData);
      if (result.error) {
        setFeedback(result.error);
        return false;
      }
      if (storyContractDraftRef.current === contract) {
        storyContractDirtyRef.current = false;
      }
      setFeedback(result.content ?? "故事目标已保存。");
      return true;
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "故事目标保存失败，请重试。",
      );
      return false;
    }
  }

  function scheduleStoryContractSave(contract: PlotTreeStoryContract) {
    if (storyContractSaveTimerRef.current) {
      clearTimeout(storyContractSaveTimerRef.current);
    }
    storyContractSaveTimerRef.current = setTimeout(() => {
      storyContractSaveTimerRef.current = null;
      void saveStoryContractNow(contract);
    }, 650);
  }

  function updateStoryContract(patch: Partial<PlotTreeStoryContract>) {
    const next = { ...storyContractDraftRef.current, ...patch };
    storyContractDirtyRef.current = true;
    storyContractDraftRef.current = next;
    setStoryContractDraft(next);
    scheduleStoryContractSave(next);
  }

  function toggleStoryThread(
    kind: "mustResolveThreadIds" | "sequelThreadIds",
    threadId: string,
    checked: boolean,
  ) {
    const otherKind =
      kind === "mustResolveThreadIds"
        ? "sequelThreadIds"
        : "mustResolveThreadIds";
    const current = storyContractDraftRef.current;
    updateStoryContract({
      [kind]: checked
        ? [...new Set([...current[kind], threadId])]
        : current[kind].filter((id) => id !== threadId),
      [otherKind]: checked
        ? current[otherKind].filter((id) => id !== threadId)
        : current[otherKind],
    });
  }

  function saveStoryContract() {
    if (storyContractSaveTimerRef.current) {
      clearTimeout(storyContractSaveTimerRef.current);
      storyContractSaveTimerRef.current = null;
    }
    void saveStoryContractNow();
  }

  function plotTreeChapterPrompt(
    act: PlotTreeAct,
    target: ChapterGenerationTarget,
  ) {
    const chapterCount = act.chapterEnd - act.chapterStart + 1;
    const structuralPath = act.beats
      .map((beat, index) => `${index + 1}. ${beat.label}：${beat.content}`)
      .join("\n");

    return [
      `为《${project.name}》生成并保存第 ${target.chapterNumber} 章的完整小说正文。`,
      `本章属于“${act.title}”（第 ${act.chapterStart}–${act.chapterEnd} 章，共 ${chapterCount} 章）。幕概述：${act.summary}`,
      "以下结构段是这一整幕的大纲参考，而不是一段对应一章，也不是章节必须照抄的时间顺序。正文只需符合本幕的大纲意图、人物变化、关键结果与收束；可重排、合并或交错使用结构段信息（例如先转折后冲突），也允许同一章承载多个推进点、跨章铺垫和回收。不要按结构段标签分章，也不要把结构段说明写进正文：",
      structuralPath,
      `当前只生成第 ${target.chapterNumber} 章。请结合前后章节的既有内容、章节画布、连续性账本与项目事实，自主安排本章在整幕中的位置；整幕章节合起来应与上述大纲一致，但不要求逐段覆盖或遵循结构段原顺序。`,
      "返回恰好一个 option。option.title 必须是独立、可读的章节名，不得使用“建置”“触发”“冲突”“转折”“高潮”“收束”等结构段标签；option.summary 概述本章实际发生的内容；option.draftText 只包含可直接入稿的完整正文，不含大纲、解释、Markdown 标题或保存说明。",
    ].join("\n\n");
  }

  function beginChapterProseProgressTrace(input: {
    actId: string;
    chapterEnd: number;
    chapterStart: number;
    operation: "生成" | "重新生成";
  }) {
    const traceId = `plot-tree-prose-${input.actId}-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}`;
    let pollInFlight = false;
    let traceClosed = false;
    let lastProgressKey = "";

    dispatchAssistantSidebarEvent({ open: true });
    dispatchAssistantTraceEvent({
      phase: "start",
      steps: [
        `已开始${input.operation}第 ${input.chapterStart}–${input.chapterEnd} 章正文。`,
        "将依次整理连续性、章节控制卡和文风约束，再生成、质检并保存正文。",
      ],
      title: "章节正文生成过程",
      traceId,
      userPrompt: `${input.operation}章节正文：第 ${input.chapterStart}–${input.chapterEnd} 章`,
    });

    const poll = async () => {
      if (traceClosed || pollInFlight) return;
      pollInFlight = true;
      try {
        const response = await fetch(
          `/api/projects/${project.id}/plot-tree/generate-chapters?actId=${encodeURIComponent(input.actId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const payload = (await response.json()) as {
          progress?: ChapterProseGenerationProgress;
        };
        const progress = payload.progress;
        if (!progress || progress.status === "idle") return;

        // Completion and failure must release the action controls immediately.
        // A late informational poll must never restore the local pending state
        // after the generating request has already settled.
        if (traceClosed) return;
        if (progress.status === "running") {
          setProseGeneration({
            completed: progress.completed,
            total: progress.total,
          });
        } else {
          setProseGeneration(null);
        }
        const key = [
          progress.updatedAt,
          progress.status,
          progress.stage,
          progress.currentChapterNumber,
          progress.completed,
          progress.statusMessage,
        ].join("|");
        if (key === lastProgressKey) return;
        lastProgressKey = key;

        const prefix =
          progress.completed > 0
            ? `已完成 ${progress.completed}/${progress.total} 章。`
            : "";
        const message = progress.statusMessage?.trim();
        if (message) {
          dispatchAssistantTraceEvent({
            phase: "step",
            step: prefix ? `${prefix}${message}` : message,
            traceId,
          });
        }
      } catch {
        // Progress polling is informational. The generation request itself
        // remains authoritative and still reports its final error below.
      } finally {
        pollInFlight = false;
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 1500);
    return {
      finish: (result: { error?: string; message?: string }) => {
        traceClosed = true;
        window.clearInterval(timer);
        dispatchAssistantTraceEvent(
          result.error
            ? {
                content: result.error,
                phase: "error",
                traceId,
              }
            : {
                content: result.message ?? "章节正文已生成并保存。",
                phase: "done",
                traceId,
              },
        );
      },
    };
  }

  async function generateActChapterProse({ confirmed = false } = {}) {
    if (!selected || proseGeneration) return;

    setFeedback("正在准备章节工作区…");
    const formData = new FormData();
    formData.set("actId", selected.id);
    const prepared = await createChapterDraftsAction(formData);
    if (prepared.error || !prepared.chapters?.length) {
      setFeedback(prepared.error ?? "未能准备章节工作区。");
      return;
    }

    const retryingFailedGeneration =
      persistedProseGeneration?.status === "failed";
    const completedChapterIds = new Set(
      retryingFailedGeneration
        ? persistedProseGeneration.completedChapterIds
        : [],
    );
    const chapterIds = prepared.chapters.map((chapter) => chapter.chapterId);
    const retryTargetIds = selectActProseGenerationTargetIds({
      chapterIds,
      completedChapterIds,
      confirmed: false,
      retryingFailedGeneration,
    });
    const targetIds = new Set(
      selectActProseGenerationTargetIds({
        chapterIds,
        completedChapterIds,
        confirmed,
        retryingFailedGeneration,
      }),
    );
    const targets = prepared.chapters.filter((target) =>
      targetIds.has(target.chapterId),
    );
    if (
      !confirmed &&
      shouldConfirmActProseRegeneration({
        chapterIds: retryTargetIds.length > 0 ? retryTargetIds : chapterIds,
        chapters: project.chapters,
      })
    ) {
      setFeedback("本幕已有将被覆盖的正文；确认后才会重新生成。");
      setConfirmingProseRegeneration(true);
      return;
    }
    if (targets.length === 0) {
      setFeedback("本幕章节已经生成完成。");
      router.refresh();
      return;
    }
    const initialProgress = {
      completed: confirmed ? 0 : completedChapterIds.size,
      total: prepared.chapters.length,
    };
    // Keep a short-lived client intent before the long request reaches the
    // server. A route/tab switch must not turn the action back into a second
    // clickable submission during that hand-off.
    rememberProseGenerationIntent(project.id, selected.id, initialProgress);
    setProseGeneration(initialProgress);
    const progressTrace = beginChapterProseProgressTrace({
      actId: selected.id,
      chapterEnd: selected.chapterEnd,
      chapterStart: selected.chapterStart,
      operation: confirmed ? "重新生成" : "生成",
    });
    try {
      const response = await fetch(
        `/api/projects/${project.id}/plot-tree/generate-chapters`,
        {
          body: JSON.stringify({
            actId: selected.id,
            regenerate: confirmed,
            chapters: targets.map((target) => ({
              chapterId: target.chapterId,
              prompt: plotTreeChapterPrompt(selected, target),
              sceneId: target.sceneId,
            })),
          }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "章节正文生成失败。");
      }
      setFeedback(
        `已按整幕走向生成并保存第 ${selected.chapterStart}–${selected.chapterEnd} 章的完整正文。`,
      );
      await progressTrace.finish({
        message: `第 ${selected.chapterStart}–${selected.chapterEnd} 章正文已完成生成、质量检测和保存。`,
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "章节正文生成失败。";
      setFeedback(message);
      await progressTrace.finish({ error: `章节正文生成失败：${message}` });
      router.refresh();
    } finally {
      forgetProseGenerationIntent(project.id, selected.id);
      setProseGeneration(null);
    }
  }

  async function regenerateSingleChapter() {
    if (
      !selected ||
      !singleChapterId ||
      proseGeneration ||
      singleChapterRegeneratingId
    )
      return;

    setFeedback("正在准备指定章节工作区…");
    const formData = new FormData();
    formData.set("actId", selected.id);
    const prepared = await createChapterDraftsAction(formData);
    const target = prepared.chapters?.find(
      (chapter) => chapter.chapterId === singleChapterId,
    );
    if (prepared.error || !target) {
      setFeedback(prepared.error ?? "未能找到要重新生成的章节。");
      return;
    }

    const initialProgress = {
      completed: 0,
      total: Math.max(0, selected.chapterEnd - selected.chapterStart + 1),
    };
    rememberProseGenerationIntent(project.id, selected.id, initialProgress);
    setProseGeneration(initialProgress);
    setSingleChapterRegeneratingId(target.chapterId);
    const progressTrace = beginChapterProseProgressTrace({
      actId: selected.id,
      chapterEnd: target.chapterNumber,
      chapterStart: target.chapterNumber,
      operation: "重新生成",
    });
    try {
      const response = await fetch(
        `/api/projects/${project.id}/plot-tree/generate-chapters`,
        {
          body: JSON.stringify({
            actId: selected.id,
            regenerate: true,
            chapters: [
              {
                chapterId: target.chapterId,
                prompt: plotTreeChapterPrompt(selected, target),
                sceneId: target.sceneId,
              },
            ],
          }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "章节正文重新生成失败。");
      }
      setFeedback(
        `第 ${target.chapterNumber} 章已重新生成，并同步更新连续性工作台。`,
      );
      await progressTrace.finish({
        message: `第 ${target.chapterNumber} 章已重新生成、质量检测并保存。`,
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "章节正文重新生成失败。";
      setFeedback(message);
      await progressTrace.finish({ error: `章节正文重新生成失败：${message}` });
      router.refresh();
    } finally {
      setSingleChapterRegeneratingId(null);
      forgetProseGenerationIntent(project.id, selected.id);
      // Single-chapter regeneration shares the act-level progress poll. Clear
      // that state as well, otherwise a completed 8/8 poll keeps the whole
      // act action disabled even though this request has settled.
      setProseGeneration(null);
    }
  }

  function toggleWorldPatch(patchId: string, checked: boolean) {
    setSelectedWorldPatchIds((current) =>
      checked
        ? current.includes(patchId)
          ? current
          : [...current, patchId]
        : current.filter((id) => id !== patchId),
    );
  }

  function toggleVolume(volumeId: string) {
    setVolumeExpansion((current) => ({
      ...current,
      [volumeId]: current[volumeId] === false,
    }));
  }

  function updateBeat(id: string, patch: Partial<PlotTreeBeat>) {
    setQualityInspection({ status: "idle" });
    setBeats((current) =>
      current.map((beat) => (beat.id === id ? { ...beat, ...patch } : beat)),
    );
  }

  function moveBeat(index: number, offset: -1 | 1) {
    setQualityInspection({ status: "idle" });
    setBeats((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  function outlineFormData() {
    if (!selected || !editorRef.current) return null;
    const formData = new FormData(editorRef.current);
    formData.set("actId", selected.id);
    formData.set("beats", JSON.stringify(beats));
    return formData;
  }

  function currentOutlineForInspection() {
    const formData = outlineFormData();
    return {
      beats,
      summary: String(
        formData?.get("summary") ?? selected?.summary ?? "",
      ).trim(),
      title: String(formData?.get("title") ?? selected?.title ?? "").trim(),
    };
  }

  async function runQualityCheck() {
    if (!selected) return null;
    const outline = currentOutlineForInspection();
    const baseline = qualityCheck(outline);
    const continuityBaseline = continuityQualityItem(project);
    setQualityDetailsVisible(false);
    setQualityInspection({ status: "running" });
    try {
      const response = await qualityAgent.submitNovelAgentTask({
        chapterId: selected.id,
        plotTreeActId: selected.id,
        currentDraft: [
          `幕标题：${outline.title || "（未填写）"}`,
          `幕概述：${outline.summary || "（未填写）"}`,
          "结构段：",
          ...outline.beats.map(
            (beat, index) =>
              `${index + 1}. ${beat.label || "未命名"}：${beat.content || "（未填写）"}`,
          ),
        ].join("\n"),
        optionCount: 1,
        prompt: [
          `[outline-quality-gate]\n请作为《${project.name}》的 AI 大纲质检编辑，审阅当前${actLabel(selected, project.plotTree.acts.indexOf(selected))}。必须读取项目上下文中的总故事脉络、已确认幕与章节、角色档案、关系、时间线、世界观规则和待回收线索；项目事实优先于任何推断，不能捏造设定。`,
          "采用双层规则：先以以下硬规则预检作为底线，再用项目上下文作叙事判断。硬规则预检结果：",
          ...baseline.map(
            (item) =>
              `${item.label}：${item.score}/100；${item.findings.join("；")}`,
          ),
          `连续性健康预检：${continuityBaseline.score}/100；${continuityBaseline.findings.join("；")}`,
          "深度审阅必须覆盖且仅覆盖以下六项，并使用完全相同的 label 与评分标准：",
          ...AI_QUALITY_DIMENSIONS.map(
            (dimension) =>
              `${dimension.label}：${dimension.criteria.map((criterion) => `- ${criterion}`).join("；")}`,
          ),
          "每一项按 0–100 评分。不要因为篇幅短或缺少上下文自动扣分；必须说明可核对的证据。发现问题时，证据必须引用当前幕的结构段名称/内容，或明确引用项目上下文中冲突的事实；没有证据不要报问题。criteria、evidence 与 recommendations 各保留 1–2 条，改进建议必须是能直接修改大纲的动作。",
          '只返回合法 JSON，且不得使用 Markdown。顶层必须是：{"options":[{"title":"质检报告","summary":"本幕质量检测已完成。","rationale":"","risks":[],"artifactUpdates":[]}],"qualityReview":{"overallSummary":"...","items":[{"label":"...","score":0,"criteria":["..."],"evidence":["..."],"recommendations":["..."]}]}}。items 必须恰好包含上述六个维度，且 label 必须逐字使用给出的名称。options 仅是输出契约的占位项：必须恰好一个、artifactUpdates 必须为空；不要在本请求创建或同步档案，确认后会另行检查世界观更新。',
        ].join("\n\n"),
        taskType: "review-draft",
      });
      const review = response.result.qualityReview;
      const inspection = review
        ? qualityInspectionFromReview(review, Date.now(), continuityBaseline)
        : null;
      if (!inspection || inspection.status !== "complete") {
        throw new Error("AI 未返回完整的六项质量报告。");
      }
      setQualityInspection(inspection);
      return inspection.items;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "AI 质量检测失败，请检查模型配置后重试。";
      setQualityInspection({ message, status: "error" });
      return null;
    }
  }

  async function generateWorldUpdates(
    outlineOverride?: ReturnType<typeof currentOutlineForInspection>,
  ) {
    if (!selected) return false;
    const outline = outlineOverride ?? currentOutlineForInspection();
    setWorldUpdateStatus("running");
    try {
      const response = await worldAgent.submitNovelAgentTask({
        chapterId: selected.id,
        plotTreeActId: selected.id,
        optionCount: 1,
        prompt: [
          PLOT_TREE_WORLD_UPDATE_TASK_MARKER,
          `这是《${project.name}》${actLabel(selected, project.plotTree.acts.indexOf(selected))}确认后的档案同步任务，不是泛泛审阅。请仅根据下面的本幕标题、概述和结构段，提出可追溯的项目档案更新。`,
          `幕概述：${outline.summary || "（未填写）"}`,
          `结构段：${outline.beats.map((beat) => `${beat.label}：${beat.content}`).join("；") || "（未填写）"}`,
          "必须检查：哪些世界观字段为空并确需一次性补齐；本幕是否新增/验证了规则、历史、核心矛盾、术语、待确认问题或时间线节点；以及上下文中每位在本幕实际行动的已有角色是否缺少标签、可预测的行为模式或剧情时间线阶段。只有有证据时才写入，不能捏造幕后真相。",
          "写入世界观使用 kind=worldbuilding：仅目标字段为空时，overview、rules、history、conflicts 才可用 set-field 补齐；任何非空字段（包括 overview）只能用 merge-field 追加有新信息的简短事实，禁止重写或概括替换已有设定。世界时间线、术语、待确认问题使用 kind=worldbuilding 或 kind=timeline 的 append-array-items，field 分别为 timeline、glossary、openQuestions。",
          "写入已有角色必须使用上下文中的精确 targetId：标签与行为模式使用 kind=character + append-array-items，field=tags 或 behaviorPatterns；角色时间线使用 kind=character + op=append-periods，并在 periods 中给出 name、triggerCondition、triggerAuto、personalityShift、keyEvents、promptModifier、skillChanges（可为空）。阶段应概括一次已确认的处境变化，不得把未来大纲当成既成事实。每条 artifactUpdates 都要说明目标档案与写入字段。",
          "本幕确有可同步事实时，artifactUpdates 不得为空；不要只说“无需更新”。仅在本幕没有任何新增或验证信息、且所有相关角色档案已完整覆盖时才返回空数组。",
        ].join("\n"),
        taskType: "review-draft",
      });
      const patches =
        response.result.artifactPatches.filter(isWorldUpdatePatch);
      setWorldUpdateStatus(patches.length > 0 ? "ready" : "none");
      setSelectedWorldPatchIds(
        patches
          .filter((patch) => patch.status === "proposed")
          .map((patch) => patch.id),
      );
      router.refresh();
      return true;
    } catch {
      setWorldUpdateStatus("idle");
      return false;
    }
  }

  function updateOutlineFields(
    revisedAct: NonNullable<ActionResult["revisedAct"]>,
  ) {
    const form = editorRef.current;
    const titleField = form?.elements.namedItem("title");
    const summaryField = form?.elements.namedItem("summary");
    const chapterStartField = form?.elements.namedItem("chapterStart");
    const chapterEndField = form?.elements.namedItem("chapterEnd");
    if (titleField instanceof HTMLInputElement)
      titleField.value = revisedAct.title;
    if (summaryField instanceof HTMLTextAreaElement)
      summaryField.value = revisedAct.summary;
    if (chapterStartField instanceof HTMLInputElement)
      chapterStartField.value = String(revisedAct.chapterStart);
    if (chapterEndField instanceof HTMLInputElement)
      chapterEndField.value = String(revisedAct.chapterEnd);
  }

  async function applyQualityRecommendations() {
    if (
      !selected ||
      qualityInspection.status !== "complete" ||
      qualityRevisionPending
    )
      return;

    const outline = currentOutlineForInspection();
    setQualityRevisionPending(true);
    setFeedback("AI 正在依据质检建议修订本幕…");
    try {
      const response = await qualityRevisionAgent.submitNovelAgentTask({
        chapterId: selected.id,
        currentDraft: [
          `幕标题：${outline.title || "（未填写）"}`,
          `幕概述：${outline.summary || "（未填写）"}`,
          `当前章节范围：第 ${selected.chapterStart}–${selected.chapterEnd} 章`,
          "当前结构段：",
          ...outline.beats.map(
            (beat, index) =>
              `${index + 1}. ${beat.label || "未命名"}：${beat.content || "（未填写）"}`,
          ),
        ].join("\n"),
        optionCount: 1,
        plotTreeActId: selected.id,
        prompt: [
          `请作为《${project.name}》的剧情大纲编辑，按照以下 AI 质量检测建议直接修订当前${actLabel(selected, project.plotTree.acts.indexOf(selected))}。`,
          `质量总评：${qualityInspection.overallSummary}`,
          ...qualityInspection.items.map((item) =>
            [
              `${item.label}：${item.score}/100`,
              `得分依据：${item.findings.join("；") || "无"}`,
              `改进建议：${item.recommendations.join("；") || "无"}`,
            ].join("；"),
          ),
          "只处理有明确证据的质量问题；必须保持项目中已确认的角色、世界观、时间线与章节事实，不得新建角色、地点或世界观事实，也不得返回 artifactUpdates。保留有效内容，避免为改而改。",
          "修订后的全幕必须落实项目已有的叙事约束：主角推进须有明确当下目标、个人动机、可选方案与被迫选择，选择要留下不可被同一幕完全抵消的实际代价，并改变下一段或下一章的处境；不可把胜利、信息与关系修复写成无代价的两全结果。",
          "每位实际参与本幕关键行动的已有角色，都必须按其已确认的利益、恐惧、情感、风险与行为模式行动；不得只让角色认出线索、提供旧事或替主角指路。若没有足够证据补强角色动机，就保留原结构而不是编造。",
          "保持读者信息的已知、怀疑与未知边界：谜底、反转、伏笔回收只能在项目上下文和质检证据允许的时机推进，不能为修复结构而提前讲完设定。相邻结构段避免机械重复“发现线索→去下一处”；在不改变已确认事实的前提下，通过选择、对抗、失败、关系摩擦、兑现或后果形成差异化节奏。",
          "返回恰好一个 options 项，并且只返回合法 JSON、不得使用 Markdown。该 option 的 title 必须是修订后的完整幕标题；summary 是修订后的幕概述；chapterCount 是修订后本幕所需的 1–12 章总数，只有叙事负荷确实变化时才改变；beats 必须有 3–12 个有序结构段，每项均有 label 与 content。label 只能是“建置”“触发”“冲突”“转折”“高潮”“收束”之一，按该段实际剧情选择；类别可重复、无需凑齐六类、也不得把具体事件标题拼接进 label，具体事件写入 content。rationale 简述本次修改处理了哪些检测问题。",
        ].join("\n\n"),
        taskType: "revise-draft",
      });
      const option = response.result.options[0];
      const revisedBeats = option?.beats ?? [];
      if (
        !option?.title.trim() ||
        !option.summary.trim() ||
        revisedBeats.length < 3 ||
        revisedBeats.length > 12 ||
        revisedBeats.some(
          (beat) =>
            !STRUCTURAL_BEAT_CATEGORIES.includes(
              beat.label as (typeof STRUCTURAL_BEAT_CATEGORIES)[number],
            ),
        )
      ) {
        throw new Error("AI 未返回可应用的完整幕修订方案。");
      }

      const formData = new FormData();
      formData.set("actId", selected.id);
      formData.set("title", option.title);
      formData.set("summary", option.summary);
      formData.set("beats", JSON.stringify(revisedBeats));
      if (option.chapterCount)
        formData.set("chapterCount", String(option.chapterCount));
      const saved = await applyQualityRecommendationsAction(formData);
      if (saved.error || !saved.revisedAct || !saved.beats)
        throw new Error(saved.error ?? "未能保存 AI 修订后的幕信息。");

      setBeats(saved.beats);
      updateOutlineFields(saved.revisedAct);
      setEditingBeatId(null);
      setQualityDetailsVisible(false);
      setQualityInspection({ status: "idle" });
      setFeedback(
        saved.content ?? "已按 AI 质检建议修改本幕，请重新检测后确认。",
      );
      router.refresh();
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "按推荐修改失败，请稍后重试。",
      );
    } finally {
      setQualityRevisionPending(false);
    }
  }

  async function saveOutline() {
    const formData = outlineFormData();
    if (!formData || outlineSaveState === "saving") return;
    setOutlineSaveState("saving");
    try {
      const result = await saveActAction(formData);
      if (result.error) {
        setFeedback(result.error);
        setOutlineSaveState("idle");
        return;
      }
      setFeedback("");
      if (outlineSaveNoticeTimerRef.current) {
        clearTimeout(outlineSaveNoticeTimerRef.current);
      }
      setOutlineSaveState("saved");
      outlineSaveNoticeTimerRef.current = setTimeout(() => {
        setOutlineSaveState("idle");
        outlineSaveNoticeTimerRef.current = null;
      }, 2000);
      router.refresh();
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "保存幕信息失败，请重试。",
      );
      setOutlineSaveState("idle");
    }
  }

  async function applyFineTune() {
    if (!selected || fineTunePending || !instruction.trim()) return;

    const outline = currentOutlineForInspection();
    const requestedChange = instruction.trim();
    setFineTunePending(true);
    setFeedback("AI 正在按你的要求微调本幕…");
    try {
      const response = await qualityRevisionAgent.submitNovelAgentTask({
        chapterId: selected.id,
        currentDraft: [
          `幕标题：${outline.title || "（未填写）"}`,
          `幕概述：${outline.summary || "（未填写）"}`,
          `章节范围：第 ${selected.chapterStart}–${selected.chapterEnd} 章（微调时保持不变）`,
          "当前结构段：",
          ...outline.beats.map(
            (beat, index) =>
              `${index + 1}. ${beat.label || "未命名"}：${beat.content || "（未填写）"}`,
          ),
        ].join("\n"),
        optionCount: 1,
        plotTreeActId: selected.id,
        prompt: [
          `请作为《${project.name}》的剧情大纲编辑，根据作者要求对当前${actLabel(selected, project.plotTree.acts.indexOf(selected))}做小幅修订，并直接输出可保存的完整结果。`,
          `作者要求：${requestedChange}`,
          "只改动落实作者要求所必需的标题、概述和结构段；保留其余有效剧情、角色动机、世界观事实、时间线、章节范围与叙事方向。不得新增角色、地点、世界观事实或 artifactUpdates，也不得把微调扩大成重写整幕。",
          "只返回恰好一个 options 项的合法 JSON，不得使用 Markdown。option 的 title、summary 必须完整；chapterCount 必须等于当前幕章节数；beats 必须保留 3–12 个有序结构段，每项都有 label 与 content。label 只能是“建置”“触发”“冲突”“转折”“高潮”“收束”之一；rationale 用一句话说明如何落实作者要求。",
        ].join("\n\n"),
        taskType: "revise-draft",
      });
      const option = response.result.options[0];
      const revisedBeats = option?.beats ?? [];
      if (
        !option?.title.trim() ||
        !option.summary.trim() ||
        revisedBeats.length < 3 ||
        revisedBeats.length > 12 ||
        revisedBeats.some(
          (beat) =>
            !STRUCTURAL_BEAT_CATEGORIES.includes(
              beat.label as (typeof STRUCTURAL_BEAT_CATEGORIES)[number],
            ),
        )
      ) {
        throw new Error("AI 未返回可应用的完整幕微调方案。");
      }

      const formData = new FormData();
      formData.set("actId", selected.id);
      formData.set("instruction", requestedChange);
      formData.set("title", option.title);
      formData.set("summary", option.summary);
      formData.set("beats", JSON.stringify(revisedBeats));
      const saved = await fineTuneActAction(formData);
      if (saved.error || !saved.revisedAct || !saved.beats)
        throw new Error(saved.error ?? "未能保存 AI 微调后的幕信息。");

      setBeats(saved.beats);
      updateOutlineFields(saved.revisedAct);
      setEditingBeatId(null);
      setInstruction("");
      setQualityInspection({ status: "idle" });
      setFeedback(saved.content ?? "已按你的要求微调并保存本幕。");
      router.refresh();
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "AI 微调失败，请稍后重试。",
      );
    } finally {
      setFineTunePending(false);
    }
  }

  function finishBeatEditing(beatId: string) {
    const formData = outlineFormData();
    if (!formData) return;
    startTransition(async () => {
      const result = await saveActAction(formData);
      if (result.error) return setFeedback(result.error);
      setEditingBeatId((current) => (current === beatId ? null : current));
      setFeedback("结构段已保存。");
      router.refresh();
    });
  }

  function openActSettings() {
    setSettingsOpen(true);
    window.requestAnimationFrame(() => titleInputRef.current?.focus());
  }

  async function confirmOutline() {
    const formData = outlineFormData();
    if (!formData || !selected || confirmingOutline) return;
    // Keep the exact outline that passed quality review.  The follow-up archive
    // request must not read a different act if the author changes selection
    // while the confirmation save is still in flight.
    const confirmedOutline = currentOutlineForInspection();
    setConfirmingOutline(true);
    try {
      const inspection = await runQualityCheck();
      if (!inspection)
        return setFeedback(
          "AI 质量检测未完成，暂未确认大纲。请修复模型配置或稍后重试。",
        );
      const blocking = inspection.filter((item) => item.score < 70);
      if (blocking.length > 0) {
        setFeedback(
          `AI 质检提示：${blocking.map((item) => item.label).join("、")}低于 70 分；仍可确认，建议先查看并按需调整。`,
        );
      }
      const saved = await saveActAction(formData);
      if (saved.error) return setFeedback(saved.error);
      const confirmation = new FormData();
      confirmation.set("actId", selected.id);
      const confirmed = await confirmActAction(confirmation);
      if (confirmed.error) return setFeedback(confirmed.error);
      const confirmationMessage = confirmed.content ?? "大纲已确认。";
      setFeedback(`${confirmationMessage} 正在检查是否需要同步世界观。`);
      // World updates use a second model request.  Keeping it out of the
      // confirmation transition lets the finished quality report render at
      // once instead of waiting for this independent follow-up to return.
      void generateWorldUpdates(confirmedOutline).then((completed) => {
        setFeedback(
          completed
            ? `${confirmationMessage} 世界观更新检查已完成。`
            : `${confirmationMessage} 世界观更新暂未完成，可稍后重试。`,
        );
        router.refresh();
      });
    } finally {
      setConfirmingOutline(false);
    }
  }

  async function generateRecommendations(promptSuffix = "") {
    if (!selected) return;
    setRecommendationActId(selected.id);
    const extraRequirements = [promptSuffix, customDirection.trim()]
      .filter(Boolean)
      .join("；");
    try {
      await agent.submitNovelAgentTask({
        chapterId: selected.id,
        plotTreeActId: selected.id,
        optionCount: 3,
        prompt: [
          `为《${project.name}》的${actLabel(selected, project.plotTree.acts.indexOf(selected))}生成下一幕的三个剧情方向。`,
          `当前幕覆盖${actRange(selected)}，结构概要：${beats.map((beat) => `${beat.label}：${beat.content}`).join("；")}`,
          `故事进度：已规划 ${storyProgress.plannedChapterCount} 章；当前为${storyProgress.phase === "converging" ? "合流阶段" : storyProgress.phase === "finale" ? "终幕阶段" : "发展阶段"}；${storyProgress.remainingToMinimum === undefined ? "未设目标章节范围" : `距目标下限还差 ${storyProgress.remainingToMinimum} 章`}。`,
          `生成前连续性健康：${continuityHealth.score}/100。${continuityHealth.checks.length ? continuityHealth.checks.map((check) => `${check.severity === "blocking" ? "阻断" : check.severity === "warning" ? "注意" : "信息"}：${check.message}`).join("；") : "没有待处理的事实同步、索引或长线绑定问题。"}`,
          `作者终局目标：主线结果“${project.plotTree.storyContract.mainOutcome || "暂未设定"}”；主角最终状态“${project.plotTree.storyContract.protagonistDestination || "暂未设定"}”。必回收叙事线：${storyProgress.unresolvedRequiredThreadIds.length ? storyProgress.unresolvedRequiredThreadIds.join("、") : "无"}。`,
          "每个方向应给出可直接用作幕标题的 title，以及只描述本幕故事事实的 summary；不要在 title 或 summary 中写“核心变化”“下一幕转向”“连续性理由”等元说明。",
          `每个方向都必须给出 trajectory：continue、converge、finale 或 epilogue。${storyProgress.shouldOfferFinale ? "此阶段必须至少给出一个 finale 或 epilogue 方向；不要把前期未兑现的主线集中塞进最后一幕。" : "当前不应突然结局；优先推进或合流已建立的主线。"} 每个方向都必须给出 1–12 的整数 chapterCount，按事件数量、多线推进、冲突与转折密度、高潮和余波判断本幕所需章节数，不能沿用上一幕的固定章节数。每个方向还必须给出 3–12 个有序 beats，每项包含 label 和 content，按本幕实际事件组织；label 只能是“建置”“触发”“冲突”“转折”“高潮”“收束”之一，并按该段实际剧情选择。类别可重复、无需凑齐六类，也不允许把具体事件标题拼接进 label；具体事件写入 content。可以有多个冲突、多个转折、多个高潮或并行推进。另给出 0–8 项 longLineChanges，只填写本幕确实发生变化的长线；允许同一幕同时推进主线、情感线、世界观线及支线/伏笔/线索线，不要求一幕只推进一条。kind 只能是 main、growth、suspense、truth、relationship，分别对应主线、主角成长、悬疑线索、真相揭露、关系/情感线；每项必须含 title、change 和 threadIds。threadIds 只能引用上下文已有的叙事线 ID；必回收线未收束时，每个方向至少推进、变形或回收其中一条。不要为了凑齐类别而编造，允许为空。`,
          "每个方向提供 2–4 个简短且彼此有区分度的 tags，用来概括这个方向的独特剧情特征。只有确实产生需要写入项目档案的角色、地点、时间线或世界观事实时，才给出 artifactUpdates；没有更新时必须返回空数组。任何首次出现、拥有明确名称且会在本幕后持续参与剧情的角色或地点，必须附带对应 kind=character 或 kind=location 的 create-record（或 create-character / create-location）补丁；没有补丁就不得把它写成持续设定。一次性路人、无名群众和纯氛围地点无需建档。新角色的 fields 至少提供 name，并尽量提供 appearance、personality、backstory、motivation、behaviorPatterns；新地点的 fields 至少提供 name，并尽量提供 description、atmosphere、visualTags、connectedTo。采用该方向后会自动创建这些档案。不要直接生成正文。",
          '若项目中有未揭名角色，可在确有叙事必要时安排可靠揭名事件；并非每幕都必须揭名。揭名所在的 beat 必须明确写出“代称自称档案姓名”或有证据的可靠指认；该 beat 之前只能使用代称。安排揭名的方向必须附带 kind=character、targetId 为该角色精确 ID、risk=low、operations=[{op:"reveal-identity"}] 的 artifactUpdates；未安排可靠揭名时不得附带该补丁。',
          extraRequirements ? `用户额外要求：${extraRequirements}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        taskType: "plot-branches",
      });
      router.refresh();
    } catch {
      // The shared agent hook exposes the actionable error state.
    }
  }

  function generateNextActFromSelectedRecommendation() {
    if (!selected || !selectedDirection) return;

    run(
      generateNextActAction,
      {
        actId: selected.id,
        recommendationId: selectedDirection.id,
        recommendationTaskId: selectedDirection.taskId ?? "",
      },
      () => {
        setCustomDirection("");
        setSelectedDirection(null);
      },
    );
  }

  async function generateOpeningRecommendations() {
    if (openingPreparationPending || agent.isPending) return;
    setOpeningPreparationPending(true);

    try {
      if (storyContractSaveTimerRef.current) {
        clearTimeout(storyContractSaveTimerRef.current);
        storyContractSaveTimerRef.current = null;
      }

      const storyContract = storyContractDraftRef.current;
      setFeedback("正在保存故事目标与题材标签…");
      if (!(await saveStoryContractNow(storyContract))) return;
      await persistGenreTags(genreTags);

      await agent.submitNovelAgentTask({
        chapterId: "plot-tree-opening",
        optionCount: 3,
        prompt: buildOpeningSuggestionPrompt({
          genreTags,
          opening,
          openingStyle,
          projectName: project.name,
          storyContract,
        }),
        taskType: "plot-branches",
      });
      router.refresh();
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "起步建议生成失败，请重试。",
      );
    } finally {
      setOpeningPreparationPending(false);
    }
  }

  function persistGenreTags(nextTags: readonly string[]) {
    const tags = uniqueStarterTags(nextTags);
    const save = async () => {
      const formData = new FormData();
      formData.set("genreTags", tags.join("、"));
      const result = await saveGenreTagsAction(formData);
      if (result.error) throw new Error(result.error);
    };
    const queued = genreTagSaveQueueRef.current.then(save, save);
    genreTagSaveQueueRef.current = queued.catch(() => undefined);
    return queued;
  }

  function updatePersistedGenreTags(nextTags: readonly string[]) {
    const tags = uniqueStarterTags(nextTags);
    setGenreTags(tags);
    setGenreOptions((current) => Array.from(new Set([...current, ...tags])));
    clearRecommendationSelection();
    void persistGenreTags(tags).catch((error) => {
      setFeedback(
        error instanceof Error ? error.message : "作品标签保存失败，请重试。",
      );
    });
  }

  function toggleGenreTag(tag: string) {
    updatePersistedGenreTags(
      genreTags.includes(tag)
        ? genreTags.filter((item) => item !== tag)
        : [...genreTags, tag],
    );
  }

  function updateGenreTags(nextTags: string[]) {
    updatePersistedGenreTags(nextTags);
  }

  function removeGenreOption(tag: string) {
    setGenreOptions((current) => current.filter((item) => item !== tag));
    updatePersistedGenreTags(genreTags.filter((item) => item !== tag));
  }

  const storyGoalPanel = (
    <section
      aria-label="故事目标与终局"
      className="kv-story-contract-panel rounded-[18px] border border-slate-700/80 bg-slate-950/35 p-4 text-slate-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionLabel>故事目标与终局</SectionLabel>
          <p className="mt-1 text-sm text-slate-300">
            篇幅是预算，不是强制截断；每一幕应推进既有长线，才能自然走向结局。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="rounded-full border border-slate-600 px-2 py-1">
            已规划 {storyProgress.plannedChapterCount} 章
          </span>
          <span className="rounded-full border border-slate-600 px-2 py-1">
            {storyProgress.phase === "converging"
              ? "进入合流"
              : storyProgress.phase === "finale"
                ? "终幕流程"
                : storyProgress.phase === "completed"
                  ? "已完结"
                  : "正常推进"}
          </span>
        </div>
      </div>
      <details
        className="mt-4"
        open={storyGoalsOpen}
        onToggle={(event) => setStoryGoalsOpen(event.currentTarget.open)}
      >
        <summary className="cursor-pointer text-sm font-semibold text-amber-100">
          设定篇幅、预期结局与回收承诺
        </summary>
        <div className="kv-story-contract-panel__fields mt-4 grid gap-3 md:grid-cols-2">
          <div className="kv-story-contract-panel__field grid gap-1 text-sm">
            <span className="text-slate-300">篇幅模式</span>
            <SettingsSelect
              ariaLabel="篇幅模式"
              className="kv-story-contract-select"
              onValueChange={(lengthMode) => {
                const nextLengthMode =
                  lengthMode as PlotTreeStoryContract["lengthMode"];
                updateStoryContract(
                  nextLengthMode === "open"
                    ? {
                        lengthMode: nextLengthMode,
                        targetChapterMax: undefined,
                        targetChapterMin: undefined,
                      }
                    : { lengthMode: nextLengthMode },
                );
              }}
              options={[
                { label: "开放创作", value: "open" },
                { label: "目标章节范围", value: "target-range" },
              ]}
              value={storyContractDraft.lengthMode}
            />
            {storyContractDraft.lengthMode === "open" ||
            !hasValidChapterBudget ? (
              <p className="kv-story-contract-panel__budget-note text-sm text-amber-200">
                未设置章节预算
              </p>
            ) : null}
          </div>
          <label className="kv-story-contract-panel__field grid gap-1 text-sm">
            <span className="text-slate-300">预期结局</span>
            <SettingsSelect
              ariaLabel="预期结局"
              className="kv-story-contract-select"
              onValueChange={(endingMode) =>
                updateStoryContract({
                  endingMode: endingMode as PlotTreeStoryContract["endingMode"],
                })
              }
              options={[
                { label: "暂不设定", value: "author-decides" },
                { label: "封闭式结局", value: "closed" },
                { label: "开放式结局", value: "open" },
                { label: "系列第一部收束", value: "series" },
              ]}
              value={storyContractDraft.endingMode}
            />
          </label>
          {storyContractDraft.lengthMode === "target-range" ? (
            <div className="grid grid-cols-2 gap-3 md:col-span-2">
              <label className="grid gap-1 text-sm">
                <span className="text-slate-300">目标最少章节</span>
                <input
                  className="rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2"
                  inputMode="numeric"
                  max={10000}
                  min={1}
                  value={storyContractDraft.targetChapterMin ?? ""}
                  onChange={(event) =>
                    updateStoryContract({
                      targetChapterMin: Number(event.target.value) || undefined,
                    })
                  }
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-slate-300">目标最多章节</span>
                <input
                  className="rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2"
                  inputMode="numeric"
                  max={10000}
                  min={1}
                  value={storyContractDraft.targetChapterMax ?? ""}
                  onChange={(event) =>
                    updateStoryContract({
                      targetChapterMax: Number(event.target.value) || undefined,
                    })
                  }
                />
              </label>
            </div>
          ) : null}
          {hasValidChapterBudget ? (
            <div className="text-sm text-slate-300 md:col-span-2">
              {storyProgress.remainingToMinimum === undefined
                ? "章节预算将在保存后参与终局节奏判断"
                : `距目标下限还差 ${storyProgress.remainingToMinimum} 章`}
              {storyProgress.remainingToMaximum !== undefined
                ? ` · 距上限 ${storyProgress.remainingToMaximum} 章`
                : ""}
            </div>
          ) : null}
          <label className="grid gap-1 md:col-span-2">
            <span className="text-sm text-slate-300">主线最终结果</span>
            <textarea
              className="min-h-20 rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2"
              maxLength={2000}
              value={storyContractDraft.mainOutcome}
              onChange={(event) =>
                updateStoryContract({ mainOutcome: event.target.value })
              }
              placeholder="例如：主角必须找回钟塔的真相，并决定是否公开它。"
            />
          </label>
          <label className="grid gap-1 md:col-span-2">
            <span className="text-sm text-slate-300">主角最终状态</span>
            <textarea
              className="min-h-20 rounded-lg border border-slate-600 bg-slate-950/70 px-3 py-2"
              maxLength={2000}
              value={storyContractDraft.protagonistDestination}
              onChange={(event) =>
                updateStoryContract({
                  protagonistDestination: event.target.value,
                })
              }
              placeholder="例如：主角承担代价后成为新的守钟人。"
            />
          </label>
        </div>
        {project.narrativeThreads.some(
          (thread) => !isGeneratedActProgressThread(thread.id),
        ) ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {(["mustResolveThreadIds", "sequelThreadIds"] as const).map(
              (kind) => (
                <section key={kind}>
                  <h4 className="text-sm font-semibold text-slate-100">
                    {kind === "mustResolveThreadIds"
                      ? "本书必须回收"
                      : "留给续作"}
                  </h4>
                  <p className="mt-1 text-xs text-slate-400">
                    {kind === "mustResolveThreadIds"
                      ? "这些线会进入终局可达性检查。"
                      : "这些线不阻止本书完结。"}
                  </p>
                  <div className="mt-2 grid gap-2">
                    {project.narrativeThreads
                      .filter(
                        (thread) => !isGeneratedActProgressThread(thread.id),
                      )
                      .map((thread) => (
                        <label
                          key={thread.id}
                          className="flex gap-2 text-sm text-slate-200"
                        >
                          <input
                            type="checkbox"
                            checked={storyContractDraft[kind].includes(
                              thread.id,
                            )}
                            onChange={(event) =>
                              toggleStoryThread(
                                kind,
                                thread.id,
                                event.target.checked,
                              )
                            }
                          />
                          <span>
                            {thread.title || thread.id}{" "}
                            <small className="text-slate-400">
                              · {thread.status}
                            </small>
                          </span>
                        </label>
                      ))}
                  </div>
                </section>
              ),
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-400">
            暂无叙事线。可先在连续性工作台记录主线、情感线、线索线或承诺。
          </p>
        )}
        {storyProgress.unresolvedRequiredThreadIds.length ||
        storyProgress.missingRequiredThreadIds.length ? (
          <p className="mt-4 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm text-amber-100">
            终局检查：仍有 {storyProgress.unresolvedRequiredThreadIds.length}{" "}
            条必回收长线未收束
            {storyProgress.missingRequiredThreadIds.length
              ? `，另有 ${storyProgress.missingRequiredThreadIds.length} 条记录已不存在`
              : ""}
            。
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" disabled={pending} onClick={saveStoryContract}>
            {pending ? "保存中..." : "保存故事目标"}
          </Button>
          {project.plotTree.storyContract.endingStatus ===
          "finale-confirmed" ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => run(markStoryCompletedAction, {})}
            >
              标记全书完结
            </Button>
          ) : null}
          {project.plotTree.storyContract.endingStatus === "completed" ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => run(reopenStoryAction, {})}
            >
              重新开启故事
            </Button>
          ) : null}
        </div>
      </details>
    </section>
  );

  if (project.plotTree.acts.length === 0) {
    return (
      <section
        className="kv-plot-tree-empty kv-plot-tree-opening"
        aria-labelledby="plot-tree-opening-title"
      >
        <SectionLabel>第一卷 · 第一幕</SectionLabel>
        <h3 id="plot-tree-opening-title">为第一幕定调</h3>
        <p>
          先补充小说类别，再选择开篇方式；系统会自动加载对应观察点，AI
          会结合世界观和已有设定生成三条可采用的第一幕起步方向。
        </p>
        {storyGoalPanel}

        <section
          className="kv-plot-tree-opening__section"
          aria-labelledby="plot-tree-genre-title"
        >
          <div className="kv-plot-tree-opening__heading">
            <div>
              <h4 id="plot-tree-genre-title">题材标签</h4>
              <p>可多选；用于描述作品，不会强制故事走向或写法。</p>
            </div>
            {worldSuggestedGenres.length ? (
              <small>已按世界观推荐 {worldSuggestedGenres.join("、")}</small>
            ) : null}
          </div>
          <div
            className="kv-plot-tree-opening__genre-options"
            aria-label="小说类别候选"
          >
            {genreOptions.map((tag) => {
              const selectedTag = genreTags.includes(tag);
              return (
                <div key={tag} className={selectedTag ? "is-selected" : ""}>
                  <button
                    type="button"
                    className="kv-plot-tree-opening__genre-choice"
                    aria-pressed={selectedTag}
                    onClick={() => toggleGenreTag(tag)}
                  >
                    {tag}
                  </button>
                  <button
                    type="button"
                    className="kv-plot-tree-opening__genre-remove"
                    aria-label={`删除类别选项：${tag}`}
                    onClick={() => removeGenreOption(tag)}
                  >
                    <Cross1Icon aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <label className="kv-plot-tree-opening__tags">
            <span>已选类别</span>
            <TagsInputNoEdit
              tags={genreTags}
              onChange={updateGenreTags}
              disabled={agent.isPending || pending}
            />
          </label>
        </section>

        <section
          className="kv-plot-tree-opening__section"
          aria-labelledby="plot-tree-capability-title"
        >
          <div className="kv-plot-tree-opening__heading">
            <div>
              <h4 id="plot-tree-capability-title">自动加载的题材观察点</h4>
              <p>
                由已选小说类别自动匹配；只提供起步、正文和审校的观察角度，永远不覆盖项目事实、文风和你的指令。
              </p>
            </div>
          </div>
          <div
            className="kv-plot-tree-opening__capability-options"
            aria-label="已自动加载的题材能力包"
          >
            {visibleGenreCapabilityPacks.map((pack) => (
              <article
                key={pack.id}
                className="kv-plot-tree-opening__capability-card"
              >
                <strong>{pack.label}</strong>
                <p>{pack.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="kv-plot-tree-opening__section kv-plot-tree-opening__section--styles"
          aria-labelledby="plot-tree-opening-style-title"
        >
          <div className="kv-plot-tree-opening__heading">
            <div>
              <h4 id="plot-tree-opening-style-title">
                开篇方式 <span>（可跳过）</span>
              </h4>
              <p>不选时，AI 会根据类别与世界观判断更合适的切入方式。</p>
            </div>
          </div>
          <div
            className="kv-plot-tree-opening__style-options"
            aria-label="开篇方式候选"
          >
            {STARTER_OPENING_OPTIONS.map((style) => (
              <button
                key={style}
                type="button"
                className={openingStyle === style ? "is-selected" : ""}
                aria-pressed={openingStyle === style}
                onClick={() => {
                  setOpeningStyle((current) =>
                    current === style ? "" : style,
                  );
                  clearRecommendationSelection();
                }}
              >
                {style}
              </button>
            ))}
          </div>
        </section>

        {openingOptions.length ? (
          <div className="kv-plot-tree-opening-options">
            {openingOptions.map((option, optionIndex) => {
              const isSelected = selectedDirection?.id === option.id;
              return (
                <button
                  key={option.uiId}
                  type="button"
                  className={isSelected ? "is-selected" : ""}
                  aria-pressed={isSelected}
                  onClick={() =>
                    selectRecommendation(option, agent.taskId ?? undefined)
                  }
                >
                  <span>方向 {String.fromCharCode(65 + optionIndex)}</span>
                  <strong>{option.title}</strong>
                  <p>{option.summary}</p>
                  <small>
                    建议 {option.chapterCount ?? "自动估算"} 章 ·{" "}
                    {option.rationale}
                  </small>
                </button>
              );
            })}
          </div>
        ) : null}

        {openingHistory.length ? (
          <section
            className="kv-plot-tree-opening-history"
            aria-label="历史起步建议"
          >
            <button
              type="button"
              className="kv-plot-tree-history-toggle"
              aria-expanded={openingHistoryVisible}
              onClick={() => setOpeningHistoryVisible((current) => !current)}
            >
              {openingHistoryVisible
                ? "收起历史起步建议"
                : `历史起步建议（${openingHistory.length}）`}
            </button>
            {openingHistoryVisible ? (
              <div className="kv-plot-tree-history">
                {openingHistory.map(({ task, result }) => (
                  <article key={task.id}>
                    <strong>
                      {new Date(task.createdAt).toLocaleString("zh-CN", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </strong>
                    <span>
                      {result.options.length} 条建议 · 点击方向即可采用
                    </span>
                    <p>{task.prompt}</p>
                    <div className="kv-plot-tree-history__options">
                      {result.options.map((option) => {
                        const isSelected =
                          selectedDirection?.id === option.id &&
                          selectedDirection.taskId === task.id;
                        const assetTags = optionDirectionTags(
                          option,
                          project.artifactPatchHistory.filter(
                            (patch) => patch.taskId === task.id,
                          ),
                          option.id,
                        );
                        return (
                          <button
                            key={option.id}
                            type="button"
                            className={isSelected ? "is-selected" : ""}
                            aria-pressed={isSelected}
                            onClick={() =>
                              selectHistoricalOpeningRecommendation(
                                option,
                                task,
                                task.id,
                              )
                            }
                          >
                            <b>{option.title}</b>
                            <small>{option.summary}</small>
                            {option.chapterCount ? (
                              <em className="kv-plot-tree-direction-chapters">
                                建议 {option.chapterCount} 章
                              </em>
                            ) : null}
                            {assetTags.length ? (
                              <span className="kv-plot-tree-direction-tags">
                                {assetTags.map((tag) => (
                                  <i key={tag}>{tag}</i>
                                ))}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {agent.error ? (
          <p className="kv-plot-tree-feedback" role="alert">
            {agent.error}
          </p>
        ) : null}

        <div className="kv-plot-tree-opening-actions">
          <Button
            type="button"
            disabled={openingPreparationPending || agent.isPending}
            aria-busy={openingPreparationPending || agent.isPending}
            onClick={() => void generateOpeningRecommendations()}
          >
            {openingPreparationPending || agent.isPending ? (
              <ReloadIcon aria-hidden="true" className="animate-spin" />
            ) : (
              <LightningBoltIcon aria-hidden="true" />
            )}
            {openingPreparationPending
              ? "正在保存故事目标"
              : agent.isPending
                ? "正在生成起步建议"
                : openingOptions.length
                  ? "重新生成起步建议"
                  : "生成第一幕起步建议"}
          </Button>
          <label className="kv-plot-tree-inline-field">
            <span className="sr-only">自定义第一幕构想</span>
            <input
              value={opening}
              onChange={(event) => {
                setOpening(event.target.value);
                clearRecommendationSelection();
              }}
              maxLength={5000}
              placeholder="输入第一幕构想，三条建议都会据此生成"
            />
          </label>
          <Button
            type="button"
            disabled={
              pending || (!selectedDirection && opening.trim().length < 5)
            }
            onClick={() =>
              run(
                createFirstActAction,
                selectedDirection
                  ? {
                      genreTags: genreTags.join("、"),
                      recommendationBeats: JSON.stringify(
                        selectedDirection.beats ?? [],
                      ),
                      recommendationChapterCount: selectedDirection.chapterCount
                        ? String(selectedDirection.chapterCount)
                        : "",
                      recommendationId: selectedDirection.id,
                      recommendationTaskId: selectedDirection.taskId ?? "",
                      recommendationSummary: selectedDirection.summary,
                      recommendationTitle: selectedDirection.title,
                    }
                  : { genreTags: genreTags.join("、"), opening },
                () => {
                  setOpening("");
                  setSelectedDirection(null);
                  agent.dismissWorkspace();
                },
              )
            }
          >
            {pending ? "正在创建第一幕" : "采用并生成第一幕"}
          </Button>
        </div>
        {feedback ? (
          <p className="kv-plot-tree-feedback" role="status">
            {feedback}
          </p>
        ) : null}
      </section>
    );
  }

  if (!selected) return null;
  const selectedIndex = project.plotTree.acts.indexOf(selected);
  const hasImmediateNext =
    selectedIndex >= 0 && Boolean(project.plotTree.acts[selectedIndex + 1]);
  const terminalNextActBlocked =
    storyProgress.blocksNextAct ||
    project.plotTree.storyContract.finalActId === selected.id;
  const nextRecommendationLabel = storyProgress.shouldOfferFinale
    ? "生成收束/终幕建议"
    : "生成下一幕建议";
  const persistedProseGeneration = selected.proseGeneration;
  const isProseGenerationRunning =
    Boolean(proseGeneration) || persistedProseGeneration?.status === "running";
  const isProseGenerationStatusResolving =
    proseGenerationStatusActId !== selected.id;
  const isProseGenerationActionPending =
    isProseGenerationRunning || isProseGenerationStatusResolving;
  const selectedOutlineConfirmed = hasConfirmedPlotTreeOutline(
    project,
    selected,
  );

  return (
    <div className="kv-plot-tree-workspace kv-plot-tree-workspace--act-studio">
      <aside
        className="kv-plot-tree-nav"
        aria-label="卷与幕"
        onContextMenuCapture={(event) => {
          const target = event.target as HTMLElement;
          const volumeElement = target.closest<HTMLElement>(
            "[data-plot-tree-volume]",
          );
          if (!volumeElement) return;
          event.preventDefault();
          event.stopPropagation();
          const actId = target.closest<HTMLElement>("[data-plot-tree-act]")
            ?.dataset.plotTreeAct;
          setVolumeMenu({
            volumeId: volumeElement.dataset.plotTreeVolume ?? "",
            actId,
            x: event.clientX,
            y: event.clientY,
          });
        }}
      >
        <div className="kv-plot-tree-nav__head">
          <SectionLabel className="kv-plot-tree-nav__title">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M8 2v4m0 0L4.5 9.5M8 6l3.5 3.5M4.5 9.5v3m7-3v3"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.25"
              />
              <circle cx="8" cy="2" r="1.25" fill="currentColor" />
              <circle cx="4.5" cy="13" r="1.25" fill="currentColor" />
              <circle cx="11.5" cy="13" r="1.25" fill="currentColor" />
            </svg>
            <span>剧情树</span>
          </SectionLabel>
        </div>
        {volumes.map((volume) => {
          const acts = project.plotTree.acts.filter(
            (act) => act.volumeId === volume.id,
          );
          const expanded = volumeExpansion[volume.id] !== false;
          return (
            <section
              className={`kv-plot-tree-volume${expanded ? " is-expanded" : " is-collapsed"}`}
              data-plot-tree-volume={volume.id}
              key={volume.id}
            >
              <div className="kv-plot-tree-volume__label">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`plot-tree-volume-${volume.id}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleVolume(volume.id);
                  }}
                >
                  <ChevronDownIcon /> <strong>{volume.title}</strong>
                </button>
                <em>{acts.length} 幕</em>
              </div>
              <ol
                id={`plot-tree-volume-${volume.id}`}
                className={expanded ? "is-expanded" : "is-collapsed"}
                aria-hidden={!expanded}
              >
                {acts.map((act) => {
                  const index = project.plotTree.acts.indexOf(act);
                  const proseCreated = proseCreatedActIds.has(act.id);
                  const proseRunning =
                    act.proseGeneration?.status === "running";
                  return (
                    <li data-plot-tree-act={act.id} key={act.id}>
                      <Button
                        type="button"
                        variant="ghost"
                        className={act.id === selected.id ? "is-selected" : ""}
                        onClick={() => selectAct(act)}
                      >
                        <span
                          className={`kv-plot-tree-act-status${proseCreated ? " is-created" : ""}`}
                          aria-label={
                            proseCreated
                              ? "已生成章节"
                              : proseRunning
                                ? "章节生成中"
                                : "尚未生成章节"
                          }
                        >
                          {proseCreated ? (
                            <CheckCircledIcon />
                          ) : (
                            <DotFilledIcon />
                          )}
                        </span>
                        <strong>{actLabel(act, index)}</strong>
                        <small>
                          {actRange(act)} ·{" "}
                          {proseCreated
                            ? "章节已生成"
                            : proseRunning
                              ? "正文生成中"
                              : hasConfirmedPlotTreeOutline(project, act)
                                ? "可生成正文"
                                : "待确认"}
                        </small>
                      </Button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        <Button
          type="button"
          variant="outline"
          className="kv-plot-tree-nav__new"
          disabled={pending}
          onClick={() => run(createVolumeAction, {})}
        >
          <PlusIcon /> 新增卷
        </Button>
      </aside>

      {typeof document !== "undefined" && volumeMenu
        ? createPortal(
            <div
              ref={volumeMenuRef}
              className="kv-plot-tree-volume-menu"
              role="menu"
              style={{ left: volumeMenu.x, top: volumeMenu.y }}
              onContextMenu={(event) => event.preventDefault()}
            >
              {volumeMenu.actId ? (
                <button
                  type="button"
                  role="menuitem"
                  className="is-danger"
                  onClick={() => {
                    const act = project.plotTree.acts.find(
                      (entry) => entry.id === volumeMenu.actId,
                    );
                    const chapterCount = project.chapters.filter(
                      (chapter) => chapter.plotTreeActId === volumeMenu.actId,
                    ).length;
                    setDeleteTarget({
                      actId: volumeMenu.actId ?? "",
                      description: `将删除 ${chapterCount} 个关联章节工作区；此操作不能撤销。`,
                      kind: "act",
                      title: act
                        ? actLabel(act, project.plotTree.acts.indexOf(act))
                        : "此幕",
                    });
                    setVolumeMenu(null);
                  }}
                >
                  <TrashIcon /> 删除幕
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => {
                  const volume = volumes.find(
                    (entry) => entry.id === volumeMenu.volumeId,
                  );
                  const actCount = project.plotTree.acts.filter(
                    (act) => act.volumeId === volumeMenu.volumeId,
                  ).length;
                  const chapterCount = project.chapters.filter((chapter) =>
                    project.plotTree.acts.some(
                      (act) =>
                        act.volumeId === volumeMenu.volumeId &&
                        act.id === chapter.plotTreeActId,
                    ),
                  ).length;
                  setDeleteTarget({
                    description: `将删除其中 ${actCount} 幕及 ${chapterCount} 个关联章节工作区；此操作不能撤销。`,
                    kind: "volume",
                    title: volume?.title ?? "此卷",
                    volumeId: volumeMenu.volumeId,
                  });
                  setVolumeMenu(null);
                }}
              >
                <TrashIcon /> 删除卷
              </button>
            </div>,
            document.body,
          )
        : null}

      <section className="kv-plot-tree-detail" aria-label="剧情幕详情">
        {storyGoalPanel}
        <header className="kv-plot-tree-detail__eyebrow">
          <div>
            <h3>{actLabel(selected, selectedIndex)}</h3>
            <div className="kv-plot-tree-meta">
              <span>{beats.length} 个结构段</span>
              <span>{actRange(selected)}</span>
              <span className={selectedOutlineConfirmed ? "is-confirmed" : ""}>
                {selectedOutlineConfirmed ? "已确认" : "待完善"}
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="kv-plot-tree-act-edit-trigger"
            aria-label="编辑幕信息"
            title="编辑幕信息"
            onClick={openActSettings}
          >
            <Pencil1Icon />
            <span className="sr-only">编辑幕信息</span>
          </Button>
        </header>

        <div className="kv-plot-tree-toolbar" aria-label="本幕操作">
          <Button
            type="button"
            variant="outline"
            onClick={() => tuneInputRef.current?.focus()}
          >
            <MixerHorizontalIcon /> 微调大纲
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={agent.isPending || terminalNextActBlocked}
            onClick={() => void generateRecommendations()}
          >
            <LightningBoltIcon /> {nextRecommendationLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={
              qualityInspection.status === "running" || qualityAgent.isPending
            }
            aria-busy={
              qualityInspection.status === "running" || qualityAgent.isPending
            }
            onClick={() => void runQualityCheck()}
          >
            {qualityInspection.status === "running" ||
            qualityAgent.isPending ? (
              <ReloadIcon aria-hidden="true" className="animate-spin" />
            ) : (
              <CheckCircledIcon aria-hidden="true" />
            )}
            {qualityInspection.status === "running" || qualityAgent.isPending
              ? "AI 正在检测"
              : "AI 质量检测"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={worldAgent.isPending}
            onClick={() => {
              void generateWorldUpdates();
              inspectorRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
          >
            <ReloadIcon /> {worldAgent.isPending ? "正在生成" : "世界观更新"}
          </Button>
        </div>

        <form
          className="kv-plot-tree-editor"
          ref={editorRef}
          onSubmit={(event) => {
            event.preventDefault();
            void saveOutline();
          }}
        >
          <details
            className="kv-plot-tree-act-settings"
            open={settingsOpen}
            onToggle={(event) => setSettingsOpen(event.currentTarget.open)}
          >
            <summary>编辑幕信息与章节范围</summary>
            <Button
              type="button"
              variant="outline"
              className="kv-plot-tree-act-save"
              disabled={outlineSaveState === "saving"}
              aria-busy={outlineSaveState === "saving"}
              onClick={() => void saveOutline()}
            >
              {outlineSaveState === "saving"
                ? "保存中..."
                : outlineSaveState === "saved"
                  ? "已保存"
                  : "保存"}
            </Button>
            {outlineSaveState === "saved" ? (
              <output
                className="kv-plot-tree-act-save-status"
                aria-live="polite"
              >
                保存成功
              </output>
            ) : null}
            <div className="kv-plot-tree-act-settings__grid">
              <label className="kv-plot-tree-act-settings__field">
                <span>幕标题</span>
                <input
                  ref={titleInputRef}
                  name="title"
                  defaultValue={selected.title}
                  key={`${selected.id}:${selected.updatedAt}:title`}
                  maxLength={120}
                  onChange={() => setQualityInspection({ status: "idle" })}
                />
              </label>
              <label className="kv-plot-tree-act-settings__field kv-plot-tree-act-settings__field--summary">
                <span>幕概述</span>
                <textarea
                  name="summary"
                  defaultValue={selected.summary}
                  key={`${selected.id}:${selected.updatedAt}:summary`}
                  maxLength={5000}
                  onChange={() => setQualityInspection({ status: "idle" })}
                />
              </label>
              <section
                className="kv-plot-tree-range"
                aria-label="本幕章节范围"
                key={`${selected.id}:${selected.updatedAt}:range`}
              >
                <strong>本幕章节范围</strong>
                <div className="kv-plot-tree-range__fields">
                  <label>
                    <span>起始章</span>
                    <input
                      aria-label="起始章"
                      className="kv-plot-tree-range__input"
                      defaultValue={selected.chapterStart}
                      inputMode="numeric"
                      min={1}
                      name="chapterStart"
                      pattern="[0-9]*"
                      role="spinbutton"
                      type="text"
                      onChange={(event) => {
                        event.currentTarget.value = event.currentTarget.value
                          .replace(/\D/gu, "")
                          .slice(0, 4);
                      }}
                    />
                  </label>
                  <span
                    className="kv-plot-tree-range__separator"
                    aria-hidden="true"
                  >
                    至
                  </span>
                  <label>
                    <span>结束章</span>
                    <input
                      aria-label="结束章"
                      className="kv-plot-tree-range__input"
                      defaultValue={selected.chapterEnd}
                      inputMode="numeric"
                      min={1}
                      name="chapterEnd"
                      pattern="[0-9]*"
                      role="spinbutton"
                      type="text"
                      onChange={(event) => {
                        event.currentTarget.value = event.currentTarget.value
                          .replace(/\D/gu, "")
                          .slice(0, 4);
                      }}
                    />
                  </label>
                </div>
              </section>
            </div>
          </details>
          <div className="kv-plot-tree-structure__head">
            <div>
              <SectionLabel>本幕结构段</SectionLabel>
              <span>（可编辑）</span>
            </div>
            <div>
              <span>{beats.length} 段结构</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQualityInspection({ status: "idle" });
                  setBeats((current) => [
                    ...current,
                    {
                      id: `local-beat-${Date.now()}`,
                      label: "新结构段",
                      content: "",
                    },
                  ]);
                }}
              >
                <PlusIcon /> 添加结构段
              </Button>
            </div>
          </div>
          <div className="kv-plot-tree-beats">
            {beats.map((beat, index) => {
              const isEditing = editingBeatId === beat.id;
              return (
                <article
                  className={`kv-plot-tree-beat${isEditing ? " is-editing" : ""}`}
                  key={beat.id}
                >
                  <div className="kv-plot-tree-beat__lead">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    {isEditing ? (
                      <input
                        aria-label={`第 ${index + 1} 个结构段名称`}
                        value={beat.label}
                        maxLength={60}
                        onChange={(event) =>
                          updateBeat(beat.id, { label: event.target.value })
                        }
                      />
                    ) : (
                      <strong>{beat.label}</strong>
                    )}
                  </div>
                  <div className="kv-plot-tree-beat__content">
                    {isEditing ? (
                      <textarea
                        aria-label={`${beat.label || "结构段"}内容`}
                        value={beat.content}
                        maxLength={5000}
                        onChange={(event) =>
                          updateBeat(beat.id, { content: event.target.value })
                        }
                        placeholder="写下这一段发生的关键变化、人物行动或结果。"
                      />
                    ) : (
                      <p>{beat.content || "尚未填写这一结构段的剧情变化。"}</p>
                    )}
                  </div>
                  {isEditing ? (
                    <div
                      className="kv-plot-tree-beat__positions"
                      aria-label={`${beat.label}位置调整`}
                    >
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveBeat(index, -1)}
                      >
                        <ChevronUpIcon />
                        <span className="sr-only">上移</span>
                      </button>
                      <button
                        type="button"
                        disabled={index === beats.length - 1}
                        onClick={() => moveBeat(index, 1)}
                      >
                        <ChevronDownIcon />
                        <span className="sr-only">下移</span>
                      </button>
                    </div>
                  ) : null}
                  <div
                    className="kv-plot-tree-beat__actions"
                    aria-label={`${beat.label}编辑`}
                  >
                    <button
                      type="button"
                      className="kv-plot-tree-beat__edit"
                      disabled={isEditing && pending}
                      aria-busy={isEditing && pending}
                      onClick={() => {
                        if (isEditing) {
                          finishBeatEditing(beat.id);
                          return;
                        }
                        setEditingBeatId(beat.id);
                      }}
                    >
                      {isEditing ? <CheckCircledIcon /> : <Pencil1Icon />}
                      <span>{isEditing ? "完成" : "编辑"}</span>
                    </button>
                    {isEditing ? (
                      <button
                        type="button"
                        className="kv-plot-tree-beat__delete"
                        disabled={beats.length <= 3}
                        onClick={() => {
                          setQualityInspection({ status: "idle" });
                          setBeats((current) =>
                            current.filter((item) => item.id !== beat.id),
                          );
                          setEditingBeatId(null);
                        }}
                      >
                        <TrashIcon />
                        <span className="sr-only">删除</span>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="kv-plot-tree-tune">
            <MixerHorizontalIcon />
            <label className="kv-plot-tree-inline-field">
              <span className="sr-only">微调本幕大纲</span>
              <input
                ref={tuneInputRef}
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                placeholder="例如：让转折提前，并让收束留下更明确的代价"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={
                pending ||
                fineTunePending ||
                qualityRevisionAgent.isPending ||
                !instruction.trim()
              }
              aria-busy={fineTunePending || qualityRevisionAgent.isPending}
              onClick={() => void applyFineTune()}
            >
              {fineTunePending || qualityRevisionAgent.isPending
                ? "AI 微调中"
                : "应用微调"}
            </Button>
            <Button type="submit" variant="ghost" disabled={pending}>
              保存草稿
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!generatedSelectedChapters.length}
              onClick={() => setNarrativeRhythmReportVisible(true)}
            >
              叙事节奏与重复报告
            </Button>
          </div>
        </form>

        <section className="kv-plot-tree-next" aria-label="下一幕推荐">
          <div className="kv-plot-tree-next__head">
            <div>
              <SectionLabel>下一幕推荐</SectionLabel>
            </div>
            <button
              type="button"
              className="kv-plot-tree-history-toggle"
              onClick={() => setHistoryVisible((current) => !current)}
            >
              {historyVisible
                ? "收起历史"
                : `查看历史推荐${history.length ? `（${history.length}）` : ""}`}
            </button>
          </div>
          {historyVisible && history.length ? (
            <div className="kv-plot-tree-history" aria-label="历史推荐批次">
              {history.map(({ batch, task, result }) => (
                <article key={batch.taskId}>
                  <strong>
                    {new Date(batch.createdAt).toLocaleString("zh-CN", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </strong>
                  <p>{task.prompt}</p>
                  <span>
                    {result.options.length} 条推荐 · 点击方案即可再次采用
                  </span>
                  <div className="kv-plot-tree-history__options">
                    {result.options.map((option) => {
                      const isSelected =
                        selectedDirection?.id === option.id &&
                        selectedDirection.taskId === batch.taskId;
                      const assetTags = optionDirectionTags(
                        option,
                        project.artifactPatchHistory.filter(
                          (patch) => patch.taskId === batch.taskId,
                        ),
                        option.id,
                      );
                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={isSelected ? "is-selected" : ""}
                          aria-pressed={isSelected}
                          onClick={() =>
                            selectRecommendation(option, batch.taskId)
                          }
                        >
                          <b>{option.title}</b>
                          <small>{option.summary}</small>
                          {option.chapterCount ? (
                            <em className="kv-plot-tree-direction-chapters">
                              建议 {option.chapterCount} 章
                            </em>
                          ) : null}
                          {assetTags.length ? (
                            <span className="kv-plot-tree-direction-tags">
                              {assetTags.map((tag) => (
                                <i key={tag}>{tag}</i>
                              ))}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          {agent.isPending ? (
            <p className="kv-plot-tree-agent-state">
              正在读取项目上下文，生成新的剧情方向…
            </p>
          ) : null}
          {agent.error ? (
            <p className="kv-plot-tree-agent-error" role="alert">
              {agent.error}
            </p>
          ) : null}
          {selectedOptions.length ? (
            <div className="kv-plot-tree-directions">
              {selectedOptions.map((option, optionIndex) => {
                const isSelected =
                  selectedDirection?.id === option.id &&
                  selectedDirection.taskId === (agent.taskId ?? undefined);
                const assetTags = optionDirectionTags(
                  option,
                  recommendationPatches,
                  option.id,
                );
                return (
                  <button
                    key={option.uiId}
                    type="button"
                    className={isSelected ? "is-selected" : ""}
                    aria-pressed={isSelected}
                    onClick={() =>
                      selectRecommendation(option, agent.taskId ?? undefined)
                    }
                  >
                    <span>方向 {String.fromCharCode(65 + optionIndex)}</span>
                    <strong>{option.title}</strong>
                    <p>{option.summary}</p>
                    <small>
                      建议 {option.chapterCount ?? "自动估算"} 章 · 推荐理由：
                      {option.rationale}
                    </small>
                    {assetTags.length ? (
                      <span className="kv-plot-tree-direction-tags">
                        {assetTags.map((tag) => (
                          <i key={tag}>{tag}</i>
                        ))}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="kv-plot-tree-recommendation-actions">
            <Button
              type="button"
              variant="outline"
              disabled={agent.isPending || terminalNextActBlocked}
              onClick={() =>
                void generateRecommendations(
                  "请提供一批与此前差异更明显的方向。",
                )
              }
            >
              <ReloadIcon /> {selectedOptions.length ? "继续推荐" : "生成推荐"}
            </Button>
            <label className="kv-plot-tree-inline-field">
              <span className="sr-only">补充下一幕推荐偏好</span>
              <input
                value={customDirection}
                disabled={terminalNextActBlocked}
                onChange={(event) => setCustomDirection(event.target.value)}
                placeholder="补充偏好，影响推荐生成"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={pending || !selectedDirection || terminalNextActBlocked}
              onClick={generateNextActFromSelectedRecommendation}
            >
              {selectedDirection?.trajectory === "finale"
                ? "采用为终幕"
                : hasImmediateNext
                  ? "重新生成下一幕"
                  : "生成下一幕"}
            </Button>
            <Button
              type="button"
              className="kv-plot-tree-confirm-action"
              disabled={
                pending ||
                confirmingOutline ||
                qualityAgent.isPending ||
                worldAgent.isPending ||
                beats.length < 3
              }
              aria-busy={confirmingOutline || worldAgent.isPending}
              onClick={() => void confirmOutline()}
            >
              {confirmingOutline || worldAgent.isPending ? (
                <ReloadIcon aria-hidden="true" className="animate-spin" />
              ) : (
                <CheckCircledIcon aria-hidden="true" />
              )}
              {confirmingOutline
                ? "正在质检并确认大纲"
                : worldAgent.isPending
                  ? "正在同步世界观"
                  : selected.storyPhase === "finale"
                    ? "确认终幕大纲"
                    : "质检并确认大纲"}
            </Button>
            <Button
              type="button"
              className="kv-plot-tree-prose-action"
              disabled={
                !selectedOutlineConfirmed || isProseGenerationActionPending
              }
              aria-busy={isProseGenerationRunning}
              onClick={() => void generateActChapterProse()}
            >
              {selectedOutlineConfirmed ? (
                <>
                  {isProseGenerationRunning ? (
                    <ReloadIcon aria-hidden="true" className="animate-spin" />
                  ) : (
                    <Pencil1Icon />
                  )}{" "}
                  {isProseGenerationRunning ? "正在生成" : "生成章节正文"}
                </>
              ) : (
                <>
                  <LockClosedIcon /> 生成章节正文
                </>
              )}
            </Button>
            <Button
              ref={generationRecordTriggerRef}
              type="button"
              className="kv-plot-tree-confirm-action"
              aria-haspopup="dialog"
              onClick={() => setGenerationRecordsVisible(true)}
            >
              生成记录
              {selectedGenerationRecords.length
                ? `（${selectedGenerationRecords.length}）`
                : ""}
            </Button>
          </div>
          {generatedSelectedChapters.length ? (
            <section
              className="kv-plot-tree-chapter-regenerate"
              aria-label="指定章节重新生成"
            >
              <strong>指定章节重新生成</strong>
              <div className="kv-plot-tree-chapter-regenerate__controls">
                <Select.Root
                  value={singleChapterId}
                  onValueChange={setSingleChapterId}
                >
                  <Select.Trigger
                    className="kv-plot-tree-chapter-regenerate__trigger"
                    aria-label="选择要重新生成的章节"
                  >
                    <Select.Value placeholder="选择章节" />
                    <Select.Icon>
                      <ChevronDownIcon aria-hidden="true" />
                    </Select.Icon>
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Content
                      className="kv-plot-tree-chapter-regenerate__content"
                      position="popper"
                      sideOffset={5}
                    >
                      <Select.Viewport>
                        {generatedSelectedChapters.map((chapter) => (
                          <Select.Item
                            className="kv-plot-tree-chapter-regenerate__item"
                            key={chapter.id}
                            value={chapter.id}
                          >
                            <Select.ItemText>
                              第{" "}
                              {selected.chapterStart +
                                selectedChapters.indexOf(chapter)}{" "}
                              章：{chapter.title || "未命名章节"}
                            </Select.ItemText>
                            <Select.ItemIndicator>
                              <CheckIcon aria-hidden="true" />
                            </Select.ItemIndicator>
                          </Select.Item>
                        ))}
                      </Select.Viewport>
                    </Select.Content>
                  </Select.Portal>
                </Select.Root>
                <Button
                  type="button"
                  variant="outline"
                  className="kv-plot-tree-chapter-regenerate__action"
                  disabled={
                    !selectedOutlineConfirmed ||
                    isProseGenerationActionPending ||
                    !singleChapterId ||
                    Boolean(singleChapterRegeneratingId)
                  }
                  aria-busy={Boolean(singleChapterRegeneratingId)}
                  onClick={() => void regenerateSingleChapter()}
                >
                  {singleChapterRegeneratingId ? (
                    <ReloadIcon aria-hidden="true" className="animate-spin" />
                  ) : (
                    <ReloadIcon aria-hidden="true" />
                  )}
                  {singleChapterRegeneratingId
                    ? "正在重新生成"
                    : "重新生成本章"}
                </Button>
              </div>
            </section>
          ) : null}
        </section>
        {feedback ? (
          <p className="kv-plot-tree-feedback" role="status">
            {feedback}
          </p>
        ) : null}
      </section>

      <aside
        className="kv-plot-tree-inspector"
        ref={inspectorRef}
        aria-label="质量检查与世界观更新"
      >
        <section>
          <div className="kv-plot-tree-inspector__head kv-plot-tree-inspector__head--quality">
            <div>
              <SectionLabel>质量检查</SectionLabel>
            </div>
            {qualityInspection.status === "running" ? (
              <span className="kv-plot-tree-check-state">AI 检测中</span>
            ) : null}
            {qualityInspection.status === "complete" ? (
              <span className="kv-plot-tree-check-state is-complete">
                AI 检测完成
              </span>
            ) : null}
            <span className="kv-plot-tree-check-state">
              连续性 {continuityHealth.score}/100
            </span>
          </div>
          {qualityInspection.status === "complete" ? (
            <>
              {qualityInspection.items.map((item) => (
                <article
                  className={item.score >= 80 ? "is-good" : "is-needs-work"}
                  key={item.label}
                >
                  <div>
                    <strong>{item.label}</strong>
                    <b>
                      {item.score}
                      <small>/100</small>
                    </b>
                  </div>
                  <i>
                    <span style={{ width: `${item.score}%` }} />
                  </i>
                </article>
              ))}
            </>
          ) : (
            <div className="kv-plot-tree-quality-idle">
              <strong>
                {qualityInspection.status === "running"
                  ? "AI 正在检查"
                  : qualityInspection.status === "error"
                    ? "检测未完成"
                    : "尚未检测"}
              </strong>
              <p>
                {qualityInspection.status === "running"
                  ? "正在结合项目脉络、角色档案、世界观、时间线与硬规则进行审阅。"
                  : qualityInspection.status === "error"
                    ? qualityInspection.message
                    : "使用上方“AI 质量检测”对当前幕进行上下文深度审阅。"}
              </p>
            </div>
          )}
          {qualityInspection.status === "complete" ? (
            <div className="kv-plot-tree-quality-actions">
              <button
                ref={qualityDetailTriggerRef}
                type="button"
                className="kv-plot-tree-detail-link"
                aria-haspopup="dialog"
                onClick={() => setQualityDetailsVisible(true)}
              >
                查看检测说明
              </button>
              <Button
                type="button"
                variant="outline"
                className="kv-plot-tree-quality-revise"
                disabled={
                  qualityRevisionPending || qualityRevisionAgent.isPending
                }
                aria-busy={
                  qualityRevisionPending || qualityRevisionAgent.isPending
                }
                onClick={() => void applyQualityRecommendations()}
              >
                {qualityRevisionPending || qualityRevisionAgent.isPending ? (
                  <ReloadIcon aria-hidden="true" className="animate-spin" />
                ) : (
                  <Pencil1Icon aria-hidden="true" />
                )}
                {qualityRevisionPending || qualityRevisionAgent.isPending
                  ? "正在修改"
                  : "按推荐修改"}
              </Button>
            </div>
          ) : null}
        </section>
        <section className="kv-plot-tree-world-update">
          <div className="kv-plot-tree-inspector__head kv-plot-tree-world-update__head">
            <SectionLabel>世界观更新建议</SectionLabel>
            <span
              className={`kv-plot-tree-patch-state${worldAgent.isPending || worldUpdateStatus === "running" ? " is-pending" : worldUpdateStatus === "none" ? " is-none" : ""}`}
            >
              {worldAgent.isPending || worldUpdateStatus === "running"
                ? "生成中"
                : worldPatches.some((patch) => patch.status === "proposed")
                  ? "待确认更新"
                  : worldUpdateStatus === "complete"
                    ? "已更新"
                    : worldUpdateStatus === "none"
                      ? "无需更新"
                      : worldUpdateStatus === "ready"
                        ? "待确认更新"
                        : "待生成"}
            </span>
          </div>
          {!worldPatches.length ? (
            worldUpdateStatus === "none" ? (
              <p className="kv-plot-tree-inspector__note">
                本幕未识别到需要同步到世界观的新增或变更事实，无需更新。
              </p>
            ) : worldUpdateStatus === "complete" ? (
              <p className="kv-plot-tree-inspector__note">
                已完成本幕世界观同步。
              </p>
            ) : (
              <p className="kv-plot-tree-inspector__note">
                点击上方“世界观更新”后，将根据本幕事实检查需要同步的冲突、地点与规则。
              </p>
            )
          ) : null}
          {worldAgent.error ? (
            <p className="kv-plot-tree-agent-error" role="alert">
              {worldAgent.error}
            </p>
          ) : null}
          {worldPatches.length ? (
            <div className="kv-plot-tree-world-patch-picker">
              {proposedWorldPatches.length ? (
                <div className="kv-plot-tree-world-patch-picker__head">
                  <strong>选择要更新的主体</strong>
                  <span>默认已全选；可取消不希望写入的档案。</span>
                </div>
              ) : null}
              <ul>
                {worldPatches.map((patch) => {
                  const selectable = patch.status === "proposed";
                  const checked = selectedWorldPatchIds.includes(patch.id);
                  return (
                    <li
                      key={patch.id}
                      className={selectable ? "is-selectable" : ""}
                    >
                      {selectable ? (
                        <label>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              toggleWorldPatch(
                                patch.id,
                                event.currentTarget.checked,
                              )
                            }
                          />
                          <span>
                            <b>{worldUpdateTargetLabel(patch, project)}</b>
                            <small>{patch.summary}</small>
                          </span>
                        </label>
                      ) : (
                        <div>
                          <b>{worldUpdateTargetLabel(patch, project)}</b>
                          <small>{patch.summary}</small>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {proposedWorldPatches.length ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    worldAgent.isApplyingPatches ||
                    selectedWorldPatches.length === 0 ||
                    !worldPatchTaskId
                  }
                  onClick={() => {
                    if (!worldPatchTaskId) return;
                    void worldAgent
                      .applyNovelAgentPatches({
                        patchIds: selectedWorldPatches.map((patch) => patch.id),
                        taskId: worldPatchTaskId,
                      })
                      .then(() => {
                        setSelectedWorldPatchIds([]);
                        router.refresh();
                      });
                  }}
                >
                  {worldAgent.isApplyingPatches
                    ? "正在更新"
                    : `确认更新（${selectedWorldPatches.length}）`}
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>
        <section className="kv-plot-tree-world-update kv-plot-tree-continuity-receipt">
          <div className="kv-plot-tree-inspector__head kv-plot-tree-world-update__head">
            <SectionLabel>本幕连续性</SectionLabel>
            <span
              className={`kv-plot-tree-patch-state${actContinuity.blockedCount ? " is-none" : actContinuity.pendingCount ? " is-pending" : ""}`}
            >
              {!selected || actContinuity.generatedChapterCount === 0
                ? "等待正文"
                : actContinuity.blockedCount
                  ? "需处理"
                  : actContinuity.pendingCount
                    ? "待接收"
                    : "已同步"}
            </span>
          </div>
          {!selected || actContinuity.generatedChapterCount === 0 ? (
            <p className="kv-plot-tree-inspector__note">
              生成并保存本幕正文后，系统会在这里接收可审阅的故事事实。
            </p>
          ) : actContinuity.blockedCount ? (
            <p className="kv-plot-tree-agent-error" role="alert">
              有 {actContinuity.blockedCount}{" "}
              条事实存在阻断性问题；请先到连续性工作台处理关联长线后再同步。
            </p>
          ) : actContinuity.pendingCount ? (
            <div className="kv-plot-tree-world-patch-picker">
              <p className="kv-plot-tree-inspector__note">
                已接收 {actContinuity.acceptedCount} 章；另有{" "}
                {actContinuity.pendingCount}{" "}
                章正文事实待确认。接受后会同步叙事线、当前状态、长期记忆与检索索引。
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() =>
                  run(acceptActStoryFactsAction, {
                    actId: selected.id,
                    commitIds: JSON.stringify(actContinuity.pendingCommitIds),
                  })
                }
              >
                接受并同步（{actContinuity.pendingCount}）
              </Button>
            </div>
          ) : (
            <p className="kv-plot-tree-inspector__note">
              已接收并同步 {actContinuity.acceptedCount} 章正文事实。
            </p>
          )}
          {continuityHealth.checks.some(
            (check) => check.code === "index-lag",
          ) ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(retryStoryFactProjectionsAction, {}, (result) => {
                  setFeedback(
                    result.error ?? result.content ?? "连续性投影已重试。",
                  );
                  if (!result.error) router.refresh();
                })
              }
            >
              重试同步
            </Button>
          ) : null}
        </section>
      </aside>
      {typeof document !== "undefined" && generationRecordsVisible
        ? createPortal(
            <div
              className="kv-plot-tree-quality-modal-backdrop"
              role="presentation"
            >
              <section
                ref={generationRecordModalRef}
                className="kv-plot-tree-quality-modal kv-plot-tree-generation-records-modal"
                aria-labelledby="chapter-generation-records-title"
                aria-modal="true"
                role="dialog"
              >
                <header>
                  <div>
                    <span>CHAPTER GENERATION</span>
                    <strong id="chapter-generation-records-title">
                      生成记录
                    </strong>
                  </div>
                  <button
                    aria-label="关闭生成记录"
                    onClick={() => setGenerationRecordsVisible(false)}
                    type="button"
                  >
                    关闭
                  </button>
                </header>
                <div className="kv-plot-tree-generation-records">
                  <p className="kv-plot-tree-generation-records__summary">
                    每次请求开始即保存本地记录。失败响应仅保留可见最终输出，
                    不保存或展示模型内部思考；未能确认的内容不会自动写入正文。
                  </p>
                  {selectedGenerationRecords.length ? (
                    <div className="kv-plot-tree-generation-records__items">
                      {selectedGenerationRecords.map((record) => (
                        <section key={record.id}>
                          <header>
                            <strong>
                              第 {record.chapterNumber} 章：
                              {record.chapterTitle || "未命名章节"}
                            </strong>
                            <span
                              className={
                                record.status === "failed"
                                  ? "is-failed"
                                  : record.status === "saved"
                                    ? "is-saved"
                                    : ""
                              }
                            >
                              {chapterGenerationRecordStatus(record)}
                            </span>
                          </header>
                          <p className="kv-plot-tree-generation-records__meta">
                            {new Date(record.createdAt).toLocaleString(
                              "zh-CN",
                              {
                                dateStyle: "short",
                                timeStyle: "medium",
                              },
                            )}
                            {record.modelProvider || record.modelId
                              ? ` · ${[record.modelProvider, record.modelId]
                                  .filter(Boolean)
                                  .join(" / ")}`
                              : ""}
                            {record.parseMode === "raw-fallback"
                              ? " · 完整正文已从代码块或纯文本安全解析"
                              : record.parseMode === "json"
                                ? " · JSON 解析"
                                : ""}
                          </p>
                          {record.error ? (
                            <p className="kv-plot-tree-generation-records__error">
                              {record.error}
                            </p>
                          ) : null}
                          {record.responseText ? (
                            <details>
                              <summary>展开预览模型返回内容</summary>
                              <pre>{record.responseText}</pre>
                              {record.responseTruncated ? (
                                <p className="kv-plot-tree-generation-records__truncated">
                                  响应超过本地记录上限，仅保留前 120,000
                                  个字符。
                                </p>
                              ) : null}
                            </details>
                          ) : record.status === "saved" ? (
                            <p className="kv-plot-tree-generation-records__saved-note">
                              正文已保存到章节编辑器；该成功记录不重复保存正文副本。
                            </p>
                          ) : null}
                        </section>
                      ))}
                    </div>
                  ) : (
                    <p className="kv-plot-tree-generation-records__empty">
                      本幕尚无章节正文生成记录。
                    </p>
                  )}
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
      {qualityDetailsVisible &&
      qualityInspection.status === "complete" &&
      typeof document !== "undefined"
        ? createPortal(
            <div
              className="kv-plot-tree-quality-modal-backdrop"
              role="presentation"
            >
              <section
                ref={qualityModalRef}
                className="kv-plot-tree-quality-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="plot-tree-quality-modal-title"
              >
                <header>
                  <div>
                    <strong id="plot-tree-quality-modal-title">检测说明</strong>
                    <span>本幕 AI 质量审阅</span>
                  </div>
                  <button
                    type="button"
                    aria-label="关闭检测说明"
                    onClick={() => setQualityDetailsVisible(false)}
                  >
                    <Cross1Icon aria-hidden="true" />
                  </button>
                </header>
                <div className="kv-plot-tree-quality-explanation">
                  <p>
                    报告基于当前尚未保存的标题、概述与结构段生成；修改这些内容后请重新检测。
                  </p>
                  <p className="kv-plot-tree-quality-summary">
                    {qualityInspection.overallSummary ||
                      "AI 已结合项目上下文完成本幕质量审阅。"}
                  </p>
                  <div className="kv-plot-tree-quality-explanation__items">
                    {qualityInspection.items.map((item) => (
                      <section key={item.label}>
                        <header>
                          <strong>{item.label}</strong>
                          <b>{item.score}/100</b>
                        </header>
                        <div className="is-criteria">
                          <span>评分标准</span>
                          <ul>
                            {item.criteria.map((criterion) => (
                              <li key={criterion}>{criterion}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="is-findings">
                          <span>得分原因</span>
                          <ul>
                            {item.findings.map((finding) => (
                              <li key={finding}>{finding}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="is-recommendations">
                          <span>改进建议</span>
                          <ul>
                            {item.recommendations.map((recommendation) => (
                              <li key={recommendation}>{recommendation}</li>
                            ))}
                          </ul>
                        </div>
                      </section>
                    ))}
                  </div>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
      {typeof document !== "undefined" && narrativeRhythmReportVisible
        ? createPortal(
            <div
              className="kv-plot-tree-quality-modal-backdrop"
              role="presentation"
            >
              <section
                className="kv-plot-tree-quality-modal kv-plot-tree-rhythm-modal"
                aria-labelledby="narrative-rhythm-report-title"
                aria-modal="true"
                role="dialog"
              >
                <header>
                  <div>
                    <span>NARRATIVE RHYTHM</span>
                    <strong id="narrative-rhythm-report-title">
                      叙事节奏与重复报告
                    </strong>
                  </div>
                  <button
                    aria-label="关闭叙事节奏与重复报告"
                    onClick={() => setNarrativeRhythmReportVisible(false)}
                    type="button"
                  >
                    关闭
                  </button>
                </header>
                <div className="kv-plot-tree-rhythm-report">
                  <p className="kv-plot-tree-rhythm-report__summary">
                    {narrativeRhythmReport.summary}
                  </p>
                  <div className="kv-plot-tree-rhythm-report__chapters">
                    {narrativeRhythmReport.chapters.map((chapter) => (
                      <section key={chapter.chapterId}>
                        <header>
                          <strong>{chapter.title || "未命名章节"}</strong>
                          <span>
                            约 {chapter.length} 字 · {chapter.ending}
                          </span>
                        </header>
                        <p>
                          {chapter.signals.length
                            ? chapter.signals.join("；")
                            : "未发现需优先核验的节奏候选。"}
                        </p>
                      </section>
                    ))}
                  </div>
                  {narrativeRhythmReport.recommendations.length ? (
                    <section className="kv-plot-tree-rhythm-report__recommendations">
                      <h3>建议人工核验</h3>
                      <ul>
                        {narrativeRhythmReport.recommendations.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
      <KamiNovalConfirmDialog
        open={confirmingProseRegeneration}
        title="重新生成本幕正文？"
        description={
          selected
            ? `第 ${selected.chapterStart}–${selected.chapterEnd} 章已有完整正文。确认后将重新生成并覆盖本幕所有章节的正文、标题、摘要与场景上下文。`
            : "本幕已有完整正文。确认后将重新生成并覆盖已有内容。"
        }
        confirmLabel="重新生成并覆盖"
        tone="danger"
        onCancel={() => setConfirmingProseRegeneration(false)}
        onConfirm={() => {
          setConfirmingProseRegeneration(false);
          void generateActChapterProse({ confirmed: true });
        }}
      />
      <KamiNovalConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `删除“${deleteTarget.title}”？` : "删除确认"}
        description={deleteTarget?.description ?? ""}
        confirmLabel={deleteTarget?.kind === "volume" ? "删除卷" : "删除幕"}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          run(
            target.kind === "act" ? deleteActAction : deleteVolumeAction,
            target.kind === "act"
              ? { actId: target.actId }
              : { volumeId: target.volumeId },
          );
        }}
      />
    </div>
  );
}
