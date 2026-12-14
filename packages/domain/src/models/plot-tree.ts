import type { NarrativeThreadStatus } from "./continuity";

export interface PlotTreeBeat {
  id: string;
  label: string;
  content: string;
}

/** A material change to one long-running story line caused by this act. */
export type PlotTreeLongLineKind =
  "main" | "growth" | "suspense" | "truth" | "relationship";
export type PlotTreeStoryPhase =
  | "opening"
  | "development"
  | "escalation"
  | "convergence"
  | "finale"
  | "epilogue";
export type PlotTreeStoryLengthMode = "open" | "target-range";
export type PlotTreeEndingMode =
  "author-decides" | "closed" | "open" | "series";
export type PlotTreeEndingStatus =
  "active" | "finale-planned" | "finale-confirmed" | "completed";
export type PlotTreeRecommendationTrajectory =
  "continue" | "converge" | "finale" | "epilogue";

export interface PlotTreeLongLineChange {
  kind: PlotTreeLongLineKind;
  title: string;
  change: string;
  /** Existing narrative-thread IDs this change advances, transforms, or resolves. */
  threadIds?: string[];
}

/** The author-owned contract that keeps story expansion accountable to an intended ending. */
export interface PlotTreeStoryContract {
  lengthMode: PlotTreeStoryLengthMode;
  targetChapterMin?: number;
  targetChapterMax?: number;
  endingMode: PlotTreeEndingMode;
  mainOutcome: string;
  protagonistDestination: string;
  mustResolveThreadIds: string[];
  sequelThreadIds: string[];
  endingStatus: PlotTreeEndingStatus;
  finalActId?: string;
}

export interface PlotTreeVolume {
  id: string;
  title: string;
  order: number;
}

export interface PlotTreeProseGeneration {
  completedChapterIds: string[];
  /** Safe operational status for UI progress; never contains model chain-of-thought. */
  currentChapterId?: string;
  currentChapterNumber?: number;
  error?: string;
  stage?:
    | "complete"
    | "generating"
    | "preparing"
    | "reviewing"
    | "revising"
    | "saving";
  startedAt: string;
  status: "complete" | "failed" | "running";
  statusMessage?: string;
  updatedAt: string;
}

/** A request may take three minutes; leave headroom before treating it as abandoned. */
export const PLOT_TREE_PROSE_GENERATION_STALE_MS = 10 * 60 * 1000;

/**
 * Prose generation is request-bound and cannot continue after an app or network
 * interruption. Recover an old persisted marker so the act can be retried.
 */
export function recoverStalePlotTreeProseGenerations(
  plotTree: Pick<PlotTreeData, "acts">,
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  let recovered = false;

  for (const act of plotTree.acts) {
    const generation = act.proseGeneration;
    if (generation?.status !== "running") continue;

    const updatedAtMs = Date.parse(generation.updatedAt);
    const isStillFresh =
      Number.isFinite(updatedAtMs) &&
      nowMs - updatedAtMs < PLOT_TREE_PROSE_GENERATION_STALE_MS;
    if (isStillFresh) continue;

    act.proseGeneration = {
      ...generation,
      status: "failed",
      error: "上次章节正文生成未完成，已恢复为可重试状态。",
      updatedAt: nowIso,
    };
    act.updatedAt = nowIso;
    recovered = true;
  }

  return recovered;
}

/** One outline act. Its chapter range is planning metadata, not a list of chapter records. */
export interface PlotTreeAct {
  id: string;
  volumeId: string;
  title: string;
  summary: string;
  chapterStart: number;
  chapterEnd: number;
  beats: PlotTreeBeat[];
  /** The narrative job of this act. It is not inferred from its position alone. */
  storyPhase: PlotTreeStoryPhase;
  /** Only lines that materially move in this act; categories are never forced. */
  longLineChanges?: PlotTreeLongLineChange[];
  outlineConfirmed: boolean;
  proseGeneration?: PlotTreeProseGeneration;
  createdAt: string;
  updatedAt: string;
}

/** A durable reference from an act to a recommendation result in the shared agent store. */
export interface PlotTreeRecommendationBatch {
  actId: string;
  taskId: string;
  createdAt: string;
}

export interface PlotTreeData {
  version: 1;
  volumes: PlotTreeVolume[];
  acts: PlotTreeAct[];
  recommendationBatches: PlotTreeRecommendationBatch[];
  storyContract: PlotTreeStoryContract;
}

export interface PlotTreeStoryProgress {
  plannedChapterCount: number;
  targetChapterMin?: number;
  targetChapterMax?: number;
  remainingToMinimum?: number;
  remainingToMaximum?: number;
  phase: "active" | "converging" | "finale" | "completed";
  unresolvedRequiredThreadIds: string[];
  missingRequiredThreadIds: string[];
  shouldOfferFinale: boolean;
  blocksNextAct: boolean;
}

export function createDefaultPlotTreeStoryContract(): PlotTreeStoryContract {
  return {
    lengthMode: "target-range",
    endingMode: "author-decides",
    mainOutcome: "",
    protagonistDestination: "",
    mustResolveThreadIds: [],
    sequelThreadIds: [],
    endingStatus: "active",
  };
}

/**
 * Compute planning pressure without turning a chapter target into a hard ending.
 * Only author-confirmed terminal states block the creation of another normal act.
 */
export function getPlotTreeStoryProgress(input: {
  plotTree: Pick<PlotTreeData, "acts" | "storyContract">;
  narrativeThreads: ReadonlyArray<{
    id: string;
    status: NarrativeThreadStatus;
  }>;
}): PlotTreeStoryProgress {
  const { storyContract } = input.plotTree;
  const plannedChapterCount = Math.max(
    0,
    ...input.plotTree.acts.map((act) => act.chapterEnd),
  );
  const targetActive =
    storyContract.lengthMode === "target-range" &&
    Number.isInteger(storyContract.targetChapterMin) &&
    Number.isInteger(storyContract.targetChapterMax) &&
    (storyContract.targetChapterMin ?? 0) > 0 &&
    (storyContract.targetChapterMax ?? 0) >=
      (storyContract.targetChapterMin ?? 0);
  const targetChapterMin = targetActive
    ? storyContract.targetChapterMin
    : undefined;
  const targetChapterMax = targetActive
    ? storyContract.targetChapterMax
    : undefined;
  const knownThreads = new Map(
    input.narrativeThreads.map((thread) => [thread.id, thread.status]),
  );
  const requiredThreadIds = storyContract.mustResolveThreadIds.filter(
    (id) =>
      !id.startsWith("plot_tree_act_thread_") &&
      !storyContract.sequelThreadIds.includes(id),
  );
  const missingRequiredThreadIds = requiredThreadIds.filter(
    (id) => !knownThreads.has(id),
  );
  const unresolvedRequiredThreadIds = requiredThreadIds.filter((id) => {
    const status = knownThreads.get(id);
    return status !== "resolved" && status !== "retired";
  });
  const endingStatus = storyContract.endingStatus;
  const hasConfirmedFinale =
    endingStatus === "finale-confirmed" || endingStatus === "completed";
  const nearTarget =
    targetChapterMin !== undefined &&
    plannedChapterCount >= Math.ceil(targetChapterMin * 0.7);
  const reachedMinimum =
    targetChapterMin !== undefined && plannedChapterCount >= targetChapterMin;

  return {
    plannedChapterCount,
    targetChapterMin,
    targetChapterMax,
    remainingToMinimum:
      targetChapterMin === undefined
        ? undefined
        : Math.max(0, targetChapterMin - plannedChapterCount),
    remainingToMaximum:
      targetChapterMax === undefined
        ? undefined
        : targetChapterMax - plannedChapterCount,
    phase:
      endingStatus === "completed"
        ? "completed"
        : hasConfirmedFinale || endingStatus === "finale-planned"
          ? "finale"
          : nearTarget
            ? "converging"
            : "active",
    unresolvedRequiredThreadIds,
    missingRequiredThreadIds,
    shouldOfferFinale:
      endingStatus === "finale-planned" || hasConfirmedFinale || reachedMinimum,
    blocksNextAct:
      endingStatus === "completed" || endingStatus === "finale-confirmed",
  };
}
