import { describe, expect, it } from "vitest";

import { resolveSceneProseQualityReview } from "./scene-quality-review";

const scene = {
  id: "scene-1",
  title: "第一章",
  locationId: "",
  characters: [],
  context: "可供核对的正文。",
  conflict: "",
  dialogueMode: "free" as const,
  dialogueScript: "",
  granularity: "scene" as const,
  dialogueHistory: [],
  draftCandidates: [],
  connections: [],
};

describe("resolveSceneProseQualityReview", () => {
  it("restores the latest matching legacy prose review", () => {
    const restored = resolveSceneProseQualityReview(
      {
        novelAgentTasks: [
          {
            id: "older",
            type: "review-draft",
            sceneId: scene.id,
            prompt: "质检",
            contextManifest: [],
            createdAt: "2026-09-01T00:00:00.000Z",
          },
          {
            id: "latest",
            type: "review-draft",
            sceneId: scene.id,
            prompt: "质检",
            contextManifest: [],
            createdAt: "2026-09-02T00:00:00.000Z",
          },
        ],
        novelAgentResults: [
          {
            id: "old-result",
            taskId: "older",
            options: [],
            qualityReview: { overallSummary: "旧报告", items: [] },
            createdAt: "2026-09-01T00:00:00.000Z",
          },
          {
            id: "latest-result",
            taskId: "latest",
            options: [],
            qualityReview: { overallSummary: "新报告", items: [] },
            createdAt: "2026-09-02T00:00:00.000Z",
          },
        ],
      },
      scene,
    );

    expect(restored).toMatchObject({
      checkedContent: scene.context,
      completedAt: "2026-09-02T00:00:00.000Z",
      review: { overallSummary: "新报告" },
    });
  });

  it("does not replace a scene-level review", () => {
    const persisted = {
      checkedContent: scene.context,
      completedAt: "2026-09-03T00:00:00.000Z",
      review: { overallSummary: "持久报告", items: [] },
      warningsVisible: false,
    };
    expect(
      resolveSceneProseQualityReview(
        { novelAgentTasks: [], novelAgentResults: [] },
        { ...scene, proseQualityReview: persisted },
      ),
    ).toBe(persisted);
  });
});
