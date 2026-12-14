import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("writing editor autosave contract", () => {
  it("saves pending prose on page exit and only uses the ten-minute safety interval", async () => {
    const source = await readFile(
      resolve(
        process.cwd(),
        "apps/web/app/projects/[projectId]/scenes/immersive-writing-form.tsx",
      ),
      "utf8",
    );

    expect(source).toContain("const EDITOR_AUTOSAVE_INTERVAL_MS = 10 * 60 * 1000");
    expect(source).toContain("window.addEventListener(\"pagehide\", flushBeforePageExit)");
    expect(source).toContain("flushPendingDraftRef.current()");
    expect(source).not.toContain("function queueAutoSave(delay = 900)");
  });
});
