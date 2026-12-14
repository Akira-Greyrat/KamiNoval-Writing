import { describe, expect, it } from "vitest";

import {
  getPlotTreeStoryProgress,
  plotTreeDataSchema,
  recoverStalePlotTreeProseGenerations,
} from "../src";

describe("plot-tree story contract", () => {
  it("treats the target as a convergence signal instead of a hard ending", () => {
    const progress = getPlotTreeStoryProgress({
      plotTree: {
        acts: [{ chapterEnd: 9 }],
        storyContract: {
          lengthMode: "target-range",
          targetChapterMin: 12,
          targetChapterMax: 16,
          endingMode: "closed",
          mainOutcome: "揭露钟塔的真相。",
          protagonistDestination: "主角接管钟塔。",
          mustResolveThreadIds: ["thread_bell"],
          sequelThreadIds: [],
          endingStatus: "active",
        },
      },
      narrativeThreads: [{ id: "thread_bell", status: "active" }],
    });

    expect(progress.phase).toBe("converging");
    expect(progress.shouldOfferFinale).toBe(false);
    expect(progress.blocksNextAct).toBe(false);
    expect(progress.unresolvedRequiredThreadIds).toEqual(["thread_bell"]);
  });

  it("only blocks normal next acts after a confirmed terminal state", () => {
    const progress = getPlotTreeStoryProgress({
      plotTree: {
        acts: [{ chapterEnd: 12 }],
        storyContract: {
          lengthMode: "target-range",
          targetChapterMin: 12,
          targetChapterMax: 16,
          endingMode: "closed",
          mainOutcome: "真相公开。",
          protagonistDestination: "主角留下。",
          mustResolveThreadIds: ["thread_bell"],
          sequelThreadIds: [],
          endingStatus: "finale-confirmed",
          finalActId: "act_finale",
        },
      },
      narrativeThreads: [{ id: "thread_bell", status: "resolved" }],
    });

    expect(progress.shouldOfferFinale).toBe(true);
    expect(progress.blocksNextAct).toBe(true);
    expect(progress.unresolvedRequiredThreadIds).toEqual([]);
  });

  it("normalizes older plot trees without a contract or act phase", () => {
    const restored = plotTreeDataSchema.parse({
      version: 1,
      volumes: [],
      acts: [
        {
          id: "act_1",
          volumeId: "volume_1",
          title: "旧幕",
          summary: "旧项目资料。",
          chapterStart: 1,
          chapterEnd: 1,
          beats: [
            { id: "beat_1", label: "建置", content: "开始。" },
            { id: "beat_2", label: "冲突", content: "受阻。" },
            { id: "beat_3", label: "收束", content: "留下问题。" },
          ],
          outlineConfirmed: false,
          createdAt: "2026-08-10T00:00:00.000Z",
          updatedAt: "2026-08-10T00:00:00.000Z",
        },
      ],
      recommendationBatches: [],
    });

    expect(restored.storyContract.lengthMode).toBe("target-range");
    expect(restored.acts[0]?.storyPhase).toBe("development");
  });

  it("recovers an abandoned prose generation so the act can be retried", () => {
    const recovered = plotTreeDataSchema.parse({
      version: 1,
      volumes: [],
      acts: [
        {
          id: "act_1",
          volumeId: "volume_1",
          title: "遗留任务",
          summary: "上次生成在应用退出时中断。",
          chapterStart: 1,
          chapterEnd: 8,
          beats: [
            { id: "beat_1", label: "建置", content: "开始。" },
            { id: "beat_2", label: "冲突", content: "受阻。" },
            { id: "beat_3", label: "收束", content: "留下问题。" },
          ],
          outlineConfirmed: true,
          proseGeneration: {
            completedChapterIds: [],
            startedAt: "2026-08-23T09:43:18.553Z",
            status: "running",
            updatedAt: "2026-08-23T09:43:18.553Z",
          },
          createdAt: "2026-08-23T09:40:00.000Z",
          updatedAt: "2026-08-23T09:43:18.553Z",
        },
      ],
      recommendationBatches: [],
    });
    expect(
      recoverStalePlotTreeProseGenerations(
        recovered,
        new Date("2026-08-24T03:25:04.252Z"),
      ),
    ).toBe(true);
    expect(recovered.acts[0]?.proseGeneration).toMatchObject({
      status: "failed",
      completedChapterIds: [],
    });
  });

  it("keeps a recently updated prose generation running", () => {
    const recovered = plotTreeDataSchema.parse({
      version: 1,
      volumes: [],
      acts: [
        {
          id: "act_1",
          volumeId: "volume_1",
          title: "第一幕",
          chapterStart: 1,
          chapterEnd: 8,
          summary: "主角踏上旅途。",
          beats: [
            { id: "beat_1", label: "建置", content: "危机出现。" },
            { id: "beat_2", label: "冲突", content: "主角应对危机。" },
            { id: "beat_3", label: "收束", content: "代价浮现。" },
          ],
          outlineConfirmed: true,
          proseGeneration: {
            completedChapterIds: [],
            startedAt: "2026-08-24T03:20:04.252Z",
            status: "running",
            updatedAt: "2026-08-24T03:20:04.252Z",
          },
          createdAt: "2026-08-24T03:20:00.000Z",
          updatedAt: "2026-08-24T03:20:04.252Z",
        },
      ],
      recommendationBatches: [],
    });
    expect(
      recoverStalePlotTreeProseGenerations(
        recovered,
        new Date("2026-08-24T03:25:04.252Z"),
      ),
    ).toBe(false);
    expect(recovered.acts[0]?.proseGeneration?.status).toBe("running");
  });
});
