import { describe, expect, it } from "vitest";

import { createEmptyProject } from "../src/factories";
import { syncChapterContentFromScenes } from "../src/chapter-prose";

function addChapterWithScenes(input: {
  chapterContent?: string;
  sceneBodies: string[];
}) {
  const project = createEmptyProject({ name: "Prose sync" });
  project.chapters = [
    {
      id: "chapter_1",
      title: "第一章",
      summary: "",
      content: input.chapterContent,
      sceneIds: input.sceneBodies.map((_, index) => `scene_${index + 1}`),
    },
  ];
  project.scenes = input.sceneBodies.map((context, index) => ({
    id: `scene_${index + 1}`,
    title: `场景 ${index + 1}`,
    chapterId: "chapter_1",
    locationId: "",
    characters: [],
    context,
    conflict: "",
    dialogueMode: "guided" as const,
    dialogueScript: "",
    granularity: "scene" as const,
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
  }));
  return project;
}

describe("chapter prose materialization", () => {
  it("uses the current scene editor text instead of stale chapter content", () => {
    const project = addChapterWithScenes({
      chapterContent: "旧的导出正文",
      sceneBodies: ["编辑器当前正文"],
    });

    expect(syncChapterContentFromScenes(project, "chapter_1")).toBe(true);
    expect(project.chapters[0]?.content).toBe("编辑器当前正文");
  });

  it("joins multiple scenes in their chapter order", () => {
    const project = addChapterWithScenes({
      sceneBodies: ["第一场", "第二场"],
    });

    syncChapterContentFromScenes(project, "chapter_1");

    expect(project.chapters[0]?.content).toBe("第一场\n\n第二场");
  });
});
