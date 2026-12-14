export const WRITING_PACING_OPTIONS = ["慢燃", "均衡", "紧凑"] as const;
export type WritingPacing = (typeof WRITING_PACING_OPTIONS)[number];

/** The order in which a chapter reveals events to the reader. */
export const NARRATIVE_ORDER_OPTIONS = ["顺叙", "插叙", "倒叙", "双线并行", "交错叙事"] as const;
export type NarrativeOrder = (typeof NARRATIVE_ORDER_OPTIONS)[number];

export const SCENE_SUMMARY_BALANCE_OPTIONS = [
  "场景为主",
  "场景与概述均衡",
  "概述为主",
] as const;
export type SceneSummaryBalance = (typeof SCENE_SUMMARY_BALANCE_OPTIONS)[number];

export const TURN_DENSITY_OPTIONS = ["留白", "适中", "高密度"] as const;
export type TurnDensity = (typeof TURN_DENSITY_OPTIONS)[number];

/** How many distinct dramatic beats a scene is expected to carry. */
export const SCENE_DENSITY_OPTIONS = ["舒展", "适中", "密集"] as const;
export type SceneDensity = (typeof SCENE_DENSITY_OPTIONS)[number];

export const WRITING_TECHNIQUE_OPTIONS = [
  "展示而非讲述",
  "对话推进",
  "感官细节",
  "伏笔回收",
  "悬念留白",
  "内心独白",
  "动作承载情绪",
] as const;
export type WritingTechnique = (typeof WRITING_TECHNIQUE_OPTIONS)[number];

export interface WritingGuidance {
  pacing: WritingPacing;
  narrativeOrder: NarrativeOrder;
  sceneSummaryBalance: SceneSummaryBalance;
  sceneDensity: SceneDensity;
  turnDensity: TurnDensity;
  techniques: WritingTechnique[];
  customDirective: string;
}

/**
 * A reusable, optional chapter-level generation preset. Projects keep their
 * existing writingGuidance as the default; selecting a strategy only changes
 * the guidance used for the next snowflake generation.
 */
export interface WritingStrategy extends WritingGuidance {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  modifiedAt: string;
}

/**
 * A chapter or scene may only replace the fields it needs; remaining fields
 * inherit from the project-level writing guidance.
 */
export interface WritingGuidanceOverride {
  pacing?: WritingPacing;
  narrativeOrder?: NarrativeOrder;
  sceneSummaryBalance?: SceneSummaryBalance;
  sceneDensity?: SceneDensity;
  turnDensity?: TurnDensity;
  techniques?: WritingTechnique[];
  customDirective?: string;
}

export function createDefaultWritingGuidance(): WritingGuidance {
  return {
    pacing: "均衡",
    narrativeOrder: "顺叙",
    sceneSummaryBalance: "场景为主",
    sceneDensity: "适中",
    turnDensity: "适中",
    techniques: ["展示而非讲述", "对话推进", "动作承载情绪"],
    customDirective: "",
  };
}

/**
 * Old projects may predate fields introduced to the strategy editor. Normalize
 * at the boundary so every renderer and generation prompt receives a complete
 * set of usable choices.
 */
export function normalizeWritingGuidance(
  value?: Partial<WritingGuidance> | null,
): WritingGuidance {
  const defaults = createDefaultWritingGuidance();
  const option = <T extends readonly string[]>(
    candidate: unknown,
    options: T,
    fallback: T[number],
  ) => (typeof candidate === "string" && options.includes(candidate) ? candidate : fallback) as T[number];

  return {
    pacing: option(value?.pacing, WRITING_PACING_OPTIONS, defaults.pacing),
    narrativeOrder: option(value?.narrativeOrder, NARRATIVE_ORDER_OPTIONS, defaults.narrativeOrder),
    sceneSummaryBalance: option(
      value?.sceneSummaryBalance,
      SCENE_SUMMARY_BALANCE_OPTIONS,
      defaults.sceneSummaryBalance,
    ),
    sceneDensity: option(value?.sceneDensity, SCENE_DENSITY_OPTIONS, defaults.sceneDensity),
    turnDensity: option(value?.turnDensity, TURN_DENSITY_OPTIONS, defaults.turnDensity),
    techniques: Array.isArray(value?.techniques)
      ? value.techniques.filter((technique): technique is WritingTechnique =>
          WRITING_TECHNIQUE_OPTIONS.includes(technique),
        )
      : defaults.techniques,
    customDirective: typeof value?.customDirective === "string" ? value.customDirective : "",
  };
}

export function resolveActiveWritingGuidance(
  fallback: WritingGuidance,
  strategies: readonly WritingStrategy[] | undefined,
  activeStrategyId: string | undefined,
): WritingGuidance {
  const active = strategies?.find((strategy) => strategy.id === activeStrategyId);

  return normalizeWritingGuidance(active ?? fallback);
}
