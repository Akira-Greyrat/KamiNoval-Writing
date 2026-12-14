import { describe, expect, it } from "vitest";

import {
  buildScenesModeHref,
  normalizeScenesWorkbenchState,
} from "./inline-snowflake-workbench";

describe("inline snowflake workbench helpers", () => {
  it("falls back to chapter mode and current snowflake stage", () => {
    expect(
      normalizeScenesWorkbenchState(
        { chapter: undefined, mode: undefined, stage: undefined },
        { currentStage: 6, defaultChapterId: "chapter_1" },
      ),
    ).toEqual({
      chapterId: "chapter_1",
      mode: "chapter",
      stage: 6,
    });
  });

  it("accepts valid snowflake mode and stage values", () => {
    expect(
      normalizeScenesWorkbenchState(
        { chapter: "chapter_2", mode: "snowflake", stage: "4" },
        { currentStage: 7, defaultChapterId: "chapter_1" },
      ),
    ).toEqual({
      chapterId: "chapter_2",
      mode: "snowflake",
      stage: 4,
    });
  });

  it("builds stable scene mode links", () => {
    expect(
      buildScenesModeHref({
        projectId: "project_demo",
        chapterId: "chapter_3",
        mode: "snowflake",
        stage: 5,
      }),
    ).toBe("/projects/project_demo/scenes?chapter=chapter_3&mode=snowflake&stage=5");
  });
});
