import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEmptyProject, createEmptyWorkspace } from "@kaminoval/domain";
import { JsonFileStorage, SqliteFileStorage } from "@kaminoval/storage";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import story from "./examples/fog-clocktower.json";
import { getStorage } from "./storage";

let baseDir: string;

beforeEach(async () => {
  baseDir = await mkdtemp(join(tmpdir(), "example-project-"));
  vi.stubEnv("KAMINOVAL_DATA_DIR", baseDir);
  vi.stubEnv("KAMINOVAL_STORAGE_BACKEND", "sqlite");
});

afterEach(async () => {
  await SqliteFileStorage.closeDatabaseForTests(baseDir);
  vi.unstubAllEnvs();
  await rm(baseDir, { recursive: true, force: true });
});

it("installs only the public manuscript, once, without credentials or history", async () => {
  const storage = getStorage();
  const list = await storage.listProjects();
  expect(list.map(({ name }) => name)).toEqual(["雾铜钟塔"]);
  expect(await storage.loadWorkspaceConfig()).toBeNull();
  const example = await storage.loadProject(list[0]!.id);
  expect(example?.chapters).toHaveLength(11);
  expect(example?.chapters.map((chapter) => chapter.content)).toEqual(
    story.chapters.map((chapter) => chapter.content.trim()),
  );
  expect(example?.scenes).toHaveLength(11);
  expect(example?.characters).toHaveLength(10);
  expect(example?.locations).toHaveLength(4);
  expect(example?.plotTree.acts).toHaveLength(2);
  expect(example?.worldbuilding.overview).toBe(story.worldbuilding.overview);
  expect(example?.assistantSessions).toEqual([]);
  expect(example?.workspaceItems).toEqual([]);
  expect(example?.novelAgentTasks).toEqual([]);
  expect(example?.novelAgentResults).toEqual([]);
  expect(JSON.stringify(story)).not.toMatch(
    /"(?:ai|providers?|model|apiKey|userKeyConfigs|prompt\w*|\w*Session\w*|imagePath|portrait|(?:dialogue|revision|stageAdvice|skillExecution|artifactPatch)History)"\s*:|\/project-assets\/|data:image/i,
  );
  await storage.deleteProject(list[0]!.id);
  await SqliteFileStorage.closeDatabaseForTests(baseDir);
  expect(await getStorage().listProjects()).toEqual([]);
});

it("keeps an existing workspace and its projects unchanged", async () => {
  const legacy = new JsonFileStorage({ baseDir });
  await legacy.saveWorkspaceConfig(createEmptyWorkspace());
  await legacy.saveProject(createEmptyProject({ name: "Existing story" }));
  expect((await getStorage().listProjects()).map(({ name }) => name)).toEqual(["Existing story"]);
});
