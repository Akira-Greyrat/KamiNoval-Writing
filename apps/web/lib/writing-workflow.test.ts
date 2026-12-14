import { describe, expect, it } from "vitest";

import {
  createDefaultPlotTreeVolume,
  createEmptyProject,
} from "@kaminoval/domain";

import {
  advanceProjectStatus,
  getWritingWorkflow,
  projectStatusAfterNovelAgentTask,
} from "./writing-workflow";

describe("writing workflow", () => {
  it("keeps creative assets optional while making plot tree the first required handoff", () => {
    const project = createEmptyProject({ name: "Untitled" });
    const workflow = getWritingWorkflow(project);

    expect(workflow.find((stage) => stage.id === "assets")?.state).toBe(
      "current",
    );
    expect(workflow.find((stage) => stage.id === "plot-tree")?.state).toBe(
      "current",
    );
    expect(workflow.find((stage) => stage.id === "outline")?.state).toBe(
      "waiting",
    );
  });

  it("derives the next handoff from confirmed acts, chapters, scenes, and reviews", () => {
    const project = createEmptyProject();
    project.plotTree.volumes.push(createDefaultPlotTreeVolume(1));
    project.plotTree.acts.push({
      id: "act_1",
      volumeId: project.plotTree.volumes[0]!.id,
      title: "First act",
      summary: "A pressure changes the protagonist's choice.",
      chapterStart: 1,
      chapterEnd: 1,
      beats: [],
      storyPhase: "development",
      outlineConfirmed: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    project.chapters.push({
      id: "chapter_1",
      title: "Chapter 1",
      summary: "",
      sceneIds: [],
    });
    project.scenes.push({
      id: "scene_1",
      title: "Scene 1",
      locationId: "",
      characters: [],
      context: "",
      conflict: "",
      dialogueMode: "free",
      dialogueScript: "",
      granularity: "scene",
      dialogueHistory: [],
      draftCandidates: [],
      connections: [],
    });
    const workflow = getWritingWorkflow(project);

    expect(workflow.find((stage) => stage.id === "outline")?.state).toBe(
      "complete",
    );
    expect(workflow.find((stage) => stage.id === "draft")?.state).toBe(
      "complete",
    );
    expect(workflow.find((stage) => stage.id === "review")?.state).toBe(
      "current",
    );
  });

  it("advances status without downgrading completed projects or outline-only reviews", () => {
    expect(advanceProjectStatus("completed", "drafting")).toBe("completed");
    expect(
      projectStatusAfterNovelAgentTask({
        current: "idea",
        taskType: "plot-branches",
        hasSceneTarget: false,
      }),
    ).toBe("outlining");
    expect(
      projectStatusAfterNovelAgentTask({
        current: "outlining",
        taskType: "review-draft",
        hasSceneTarget: false,
      }),
    ).toBe("outlining");
    expect(
      projectStatusAfterNovelAgentTask({
        current: "drafting",
        taskType: "review-draft",
        hasSceneTarget: true,
      }),
    ).toBe("revising");
  });
});
