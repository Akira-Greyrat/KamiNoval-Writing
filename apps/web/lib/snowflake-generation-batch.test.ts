import { createEmptyProject } from "@kaminoval/domain";
import { describe, expect, it } from "vitest";

import {
  buildSnowflakeGenerationBatchPreview,
  commitSnowflakeGenerationBatchPreview,
} from "./snowflake-generation-batch";

function deterministicIdFactory() {
  let index = 0;

  return (prefix: string) => `${prefix}_${++index}`;
}

describe("buildSnowflakeGenerationBatchPreview", () => {
  it("creates one chapter preview by default with scene cards and draft text", () => {
    const project = createEmptyProject({
      description: "A ruined clock tower mystery.",
      genre: "steampunk mystery",
      name: "Snowflake Studio Demo",
    });
    project.snowflake.targetChapterCount = 1;
    project.snowflake.stage7SceneList = [
      {
        characterIds: ["char-1"],
        conflict: "The bell rings from a dead clock.",
        id: "scene-card-1",
        outcome: "Elias finds the anchor fragment.",
        sourceStage6SectionId: "section-1",
        summary: "Elias climbs the abandoned tower.",
        title: "Abandoned Clock Tower",
      },
    ];

    const batch = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
      now: "2026-07-07T00:00:00.000Z",
    });

    expect(batch.status).toBe("completed");
    expect(batch.targetChapterCount).toBe(1);
    expect(batch.chapterPreviews).toHaveLength(1);
    expect(batch.chapterPreviews[0].scenePreviews).toHaveLength(1);
    expect(batch.chapterPreviews[0].scenePreviews[0].sceneCard?.id).toBe(
      "scene-card-1",
    );
    expect(batch.chapterPreviews[0].draftText).toContain(
      "Abandoned Clock Tower",
    );
    expect(batch.chapterPreviews[0].draftText).toContain("写作指引：均衡节奏");
    expect(batch.chapterSlots[0]).toMatchObject({
      chapterIndex: 0,
      status: "completed",
    });
  });

  it("honors the bounded target chapter count and distributes source scenes", () => {
    const project = createEmptyProject({
      description: "",
      genre: "",
      name: "Many Chapters",
    });
    project.snowflake.targetChapterCount = 3;
    project.snowflake.stage6SynopsisSections = [
      {
        beats: ["beat 1"],
        characterIds: [],
        id: "section-1",
        outcome: "outcome 1",
        sourceStage4ParagraphId: "stage4-1",
        summary: "summary 1",
        title: "Section One",
      },
      {
        beats: ["beat 2"],
        characterIds: [],
        id: "section-2",
        outcome: "outcome 2",
        sourceStage4ParagraphId: "stage4-2",
        summary: "summary 2",
        title: "Section Two",
      },
    ];

    const batch = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
      now: "2026-07-07T00:00:00.000Z",
    });

    expect(batch.chapterPreviews).toHaveLength(3);
    expect(
      batch.chapterPreviews.map((chapter) => chapter.scenePreviews.length),
    ).toEqual([1, 1, 1]);
    expect(batch.chapterPreviews[2].scenePreviews[0].title).toBe("Section One");
    expect(batch.options.sourceStageIds).toEqual([
      "segmented_synopsis",
      "scene_cards",
    ]);
  });

  it("uses an explicitly selected chapter strategy and otherwise keeps the project default", () => {
    const project = createEmptyProject({ name: "Strategy Project" });
    project.writingGuidance.pacing = "慢燃";
    project.writingStrategies = [
      {
        ...project.writingGuidance,
        createdAt: "2026-07-07T00:00:00.000Z",
        description: "追逐场景使用的紧凑策略",
        id: "strategy-tight",
        modifiedAt: "2026-07-07T00:00:00.000Z",
        name: "追逐章",
        pacing: "紧凑",
        techniques: ["对话推进"],
      },
    ];
    project.activeWritingStrategyId = "strategy-tight";

    const selected = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
    });
    expect(selected.chapterPreviews[0].draftText).toContain("写作指引：紧凑节奏");
    expect(selected.result?.notes?.join(" ")).toContain("Strategy: 追逐章");

    project.activeWritingStrategyId = undefined;
    const fallback = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
    });
    expect(fallback.chapterPreviews[0].draftText).toContain("写作指引：慢燃节奏");
  });

  it("falls back to project summary when snowflake structure is sparse", () => {
    const project = createEmptyProject({
      description: "A single line seed.",
      genre: "",
      name: "Sparse Project",
    });
    project.snowflake.targetChapterCount = 99;

    const batch = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
      includeDraftProse: false,
      now: "2026-07-07T00:00:00.000Z",
    });

    expect(batch.targetChapterCount).toBe(20);
    expect(batch.chapterPreviews).toHaveLength(20);
    expect(batch.chapterPreviews[0].scenePreviews[0].summary).toContain(
      "A single line seed",
    );
    expect(batch.chapterPreviews[0].draftText).toBe("");
    expect(batch.options.includeDraftProse).toBe(false);
  });

  it("commits a preview batch to project chapters and scenes", () => {
    const project = createEmptyProject({
      description: "",
      genre: "",
      name: "Commit Project",
    });
    project.snowflake.stage7SceneList = [
      {
        characterIds: ["char-1"],
        conflict: "A hard choice.",
        id: "scene-card-1",
        outcome: "A door opens.",
        sourceStage6SectionId: "section-1",
        summary: "A tense scene.",
        title: "Tense Scene",
      },
    ];
    const batch = buildSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
      now: "2026-07-07T00:00:00.000Z",
    });
    project.snowflake.generationBatches.push(batch);

    const result = commitSnowflakeGenerationBatchPreview(project, {
      createIdFn: deterministicIdFactory(),
    });

    expect(result?.chapterIds).toHaveLength(1);
    expect(result?.sceneIds).toHaveLength(1);
    expect(project.chapters).toHaveLength(1);
    expect(project.scenes).toHaveLength(1);
    expect(project.chapters[0].sceneIds).toEqual([project.scenes[0].id]);
    expect(project.scenes[0]).toMatchObject({
      chapterId: project.chapters[0].id,
      conflict: "A hard choice.",
      richContent: expect.stringContaining("Tense Scene"),
      title: "Tense Scene",
    });
    expect(
      project.snowflake.generationBatches[0].chapterPreviews[0].status,
    ).toBe("committed");
    expect(project.snowflake.generationBatches[0].chapterSlots[0].status).toBe(
      "committed",
    );
    expect(project.narrative.sceneOrder).toEqual([project.scenes[0].id]);
  });
});
