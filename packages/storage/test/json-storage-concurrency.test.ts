import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWorkspace } from "@kaminoval/domain";

import { JsonFileStorage } from "../src/local/json-storage";

describe("JsonFileStorage project write queue", () => {
  it("serializes saves made by separate request-scoped storage adapters", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));

    try {
      const firstAdapter = new JsonFileStorage({ baseDir });
      const secondAdapter = new JsonFileStorage({ baseDir });
      const workspace = createEmptyWorkspace({
        directoryPath: path.join(baseDir, "workspace"),
      });
      await firstAdapter.saveWorkspaceConfig(workspace);

      const initial = createEmptyProject({
        name: "Initial project name",
        description: "first save",
        genre: "mystery",
      });
      initial.workspaceId = workspace.id;
      const finalSnapshot = {
        ...structuredClone(initial),
        name: "Final project name",
        description: "second save",
      };

      await Promise.all([
        firstAdapter.saveProject(initial),
        secondAdapter.saveProject(finalSnapshot),
      ]);

      await expect(firstAdapter.loadProject(initial.id)).resolves.toMatchObject({
        name: "Final project name",
        description: "second save",
      });
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });
});
