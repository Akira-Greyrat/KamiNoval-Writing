export type ScenesWorkbenchMode = "preview" | "chapter" | "snowflake";
export type ScenesWorkbenchStage = 1 | 2 | 3 | 4 | 5 | 6 | 7;

function normalizeStage(
  value: string | undefined,
  fallback: number,
): ScenesWorkbenchStage {
  const parsed = Number(value);

  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 7) {
    return parsed as ScenesWorkbenchStage;
  }

  return Math.min(Math.max(fallback, 1), 7) as ScenesWorkbenchStage;
}

function normalizeMode(
  value: string | undefined,
  fallback: ScenesWorkbenchMode,
): ScenesWorkbenchMode {
  if (value === "snowflake" || value === "chapter") {
    return value;
  }

  return fallback;
}

export function normalizeScenesWorkbenchState(
  searchParams: {
    chapter?: string;
    mode?: string;
    stage?: string;
  },
  options: {
    currentStage: number;
    defaultChapterId?: string;
  },
) {
  const chapterId = searchParams.chapter?.trim() || options.defaultChapterId || "";

  return {
    chapterId,
    mode: normalizeMode(searchParams.mode, chapterId ? "chapter" : "preview"),
    stage: normalizeStage(searchParams.stage, options.currentStage),
  };
}

export function buildScenesModeHref(input: {
  projectId: string;
  chapterId?: string;
  mode: ScenesWorkbenchMode;
  stage?: number;
}) {
  const params = new URLSearchParams();

  if (input.chapterId) {
    params.set("chapter", input.chapterId);
  }

  params.set("mode", input.mode);

  if (typeof input.stage === "number") {
    params.set("stage", String(input.stage));
  }

  return `/projects/${input.projectId}/scenes?${params.toString()}`;
}
