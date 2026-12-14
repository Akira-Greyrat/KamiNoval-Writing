import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const webRoot = join(__dirname, "..");
const repositoryRoot = join(webRoot, "..", "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

describe("interactive navigation performance contract", () => {
  it("keeps desktop sidebar navigation inside the App Router", () => {
    const navigation = source("lib/desktop-native-navigation.ts");
    const workbench = readFileSync(
      join(
        repositoryRoot,
        "packages/ui/src/components/workbench-shell-client.tsx",
      ),
      "utf8",
    );

    expect(navigation).not.toMatch(/window\.location\.assign\(/);
    expect(workbench).not.toMatch(
      /window\.location\.assign\(`\$\{target\.pathname\}/,
    );
  });

  it("loads the canvas editor stylesheet only on canvas routes", () => {
    expect(source("app/layout.tsx")).not.toContain(
      'import "tldraw/tldraw.css"',
    );
    expect(source("app/projects/[projectId]/canvas/layout.tsx")).toContain(
      'import "tldraw/tldraw.css"',
    );
  });

  it("debounces full-document editor serialization instead of doing it every animation frame", () => {
    const editor = source(
      "app/projects/[projectId]/scenes/immersive-writing-form.tsx",
    );

    expect(editor).toContain("const EDITOR_CONTENT_SYNC_DELAY_MS");
    expect(editor).toContain("window.setTimeout");
    expect(editor).not.toContain(
      "editorSyncFrameRef.current = window.requestAnimationFrame",
    );
  });

  it("coalesces graph and map pointer updates to animation frames", () => {
    const relationGraph = source(
      "app/projects/[projectId]/relations/character-force-graph.tsx",
    );
    const mapEditor = source(
      "app/projects/[projectId]/world/narrative-map-editor.tsx",
    );

    expect(relationGraph).toContain("scheduleDraggedNodeUpdate");
    expect(mapEditor).toContain("scheduleInteractionUpdate");
  });
});
