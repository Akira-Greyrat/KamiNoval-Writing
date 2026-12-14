import { describe, expect, it } from "vitest";

import {
  resetRequestedChapterProgress,
  selectActProseGenerationTargetIds,
  shouldConfirmActProseRegeneration,
} from "./plot-tree-prose-regeneration";

describe("shouldConfirmActProseRegeneration", () => {
  it("requires confirmation when this request would overwrite saved prose", () => {
    expect(
      shouldConfirmActProseRegeneration({
        chapterIds: ["chapter-1", "chapter-2"],
        chapters: [
          { id: "chapter-1", content: "第一章正文" },
          { id: "chapter-2", content: "第二章正文" },
        ],
      }),
    ).toBe(true);
  });

  it("requires confirmation even when only one requested chapter already has prose", () => {
    expect(
      shouldConfirmActProseRegeneration({
        chapterIds: ["chapter-1", "chapter-2"],
        chapters: [
          { id: "chapter-1", content: "第一章正文" },
          { id: "chapter-2", content: "   " },
          { id: "unrelated", content: "不属于本幕的正文" },
        ],
      }),
    ).toBe(true);
  });

  it("does not block a failed act from resuming when no requested chapter has prose", () => {
    expect(
      shouldConfirmActProseRegeneration({
        chapterIds: ["chapter-2"],
        chapters: [
          { id: "chapter-1", content: "已完成的章节不再参与这次请求" },
          { id: "chapter-2", content: "   " },
        ],
      }),
    ).toBe(false);
  });
});

describe("selectActProseGenerationTargetIds", () => {
  it("restores every chapter as a regeneration target after confirmation", () => {
    expect(
      selectActProseGenerationTargetIds({
        chapterIds: ["chapter-1", "chapter-2"],
        completedChapterIds: new Set(["chapter-1", "chapter-2"]),
        confirmed: true,
        retryingFailedGeneration: true,
      }),
    ).toEqual(["chapter-1", "chapter-2"]);
  });
});

describe("resetRequestedChapterProgress", () => {
  it("removes only the chapters that this run will regenerate", () => {
    expect(
      resetRequestedChapterProgress({
        completedChapterIds: ["chapter-1", "chapter-2", "stale-chapter"],
        requestedChapterIds: ["chapter-2", "chapter-3"],
        validChapterIds: ["chapter-1", "chapter-2", "chapter-3"],
      }),
    ).toEqual(["chapter-1"]);
  });

  it("starts a full regeneration from zero completed chapters", () => {
    expect(
      resetRequestedChapterProgress({
        completedChapterIds: ["chapter-1", "chapter-2", "chapter-3"],
        requestedChapterIds: ["chapter-1", "chapter-2", "chapter-3"],
        validChapterIds: ["chapter-1", "chapter-2", "chapter-3"],
      }),
    ).toEqual([]);
  });
});

describe("plot-tree batch failure reporting", () => {
  it("marks confirmed and single-chapter regeneration as fresh generation requests", async () => {
    const [route, workspace] = await Promise.all([
      import("node:fs/promises").then((fs) =>
        fs.readFile(
          "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
          "utf8",
        ),
      ),
      import("node:fs/promises").then((fs) =>
        fs.readFile(
          "apps/web/app/projects/[projectId]/plot-tree/plot-tree-workspace.tsx",
          "utf8",
        ),
      ),
    ]);

    expect(route).toContain(
      "const excludeExistingProse = payload.regenerate === true;",
    );
    expect(route).toContain("excludeExistingProse,");
    expect(workspace).toContain("regenerate: confirmed,");
    expect(workspace).toContain("regenerate: true,");
  });

  it("reports the requested chapter rather than completed-count plus one", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
        "utf8",
      ),
    );

    expect(source).not.toContain("completedChapterIds.length + 1");
    expect(source).toContain("targetChapterNumber");
    expect(source).toContain("actChapterIds");
    expect(source).toContain("outside the current act range");
  });

  it("persists safe, chapter-level generation progress for the sidebar", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
        "utf8",
      ),
    );

    expect(source).toContain("export async function GET");
    expect(source).toContain("currentChapterNumber");
    expect(source).toContain("statusMessage");
    expect(source).toContain('stage: "generating"');
    expect(source).toContain('stage: "reviewing"');
    expect(source).toContain("resetRequestedChapterProgress");
  });

  it("accepts a substantial raw manuscript when a compatible provider omits JSON", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
        "utf8",
      ),
    );

    expect(source).toContain("recoverRawChapterDraft");
    expect(source).toContain(
      "minimumCharacters: aiSettings.chapterWordCountMinimum",
    );
    expect(source).toContain("generated.text");
  });

  it("places craft constraints in the initial chapter-generation prompt", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
        "utf8",
      ),
    );

    expect(source).toContain("buildChapterGenerationCraftBrief");
    expect(source).toContain("buildChapterVariationBrief");
  });

  it("does not let an informational progress poll keep chapter generation pending", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/projects/[projectId]/plot-tree/plot-tree-workspace.tsx",
        "utf8",
      ),
    );

    expect(source).toContain("let traceClosed = false");
    expect(source).toContain("if (traceClosed || pollInFlight) return;");
    expect(source).toMatch(/if \(traceClosed\) return;[\s\S]*?progress\.status === "running"/u);
    expect(source).toMatch(
      /if \(progress\.status === "running"\) \{[\s\S]*?setProseGeneration\([\s\S]*?\} else \{\s*setProseGeneration\(null\);/u,
    );
    expect(source).toMatch(
      /finish:\s*\(result:[\s\S]*?traceClosed = true;[\s\S]*?window\.clearInterval\(timer\);[\s\S]*?dispatchAssistantTraceEvent\(/u,
    );
    expect(source).not.toMatch(
      /window\.clearInterval\(timer\);\s*await poll\(\)/u,
    );
  });

  it("releases the shared act progress state after single-chapter regeneration", async () => {
    const source = await import("node:fs/promises").then((fs) =>
      fs.readFile(
        "apps/web/app/projects/[projectId]/plot-tree/plot-tree-workspace.tsx",
        "utf8",
      ),
    );

    const singleChapterRegeneration = source.slice(
      source.indexOf("async function regenerateSingleChapter()"),
      source.indexOf("function toggleWorldPatch"),
    );
    expect(singleChapterRegeneration).toMatch(
      /finally \{\s*setSingleChapterRegeneratingId\(null\);[\s\S]*?setProseGeneration\(null\);\s*\}/u,
    );
  });
});
