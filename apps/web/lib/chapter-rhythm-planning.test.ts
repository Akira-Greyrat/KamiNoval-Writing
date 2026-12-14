import { describe, expect, it } from "vitest";

import { createEmptyProject, type ChapterControlCard } from "@kaminoval/domain";

import {
  calibrateChapterRhythmPlanForGeneration,
  draftActChapterRhythmPlans,
} from "./chapter-rhythm-planning";

const now = "2026-09-03T00:00:00.000Z";

function createControlCard(chapterId: string): ChapterControlCard {
  return {
    id: `control_${chapterId}`,
    chapterId,
    responsibility: "推进本幕冲突",
    openingState: "主角处于压力中",
    closingState: "局势出现新变化",
    protagonistGoal: "解决眼前问题",
    protagonistMotive: "避免付出更大代价",
    protagonistPlan: "先调查再行动",
    obstacle: "信息不足",
    sceneUnits: [],
    informationPlan: "只交付本章必要的信息",
    payoff: "行动产生后果",
    unresolved: [],
    relatedThreadIds: [],
    authorConfirmed: false,
    updatedAt: now,
  };
}

function createProjectWithAct() {
  const project = createEmptyProject({ name: "节奏计划测试" });
  project.plotTree.acts.push({
    id: "act_1",
    volumeId: "volume_1",
    title: "试探与代价",
    summary: "主角的每一次试探都留下代价。",
    chapterStart: 1,
    chapterEnd: 3,
    beats: [],
    storyPhase: "development",
    outlineConfirmed: true,
    createdAt: now,
    updatedAt: now,
  });
  for (const index of [1, 2, 3]) {
    const id = `chapter_${index}`;
    project.chapters.push({
      id,
      title: `第 ${index} 章`,
      summary: "",
      plotTreeActId: "act_1",
      sceneIds: [],
    });
    project.chapterControlCards.push(createControlCard(id));
  }
  return project;
}

describe("chapter rhythm planning", () => {
  it("drafts varied plans for every chapter without overwriting an author confirmation", () => {
    const project = createProjectWithAct();
    const preserved = project.chapterControlCards[1]!;
    preserved.planning = {
      version: 1,
      status: "confirmed",
      endingMode: "quiet",
      bannedRepetition: [],
      readerKnowledgeChanges: [],
      updatedAt: now,
    };

    const drafted = draftActChapterRhythmPlans(project, project.plotTree.acts[0]!, now);

    expect(drafted).toBe(2);
    expect(project.chapterControlCards.map((card) => card.planning?.status)).toEqual([
      "draft",
      "confirmed",
      "draft",
    ]);
    expect(project.chapterControlCards[1]?.planning?.endingMode).toBe("quiet");
    expect(project.chapterControlCards[2]?.planning?.endingMode).toBe("resolution");
  });

  it("calibrates only drafts against saved prose and accepted reader knowledge", () => {
    const project = createProjectWithAct();
    draftActChapterRhythmPlans(project, project.plotTree.acts[0]!, now);
    project.chapters[0]!.content = "主角已经亲眼看见钟塔钥匙的用途。";
    project.chapterControlCards[0]!.planning = {
      ...project.chapterControlCards[0]!.planning!,
      closingPressure: 4,
      endingMode: "event-hook",
    };
    project.chapterControlCards[1]!.planning = {
      ...project.chapterControlCards[1]!.planning!,
      endingMode: "event-hook",
    };
    project.storySystem.readerKnowledge.push({
      id: "reader_knowledge_1",
      commitId: "commit_1",
      chapterId: "chapter_1",
      subject: "钟塔钥匙的用途",
      readerState: "confirmed",
      characterKnowledge: [],
      evidence: "主角已经亲眼看见钟塔钥匙的用途。",
      delivery: "evidence",
      updatedAt: now,
    });

    const changed = calibrateChapterRhythmPlanForGeneration(
      project,
      project.plotTree.acts[0]!,
      "chapter_2",
      "2026-09-03T00:01:00.000Z",
    );

    const plan = project.chapterControlCards[1]!.planning!;
    expect(changed).toBe(true);
    expect(plan.openingPressure).toBe(2);
    expect(plan.endingMode).not.toBe("event-hook");
    expect(plan.bannedRepetition).toContain(
      "重复解释已确认信息：钟塔钥匙的用途",
    );
  });
});
