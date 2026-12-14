import { describe, expect, it } from "vitest";

import { createEmptyProject, projectDataSchema } from "../src";

describe("continuity project data", () => {
  it("creates empty continuity collections and migrates legacy project data", () => {
    const project = createEmptyProject({ name: "Continuity" });

    expect(project.chapterControlCards).toEqual([]);
    expect(project.narrativeThreads).toEqual([]);
    expect(project.currentStateEntries).toEqual([]);

    const legacy = { ...project } as Record<string, unknown>;
    delete legacy.chapterControlCards;
    delete legacy.narrativeThreads;
    delete legacy.currentStateEntries;
    delete (legacy.storySystem as Record<string, unknown>).readerKnowledge;
    (legacy.storySystem as Record<string, unknown>).commits = [
      {
        id: "legacy_commit",
        chapterId: "chapter_legacy",
        chapterTitle: "旧章节",
        summary: "旧项目中已确认的正文事实。",
        threadUpdates: [],
        review: { status: "ready", checks: [] },
        status: "accepted",
        createdAt: project.createdAt,
        acceptedAt: project.createdAt,
      },
    ];

    const migrated = projectDataSchema.parse(legacy);
    expect(migrated).toMatchObject({
      chapterControlCards: [],
      narrativeThreads: [],
      currentStateEntries: [],
      storySystem: { readerKnowledge: [] },
    });
    expect(migrated.storySystem.commits[0]?.readerKnowledgeUpdates).toEqual([]);
  });
});
