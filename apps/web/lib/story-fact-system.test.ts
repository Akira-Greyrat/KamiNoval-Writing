import { describe, expect, it } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

import {
  acceptStoryFactCommit,
  createStoryFactProposal,
  synchronizeAcceptedStoryFactProjections,
} from "./story-fact-system";

describe("story fact system", () => {
  it("keeps generated facts proposed until the author accepts their projection", () => {
    const project = createEmptyProject({ name: "事实链" });
    const now = "2026-08-10T00:00:00.000Z";
    project.chapters.push({
      id: "chapter_1",
      title: "钟声之后",
      summary: "主角找到钟塔钥匙。",
      content: "主角找到钟塔钥匙，并揭开旧约的真相。",
      plotTreeActId: "act_1",
      sceneIds: [],
    });
    project.narrativeThreads.push({
      id: "thread_key",
      title: "钟塔钥匙",
      kind: "clue",
      statement: "钥匙的去向未知。",
      status: "active",
      evidence: [],
      updatedAt: now,
    });
    project.plotTree.acts.push({
      id: "act_1",
      volumeId: "volume_1",
      title: "找回钥匙",
      summary: "主角取得钥匙。",
      chapterStart: 1,
      chapterEnd: 1,
      beats: [],
      storyPhase: "development",
      longLineChanges: [
        {
          kind: "truth",
          title: "钥匙谜团回收",
          change: "主角取得钥匙并兑现此前的谜团。",
          threadIds: ["thread_key"],
        },
      ],
      outlineConfirmed: true,
      createdAt: now,
      updatedAt: now,
    });

    const proposal = createStoryFactProposal({
      actId: "act_1",
      chapterId: "chapter_1",
      chapterTitle: "钟声之后",
      project,
      summary: "主角取得钟塔钥匙，旧约的谜团被揭晓。",
      extractedThreadUpdates: [
        {
          threadId: "thread_key",
          kind: "resolve",
          evidence: "主角取得钟塔钥匙。",
        },
      ],
      readerKnowledgeUpdates: [
        {
          threadId: "thread_key",
          subject: "钟塔钥匙的真实用途",
          readerState: "confirmed",
          characterKnowledge: [
            { characterId: "protagonist", state: "knows" },
          ],
          evidence: "主角找到钟塔钥匙，并揭开旧约的真相。",
          delivery: "evidence",
        },
      ],
      updatedAt: now,
    });
    project.storySystem.commits.push(proposal);

    expect(project.narrativeThreads[0]?.status).toBe("active");
    expect(proposal.status).toBe("proposed");
    expect(proposal.review.status).toBe("ready");

    acceptStoryFactCommit(project, proposal.id, "2026-08-10T00:01:00.000Z");

    expect(project.narrativeThreads[0]?.status).toBe("resolved");
    expect(project.currentStateEntries).toHaveLength(1);
    expect(project.storySystem.memory[0]?.commitId).toBe(proposal.id);
    expect(project.storySystem.searchIndex[0]?.keywords).toContain("钟塔钥匙");
    expect(project.storySystem.readerKnowledge).toMatchObject([
      {
        commitId: proposal.id,
        subject: "钟塔钥匙的真实用途",
        readerState: "confirmed",
      },
    ]);
  });

  it("blocks a final-act fact proposal that leaves required lines unaccounted for", () => {
    const project = createEmptyProject();
    const now = "2026-08-10T00:00:00.000Z";
    project.narrativeThreads.push({
      id: "thread_final",
      title: "最终谜团",
      kind: "clue",
      statement: "尚未回收。",
      status: "active",
      evidence: [],
      updatedAt: now,
    });
    project.plotTree.storyContract.mustResolveThreadIds = ["thread_final"];
    project.plotTree.acts.push({
      id: "act_final",
      volumeId: "volume_1",
      title: "终幕",
      summary: "终局。",
      chapterStart: 1,
      chapterEnd: 1,
      beats: [],
      storyPhase: "finale",
      longLineChanges: [],
      outlineConfirmed: true,
      createdAt: now,
      updatedAt: now,
    });

    const proposal = createStoryFactProposal({
      actId: "act_final",
      chapterId: "chapter_final",
      chapterTitle: "终幕",
      project,
      summary: "故事结束。",
      updatedAt: now,
    });

    expect(proposal.review.status).toBe("blocked");
    expect(proposal.review.checks.map((check) => check.code)).toContain(
      "finale-required-lines-open",
    );
  });

  it("repairs missing derived projections without changing accepted facts", () => {
    const project = createEmptyProject({ name: "重试同步" });
    const now = "2026-08-10T00:00:00.000Z";
    project.chapters.push({
      id: "chapter_retry",
      title: "回声",
      summary: "钟塔回应。",
      content: "钟塔回应了主角。",
      sceneIds: [],
    });
    const proposal = createStoryFactProposal({
      chapterId: "chapter_retry",
      chapterTitle: "回声",
      project,
      summary: "钟塔回应了主角。",
      updatedAt: now,
    });
    project.storySystem.commits.push(proposal);
    acceptStoryFactCommit(project, proposal.id, now);
    project.currentStateEntries = [];
    project.storySystem.memory = [];
    project.storySystem.searchIndex = [];
    project.storySystem.readerKnowledge = [];

    expect(
      synchronizeAcceptedStoryFactProjections(
        project,
        "2026-08-10T00:02:00.000Z",
      ),
    ).toBe(1);
    expect(project.storySystem.commits[0]?.status).toBe("accepted");
    expect(project.currentStateEntries[0]?.sourceChapterId).toBe("chapter_retry");
    expect(project.storySystem.memory[0]?.commitId).toBe(proposal.id);
    expect(project.storySystem.searchIndex[0]?.commitId).toBe(proposal.id);
    expect(project.storySystem.readerKnowledge).toEqual([]);
  });

  it("repairs accepted reader knowledge projections from the fact commit", () => {
    const project = createEmptyProject({ name: "读者认知" });
    const now = "2026-08-10T00:00:00.000Z";
    const proposal = createStoryFactProposal({
      chapterId: "chapter_knowledge",
      chapterTitle: "灯下密函",
      project,
      summary: "读者看见密函上的伪造印记。",
      readerKnowledgeUpdates: [
        {
          subject: "密函的印记可信度",
          readerState: "misdirected",
          characterKnowledge: [],
          evidence: "密函的印记在灯下显出不合规的缺口。",
          delivery: "evidence",
        },
      ],
      updatedAt: now,
    });
    project.storySystem.commits.push(proposal);
    acceptStoryFactCommit(project, proposal.id, now);
    project.storySystem.readerKnowledge = [];

    synchronizeAcceptedStoryFactProjections(project, now);

    expect(project.storySystem.readerKnowledge).toMatchObject([
      {
        commitId: proposal.id,
        subject: "密函的印记可信度",
        readerState: "misdirected",
      },
    ]);
  });
});
