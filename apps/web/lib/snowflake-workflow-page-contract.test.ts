import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const webRoot = join(__dirname, "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

describe("standalone snowflake workflow page contract", () => {
  it("renders a real snowflake route instead of redirecting to scenes mode", () => {
    const page = source("app/projects/[projectId]/snowflake/page.tsx");

    expect(page).not.toContain("buildScenesModeHref");
    expect(page).not.toMatch(/redirect\(\s*[\s\S]*mode:\s*"snowflake"/);
    expect(page).toContain("WorkbenchShell");
    expect(page).toContain("getStorage()");
    expect(page).toContain('activeArea="snowflake"');
    expect(page).toContain("<InlineSnowflakeStagePanel");
  });

  it("drives stage navigation and chapter count from domain snowflake definitions", () => {
    const page = source("app/projects/[projectId]/snowflake/page.tsx");

    expect(page).toContain("SNOWFLAKE_STAGE_DEFINITIONS");
    expect(page).toContain("createDefaultSnowflakeData");
    expect(page).toContain("normalizeSnowflakeStageOrder");
    expect(page).toContain("project.snowflake.targetChapterCount");
    expect(page).toContain("saveSnowflakeTargetChapterCountAction");
    expect(page).toContain('name="stage"');
    expect(page).not.toContain('name="redirectTo"');
    expect(page).toMatch(/min=\{1\}/);
    expect(page).toMatch(/max=\{20\}/);
    expect(page).toContain("createSnowflakeGenerationBatchAction");
    expect(page).toContain("commitSnowflakeGenerationBatchAction");
    expect(page).toContain('name="includeDraftProse" value="1"');
    expect(page).toContain('name="includeDraftProse" value="0"');
    expect(page).toContain('name="batchId"');
    expect(page).toContain("latestGenerationBatch.chapterPreviews");
    expect(page).not.toContain("（待接入）");
  });

  it("adds a standalone snowflake menu item without removing chapter canvas links", () => {
    const sidebar = source("app/projects/[projectId]/kun-project-sidebar.tsx");

    expect(sidebar).toMatch(/\|\s*"snowflake"/);
    expect(sidebar).toContain("snowflakeHref");
    expect(sidebar).toContain("`/projects/${project.id}/snowflake`");
    expect(sidebar).toContain('active={activeArea === "snowflake"}');
    expect(sidebar).toContain('label="雪花步骤"');
    expect(sidebar).toContain("function canvasHref");
    expect(sidebar).toContain('activeArea === "relations"');
  });
});
