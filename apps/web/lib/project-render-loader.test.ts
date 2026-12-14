import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("project render loader", () => {
  it("shares the hydrated project between the project layout and major workspaces", async () => {
    const files = [
      "apps/web/app/projects/[projectId]/layout.tsx",
      "apps/web/app/projects/[projectId]/scenes/page.tsx",
      "apps/web/app/projects/[projectId]/plot-tree/page.tsx",
      "apps/web/app/projects/[projectId]/continuity/page.tsx",
    ];

    for (const file of files) {
      const source = await readFile(resolve(process.cwd(), file), "utf8");
      expect(source).toContain("loadProjectForRender");
    }
  });
});
