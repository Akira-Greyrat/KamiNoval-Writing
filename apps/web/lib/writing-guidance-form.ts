import {
  createDefaultWritingGuidance,
  NARRATIVE_ORDER_OPTIONS,
  SCENE_SUMMARY_BALANCE_OPTIONS,
  SCENE_DENSITY_OPTIONS,
  TURN_DENSITY_OPTIONS,
  WRITING_PACING_OPTIONS,
  WRITING_TECHNIQUE_OPTIONS,
  type WritingGuidance,
  type WritingGuidanceOverride,
} from "@kaminoval/domain";

function includes<T extends readonly string[]>(values: T, value: string): value is T[number] {
  return values.includes(value);
}

function option<T extends readonly string[]>(
  formData: FormData,
  key: string,
  values: T,
  fallback: T[number],
) {
  const value = String(formData.get(key) ?? "").trim();
  return includes(values, value) ? value : fallback;
}

function selectedTechniques(formData: FormData, key: string) {
  return formData
    .getAll(key)
    .map((value) => String(value).trim())
    .filter((value): value is (typeof WRITING_TECHNIQUE_OPTIONS)[number] =>
      includes(WRITING_TECHNIQUE_OPTIONS, value),
    );
}

export function parseWritingGuidanceFormData(formData: FormData): WritingGuidance {
  const defaults = createDefaultWritingGuidance();

  return {
    pacing: option(formData, "guidancePacing", WRITING_PACING_OPTIONS, defaults.pacing),
    narrativeOrder: option(
      formData,
      "guidanceNarrativeOrder",
      NARRATIVE_ORDER_OPTIONS,
      defaults.narrativeOrder,
    ),
    sceneSummaryBalance: option(
      formData,
      "guidanceSceneSummaryBalance",
      SCENE_SUMMARY_BALANCE_OPTIONS,
      defaults.sceneSummaryBalance,
    ),
    sceneDensity: option(
      formData,
      "guidanceSceneDensity",
      SCENE_DENSITY_OPTIONS,
      defaults.sceneDensity,
    ),
    turnDensity: option(formData, "guidanceTurnDensity", TURN_DENSITY_OPTIONS, defaults.turnDensity),
    techniques: selectedTechniques(formData, "guidanceTechnique"),
    customDirective: String(formData.get("guidanceCustomDirective") ?? "").trim(),
  };
}

export function parseWritingGuidanceOverride(
  formData: FormData,
  prefix: "chapter" | "scene",
): WritingGuidanceOverride | undefined {
  const pacing = String(formData.get(`${prefix}Pacing`) ?? "inherit").trim();
  const narrativeOrder = String(formData.get(`${prefix}NarrativeOrder`) ?? "inherit").trim();
  const sceneSummaryBalance = String(
    formData.get(`${prefix}SceneSummaryBalance`) ?? "inherit",
  ).trim();
  const sceneDensity = String(formData.get(`${prefix}SceneDensity`) ?? "inherit").trim();
  const turnDensity = String(formData.get(`${prefix}TurnDensity`) ?? "inherit").trim();
  const techniqueMode = String(formData.get(`${prefix}TechniqueMode`) ?? "inherit").trim();
  const customDirective = String(formData.get(`${prefix}CustomDirective`) ?? "").trim();

  const override: WritingGuidanceOverride = {};
  if (includes(WRITING_PACING_OPTIONS, pacing)) override.pacing = pacing;
  if (includes(NARRATIVE_ORDER_OPTIONS, narrativeOrder)) override.narrativeOrder = narrativeOrder;
  if (includes(SCENE_SUMMARY_BALANCE_OPTIONS, sceneSummaryBalance)) {
    override.sceneSummaryBalance = sceneSummaryBalance;
  }
  if (includes(SCENE_DENSITY_OPTIONS, sceneDensity)) override.sceneDensity = sceneDensity;
  if (includes(TURN_DENSITY_OPTIONS, turnDensity)) override.turnDensity = turnDensity;
  if (techniqueMode === "replace") {
    override.techniques = selectedTechniques(formData, `${prefix}Technique`);
  }
  if (customDirective) override.customDirective = customDirective;

  return Object.keys(override).length > 0 ? override : undefined;
}
