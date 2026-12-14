import { describe, expect, it } from "vitest";

import { createEmptyProject } from "../src/factories";
import {
  createDefaultSnowflakeData,
  normalizeSnowflakeData,
  SNOWFLAKE_STAGE_DEFINITIONS,
} from "../src/models/snowflake";
import {
  projectAssistantSessionSchema,
  projectDataSchema,
  snowflakeChapterGenerationSlotSchema,
  snowflakeGenerationBatchSchema,
} from "../src/schemas";

const timestamp = "2026-07-07T00:00:00.000Z";

describe("snowflake workflow domain model", () => {
  it("defaults target chapter count to one", () => {
    expect(createDefaultSnowflakeData().targetChapterCount).toBe(1);
    expect(
      createEmptyProject({ name: "Snowflake defaults" }).snowflake
        .targetChapterCount,
    ).toBe(1);
    expect(normalizeSnowflakeData({}).targetChapterCount).toBe(1);
  });

  it("normalizes legacy project data without snowflake state", () => {
    const legacyProject = createEmptyProject({
      name: "Legacy import",
    }) as Record<string, unknown>;

    delete legacyProject.snowflake;

    const parsed = projectDataSchema.parse(legacyProject);

    expect(parsed.snowflake.currentStage).toBe(1);
    expect(parsed.snowflake.stage1OneSentence).toBe("");
    expect(parsed.snowflake.stage3CharacterSummaries).toEqual([]);
    expect(parsed.snowflake.targetChapterCount).toBe(1);
    expect(parsed.snowflake.generationBatches).toEqual([]);
  });

  it("keeps stage ids and order deterministic", () => {
    expect(
      SNOWFLAKE_STAGE_DEFINITIONS.map((stage) => [
        stage.order,
        stage.id,
        stage.label,
        stage.valueKey,
      ]),
    ).toEqual([
      [1, "one_sentence", "一句话", "stage1OneSentence"],
      [2, "one_paragraph", "概要", "stage2OneParagraph"],
      [3, "characters", "角色", "stage3CharacterSummaries"],
      [4, "expanded_paragraphs", "扩写", "stage4ExpandedParagraphs"],
      [5, "character_cards", "详情卡", "stage5CharacterDetails"],
      [6, "segmented_synopsis", "分段", "stage6SynopsisSections"],
      [7, "scene_cards", "场景", "stage7SceneList"],
    ]);
  });

  it("accepts snowflake assistant sessions while preserving scene sessions", () => {
    expect(
      projectAssistantSessionSchema.parse({
        id: "assistant_session_scene_1",
        scope: "scene",
        sceneId: "scene_1",
        messages: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    ).toMatchObject({
      scope: "scene",
      sceneId: "scene_1",
    });

    expect(
      projectAssistantSessionSchema.parse({
        id: "assistant_session_snowflake_1",
        scope: "snowflake",
        stageId: "one_sentence",
        messages: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    ).toMatchObject({
      scope: "snowflake",
      stageId: "one_sentence",
    });

    expect(() =>
      projectAssistantSessionSchema.parse({
        id: "assistant_session_scene_missing_id",
        scope: "scene",
        messages: [],
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    ).toThrow();
  });

  it("validates and normalizes generation batches", () => {
    const batch = snowflakeGenerationBatchSchema.parse({
      id: "snowflake_batch_1",
      status: "not-a-status",
      targetChapterCount: 0,
      options: {
        includeDraftProse: true,
        sourceStageIds: ["one_sentence", "unknown_stage", "scene_cards"],
      },
      result: {
        generatedChapterIds: ["chapter_1"],
        generatedSceneIds: ["scene_1"],
      },
      chapterSlots: [],
      chapterPreviews: [],
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    expect(batch).toMatchObject({
      id: "snowflake_batch_1",
      status: "queued",
      targetChapterCount: 1,
      options: {
        includeDraftProse: true,
        sourceStageIds: ["one_sentence", "scene_cards"],
      },
      chapterSlots: [],
      chapterPreviews: [],
      result: {
        generatedChapterIds: ["chapter_1"],
        generatedSceneIds: ["scene_1"],
        draftSceneIds: [],
        notes: [],
      },
    });
  });

  it("preserves generated chapter and scene preview data in batches", () => {
    const batch = snowflakeGenerationBatchSchema.parse({
      id: "snowflake_batch_with_previews",
      status: "running",
      targetChapterCount: 2,
      options: {
        includeDraftProse: true,
        overwriteExisting: false,
      },
      chapterSlots: [
        {
          chapterIndex: 0,
          status: "completed",
          previewChapterId: "chapter_preview_1",
          updatedAt: timestamp,
        },
        {
          chapterIndex: 1,
          status: "failed",
          error: "Provider timed out.",
          updatedAt: timestamp,
        },
      ],
      chapterPreviews: [
        {
          id: "chapter_preview_1",
          index: 0,
          title: "The Bell Goes Silent",
          summary: "Akari returns to a silent archive.",
          draftText: "The bell did not ring. It remembered.",
          status: "completed",
          scenePreviews: [
            {
              id: "scene_preview_1",
              index: 0,
              title: "Broken Bell",
              summary: "Akari finds the failed ward.",
              draftText: "Mist hung under the lintel.",
              status: "completed",
              sceneCard: {
                id: "scene_card_1",
                sourceStage6SectionId: "section_1",
                title: "Broken Bell",
                summary: "Akari finds the failed ward.",
                characterIds: ["character_akari"],
                conflict: "Ren blocks her entry.",
                outcome: "Akari realizes the ward failed before dawn.",
              },
            },
          ],
        },
      ],
      result: {
        notes: ["Preview only; nothing committed yet."],
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    expect(batch.chapterSlots).toEqual([
      {
        chapterIndex: 0,
        status: "completed",
        previewChapterId: "chapter_preview_1",
        updatedAt: timestamp,
      },
      {
        chapterIndex: 1,
        status: "failed",
        error: "Provider timed out.",
        updatedAt: timestamp,
      },
    ]);
    expect(batch.chapterPreviews[0]).toMatchObject({
      id: "chapter_preview_1",
      index: 0,
      title: "The Bell Goes Silent",
      summary: "Akari returns to a silent archive.",
      draftText: "The bell did not ring. It remembered.",
      status: "completed",
      scenePreviews: [
        {
          id: "scene_preview_1",
          index: 0,
          title: "Broken Bell",
          summary: "Akari finds the failed ward.",
          draftText: "Mist hung under the lintel.",
          status: "completed",
          sceneCard: {
            id: "scene_card_1",
            sourceStage6SectionId: "section_1",
          },
        },
      ],
    });
  });

  it("supports every per-chapter slot status", () => {
    expect(
      ["pending", "generating", "completed", "failed", "committed"].map(
        (status) =>
          snowflakeChapterGenerationSlotSchema.parse({
            chapterIndex: 0,
            status,
          }),
      ),
    ).toEqual([
      { chapterIndex: 0, status: "pending" },
      { chapterIndex: 0, status: "generating" },
      { chapterIndex: 0, status: "completed" },
      { chapterIndex: 0, status: "failed" },
      { chapterIndex: 0, status: "committed" },
    ]);
  });

  it("clamps target chapter count above twenty for legacy-safe loading", () => {
    expect(
      normalizeSnowflakeData({ targetChapterCount: 99 }).targetChapterCount,
    ).toBe(20);
    expect(
      snowflakeGenerationBatchSchema.parse({
        id: "snowflake_batch_large_count",
        status: "queued",
        targetChapterCount: 99,
        createdAt: timestamp,
        updatedAt: timestamp,
      }).targetChapterCount,
    ).toBe(20);
  });
});
