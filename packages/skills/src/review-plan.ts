import type { ProjectData } from "@kaminoval/domain";

import { automaticGenreCapabilityPackIds } from "./genre-capability-packs";

export type ReviewDimension =
  | "causality"
  | "continuity"
  | "character"
  | "relationship"
  | "world-rules"
  | "information"
  | "pacing";

export interface RiskSelectiveReviewPlan {
  dimensions: ReviewDimension[];
  reasons: Partial<Record<ReviewDimension, string>>;
}

const DIMENSION_ORDER: ReviewDimension[] = [
  "causality",
  "continuity",
  "character",
  "relationship",
  "world-rules",
  "information",
  "pacing",
];

const genreDimensionHints: Record<string, ReviewDimension[]> = {
  "suspense-investigation": ["information", "causality"],
  "relationship-romance": ["relationship", "character"],
  "speculative-worlds": ["world-rules", "continuity"],
  "adventure-growth": ["causality", "pacing"],
  "historical-society": ["world-rules", "continuity"],
  "contemporary-life": ["character", "relationship"],
  "court-intrigue": ["information", "relationship"],
  "hard-science-fiction": ["world-rules", "causality"],
  "horror-uncanny": ["information", "continuity"],
  "survival-disaster": ["world-rules", "causality"],
  "ensemble-multiplot": ["continuity", "relationship"],
  "youth-campus": ["relationship", "character"],
  "workplace-realism": ["causality", "relationship"],
  "comedy-daily-life": ["character", "pacing"],
  "war-conflict": ["world-rules", "causality"],
  "fanwork-canon": ["continuity", "world-rules"],
};

const keywordDimensionHints: Array<[RegExp, ReviewDimension]> = [
  [/动机|人物|性格|行为|选择|视角/u, "character"],
  [/关系|感情|信任|边界|暧昧/u, "relationship"],
  [/设定|规则|力量|资源|代价|世界观/u, "world-rules"],
  [/线索|伏笔|信息|揭示|悬念/u, "information"],
  [/时间|连续|前后|状态|地点|时间线/u, "continuity"],
  [/节奏|拖沓|推进|张力/u, "pacing"],
  [/逻辑|因果|合理|转折/u, "causality"],
];

/** Select only the review lenses that have evidence in the current project or author request. */
export function buildRiskSelectiveReviewPlan(
  project: ProjectData,
  userPrompt: string,
): RiskSelectiveReviewPlan {
  const scores = new Map<ReviewDimension, number>();
  const reasons: Partial<Record<ReviewDimension, string>> = {};
  const add = (dimension: ReviewDimension, score: number, reason: string) => {
    scores.set(dimension, (scores.get(dimension) ?? 0) + score);
    reasons[dimension] ??= reason;
  };

  add("causality", 2, "任何草稿都至少检查行动、结果与转折能否互相成立。");
  if (project.chapterControlCards.length || project.currentStateEntries.length) {
    add("continuity", 3, "项目已有控制卡或当前状态，需核对草稿是否与已确认事实冲突。");
  }
  if (project.characters.length) add("character", 1, "项目已有角色档案，可核对行动是否符合角色驱动。");
  if (project.characters.some((character) => character.relationships.length > 0)) {
    add("relationship", 1, "项目已有关系图谱，可核对互动变化是否有依据。");
  }
  if (project.worldbuilding.rules.trim() || project.worldbuilding.conflicts.trim()) {
    add("world-rules", 1, "项目已有世界规则或冲突，可核对代价与边界。");
  }
  if (project.narrativeThreads.some((thread) => thread.status === "active" || thread.status === "seeded")) {
    add("information", 2, "项目有未收束叙事线，可核对信息投放和回应。");
  }

  for (const packId of automaticGenreCapabilityPackIds(project.genre)) {
    for (const dimension of genreDimensionHints[packId] ?? []) {
      add(dimension, 1, "作者选择的题材能力包提示此维度值得留意。");
    }
  }
  for (const [pattern, dimension] of keywordDimensionHints) {
    if (pattern.test(userPrompt)) add(dimension, 4, "作者在本次审校请求中明确点名了此维度。");
  }

  const dimensions = [...scores.entries()]
    .sort((left, right) => right[1] - left[1] || DIMENSION_ORDER.indexOf(left[0]) - DIMENSION_ORDER.indexOf(right[0]))
    .slice(0, 4)
    .map(([dimension]) => dimension);

  return { dimensions, reasons };
}

export function formatRiskSelectiveReviewPlan(plan: RiskSelectiveReviewPlan) {
  return plan.dimensions
    .map((dimension) => `- ${dimension}: ${plan.reasons[dimension] ?? "优先检查此维度。"}`)
    .join("\n");
}
