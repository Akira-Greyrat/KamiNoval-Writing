import { describe, expect, it } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

import {
  buildNovelAgentTaskInput,
  isChapterQualityReviewRequest,
  isOutlineQualityReviewRequest,
} from "./context";

function createProjectWithSavedSceneProse(name: string, prose: string) {
  const project = createEmptyProject({ name });
  project.chapters = [
    {
      id: "chapter_1",
      title: "第一章",
      summary: "",
      sceneIds: ["scene_1"],
    },
  ];
  project.scenes = [
    {
      id: "scene_1",
      title: "场景一",
      chapterId: "chapter_1",
      locationId: "",
      characters: [],
      context: prose,
      conflict: "",
      dialogueMode: "free",
      dialogueScript: "",
      granularity: "chapter",
      dialogueHistory: [],
      draftCandidates: [],
      connections: [],
    },
  ];
  return project;
}

describe("buildNovelAgentTaskInput", () => {
  it("keeps the outline six-dimension quality gate separate from chapter review", () => {
    expect(
      isOutlineQualityReviewRequest(
        "review-draft",
        "[outline-quality-gate]\n检查本幕。",
      ),
    ).toBe(true);
    expect(
      isOutlineQualityReviewRequest(
        "review-draft",
        "检查章节正文。",
      ),
    ).toBe(false);
    expect(
      isOutlineQualityReviewRequest(
        "generate-chapter",
        "[outline-quality-gate]",
      ),
    ).toBe(false);

    expect(
      isChapterQualityReviewRequest(
        "review-draft",
        "对当前正文执行质量检测",
        "章节正文",
      ),
    ).toBe(true);
    expect(
      isChapterQualityReviewRequest(
        "review-draft",
        "审阅大纲并提出需要同步到世界观的事实",
        "",
      ),
    ).toBe(false);
    expect(
      isChapterQualityReviewRequest(
        "review-draft",
        "[outline-quality-gate] 审阅本幕",
        "幕标题：测试",
      ),
    ).toBe(false);
  });

  it("keeps normal generation compatible with the scene draft fallback", () => {
    const project = createProjectWithSavedSceneProse(
      "章节上下文",
      "已保存的章节正文",
    );
    const chapter = project.chapters[0]!;
    const scene = project.scenes[0]!;

    const input = buildNovelAgentTaskInput(project, {
      chapterId: chapter.id,
      currentDraft: "",
      prompt: "生成本章正文",
      sceneId: scene.id,
      taskType: "generate-chapter",
    });

    expect(input.currentDraft).toBe("已保存的章节正文");
    expect(input.excludeExistingProse).toBe(false);
  });

  it("keeps regeneration fresh instead of falling back to the saved scene prose", () => {
    const project = createProjectWithSavedSceneProse(
      "章节重生成",
      "这段旧正文绝不能进入重新生成提示词",
    );
    const chapter = project.chapters[0]!;
    const scene = project.scenes[0]!;

    const input = buildNovelAgentTaskInput(project, {
      chapterId: chapter.id,
      currentDraft: "",
      excludeExistingProse: true,
      prompt: "重新生成本章正文",
      sceneId: scene.id,
      taskType: "generate-chapter",
    });

    expect(input.currentDraft).toBe("");
    expect(input.excludeExistingProse).toBe(true);
  });
});
