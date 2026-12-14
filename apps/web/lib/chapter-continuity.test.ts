import { describe, expect, it } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

import {
  applyGeneratedContinuity,
  buildContinuityBackfillPrompt,
  currentStateSourceLabel,
  currentStateEntriesForChapter,
  isCompleteChapterControl,
} from "./chapter-continuity";

describe("generated chapter continuity", () => {
  it("extracts a requested later chapter instead of repeatedly taking the first 48", () => {
    const project = createEmptyProject({ name: "分章补缺" });
    project.chapters = Array.from({ length: 55 }, (_, index) => ({
      id: `chapter_${index + 1}`,
      title: `第${index + 1}章`,
      summary: "",
      content: `第${index + 1}章已保存正文。`,
      sceneIds: [],
    }));
    const request = JSON.parse(
      buildContinuityBackfillPrompt(project, ["chapter_53"]).userPrompt,
    );
    expect(request.chapters).toEqual([
      {
        chapterId: "chapter_53",
        title: "第53章",
        summary: "",
        prose: "第53章已保存正文。",
      },
    ]);
  });

  it("does not count a planning skeleton or a partial extraction as a complete card", () => {
    expect(
      isCompleteChapterControl({
        responsibility: "在本幕整体大纲内推进本章。",
        openingState: "承接上一章的结果与压力。",
        closingState: "留下推进下一章的具体压力。",
        protagonistGoal: "",
        sceneUnits: [],
      }),
    ).toBe(false);
    const complete = {
      responsibility: "辨明纸路",
      openingState: "独自西行",
      closingState: "改走旧石基",
      protagonistGoal: "避开查验",
      protagonistMotive: "不愿暴露行踪",
      protagonistPlan: "不取纸毛，不踩新土",
      obstacle: "干滩留印，绕路费时",
      sceneUnits: ["远看老井后偏离水线"],
      informationPlan: "验路者身份未明",
      payoff: "获得纸路仍在使用的证据",
      unresolved: [],
      relatedThreadTitles: [],
    };
    expect(isCompleteChapterControl(complete)).toBe(true);
    expect(
      isCompleteChapterControl({ ...complete, protagonistMotive: "  " }),
    ).toBe(false);
    const project = createEmptyProject({ name: "保留完整记录" });
    project.chapters.push({
      id: "chapter_1",
      title: "有人先到",
      summary: "",
      content: "正文",
      sceneIds: [],
    });
    applyGeneratedContinuity(
      project,
      {
        chapterControls: [{ ...complete, chapterId: "chapter_1" }],
        currentStates: [],
        narrativeThreads: [],
      },
      "2026-09-08T00:00:00Z",
    );
    const saved = structuredClone(project.chapterControlCards[0]);
    applyGeneratedContinuity(
      project,
      {
        chapterControls: [
          {
            ...complete,
            chapterId: "chapter_1",
            protagonistMotive: "",
            payoff: "",
          },
        ],
        currentStates: [],
        narrativeThreads: [],
      },
      "2026-09-08T01:00:00Z",
    );
    expect(project.chapterControlCards[0]).toEqual(saved);
  });

  it("builds a bounded prose-derived backfill prompt for existing chapters", () => {
    const project = createEmptyProject({ name: "补全连续性" });
    project.chapters.push({
      id: "chapter_1",
      title: "映云井",
      summary: "陆知远看见焚村异象。",
      content: "井水映出三日后的火灾。",
      sceneIds: [],
    });

    const prompt = buildContinuityBackfillPrompt(project);

    expect(prompt.systemPrompt).toContain("已保存正文中实际发生的事实");
    expect(prompt.userPrompt).toContain('"chapterId": "chapter_1"');
    expect(prompt.userPrompt).toContain("井水映出三日后的火灾。");
    expect(prompt.userPrompt).toContain('"continuity"');
  });

  it("labels a current state with its source chapter", () => {
    const project = createEmptyProject({ name: "状态来源" });
    project.chapters.push({
      id: "chapter_1",
      title: "映云井",
      summary: "摘要",
      sceneIds: [],
    });

    expect(currentStateSourceLabel(project, "chapter_1")).toBe(
      "第 1 章 · 映云井",
    );
  });

  it("returns only current states recorded for the selected chapter", () => {
    const project = createEmptyProject({ name: "章节状态筛选" });
    const updatedAt = "2026-08-25T12:00:00.000Z";
    project.currentStateEntries.push(
      {
        id: "state_1",
        kind: "character",
        subject: "陆知远",
        state: "第 1 章状态",
        facts: [],
        openQuestions: [],
        sourceChapterId: "chapter_1",
        updatedAt,
      },
      {
        id: "state_2",
        kind: "character",
        subject: "陆知远",
        state: "第 2 章状态",
        facts: [],
        openQuestions: [],
        sourceChapterId: "chapter_2",
        updatedAt,
      },
    );

    expect(currentStateEntriesForChapter(project, "chapter_2")).toEqual([
      expect.objectContaining({ id: "state_2", state: "第 2 章状态" }),
    ]);
  });

  it("writes an unconfirmed control card, current state, and tracked story lines from saved prose", () => {
    const project = createEmptyProject({ name: "连续性回写" });
    const updatedAt = "2026-08-24T12:00:00.000Z";
    project.chapters.push({
      id: "chapter_1",
      title: "映云井",
      summary: "陆知远在井中看见三日后的焚村异象。",
      content: "陆知远看见井水映出寒井村被火吞没。",
      sceneIds: [],
    });

    applyGeneratedContinuity(
      project,
      {
        chapterControls: [
          {
            chapterId: "chapter_1",
            responsibility: "让陆知远确认焚村倒计时并决定下井。",
            openingState: "寒井村仍把枯井视为禁地。",
            closingState: "陆知远决定天亮后下井取证。",
            protagonistGoal: "确认灾象是否真实。",
            protagonistMotive: "阻止寒井村在三日后被焚毁。",
            protagonistPlan: "守到天亮后亲自下井。",
            obstacle: "村民把异象归咎于他。",
            sceneUnits: ["守井", "井中灾象", "村民围困"],
            informationPlan: "揭示倒悬星空与三日倒计时。",
            payoff: "井水显出焚村未来。",
            unresolved: ["井底为何能映出未来"],
            relatedThreadTitles: ["井中未来", "焚村倒计时"],
          },
        ],
        currentStates: [
          {
            kind: "character",
            subject: "陆知远",
            state: "确认灾象并选择主动下井。",
            facts: ["他看见三日后的焚村画面。"],
            openQuestions: ["井底异象来自何处"],
            sourceChapterId: "chapter_1",
          },
        ],
        narrativeThreads: [
          {
            title: "井中未来",
            kind: "clue",
            statement: "枯井会显出与现实重叠的未来灾象。",
            status: "active",
            evidence: ["井水映出三日后的寒井村火灾。"],
            introducedIn: "chapter_1",
            expectedWindow: "第 2–4 章",
          },
          {
            title: "焚村倒计时",
            kind: "promise",
            statement: "陆知远必须在三日内阻止寒井村被火焚毁。",
            status: "active",
            evidence: ["灾象显示火灾将在三日后发生。"],
            introducedIn: "chapter_1",
          },
        ],
      },
      updatedAt,
    );

    expect(project.chapterControlCards[0]).toMatchObject({
      chapterId: "chapter_1",
      protagonistGoal: "确认灾象是否真实。",
      relatedThreadIds: expect.arrayContaining([expect.any(String)]),
      unresolved: ["井底为何能映出未来"],
    });
    expect(project.narrativeThreads).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: "井中未来", status: "active" }),
        expect.objectContaining({ title: "焚村倒计时", kind: "promise" }),
      ]),
    );
    expect(project.currentStateEntries).toContainEqual(
      expect.objectContaining({
        kind: "character",
        sourceChapterId: "chapter_1",
        subject: "陆知远",
      }),
    );
  });

  it("never overwrites a control card that the author confirmed", () => {
    const project = createEmptyProject();
    const updatedAt = "2026-08-24T12:00:00.000Z";
    project.chapters.push({
      id: "chapter_1",
      title: "第一章",
      summary: "摘要",
      content: "正文",
      sceneIds: [],
    });
    project.chapterControlCards.push({
      id: "card_1",
      chapterId: "chapter_1",
      responsibility: "作者定稿责任",
      openingState: "",
      closingState: "",
      protagonistGoal: "",
      protagonistMotive: "",
      protagonistPlan: "",
      obstacle: "",
      sceneUnits: [],
      informationPlan: "",
      payoff: "",
      unresolved: [],
      relatedThreadIds: [],
      authorConfirmed: true,
      updatedAt,
    });

    applyGeneratedContinuity(
      project,
      {
        chapterControls: [
          {
            chapterId: "chapter_1",
            responsibility: "不得覆盖",
            openingState: "",
            closingState: "",
            protagonistGoal: "",
            protagonistMotive: "",
            protagonistPlan: "",
            obstacle: "",
            sceneUnits: [],
            informationPlan: "",
            payoff: "",
            unresolved: [],
            relatedThreadTitles: [],
          },
        ],
        currentStates: [],
        narrativeThreads: [],
      },
      updatedAt,
    );

    expect(project.chapterControlCards[0]?.responsibility).toBe("作者定稿责任");
  });
});
