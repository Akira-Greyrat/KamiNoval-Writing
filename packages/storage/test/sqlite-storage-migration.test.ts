import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWorkspace } from "@kaminoval/domain";

import { JsonFileStorage } from "../src/local/json-storage";
import { SqliteFileStorage } from "../src/local/sqlite-storage";

describe("SqliteFileStorage JSON compatibility migration", () => {
  it("imports legacy JSON once, preserves the JSON snapshot, and writes future updates to SQLite", async () => {
    const baseDir = await mkdtemp(
      path.join(tmpdir(), "kaminoval-sqlite-storage-"),
    );

    try {
      const jsonStorage = new JsonFileStorage({ baseDir });
      const workspace = createEmptyWorkspace({
        directoryPath: path.join(baseDir, "workspace"),
      });
      await jsonStorage.saveWorkspaceConfig(workspace);

      const legacyProject = createEmptyProject({
        name: "JSON migration source",
        description: "legacy snapshot",
        genre: "mystery",
      });
      legacyProject.workspaceId = workspace.id;
      await jsonStorage.saveProject(legacyProject);

      const sqliteStorage = new SqliteFileStorage({ baseDir });
      await expect(
        sqliteStorage.loadProject(legacyProject.id),
      ).resolves.toMatchObject({
        id: legacyProject.id,
        name: "JSON migration source",
        workspaceId: workspace.id,
      });
      await expect(
        access(path.join(baseDir, "kaminoval.sqlite")),
      ).resolves.toBeUndefined();
      await expect(sqliteStorage.listWorkspaceConfigs()).resolves.toHaveLength(
        1,
      );

      const updated = await sqliteStorage.loadProject(legacyProject.id);
      if (!updated) throw new Error("Migrated project is missing.");
      updated.name = "SQLite canonical update";
      updated.modifiedAt = new Date().toISOString();
      await sqliteStorage.saveProject(updated);

      await expect(
        new SqliteFileStorage({ baseDir }).loadProject(legacyProject.id),
      ).resolves.toMatchObject({
        name: "SQLite canonical update",
      });
      await expect(
        jsonStorage.loadProject(legacyProject.id),
      ).resolves.toMatchObject({
        name: "JSON migration source",
      });
    } finally {
      await SqliteFileStorage.closeDatabaseForTests(baseDir);
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("creates SQLite-only projects without requiring a JSON project directory", async () => {
    const baseDir = await mkdtemp(
      path.join(tmpdir(), "kaminoval-sqlite-storage-"),
    );

    try {
      const storage = new SqliteFileStorage({ baseDir });
      const project = createEmptyProject({
        name: "SQLite project",
        description: "created after migration",
        genre: "fantasy",
      });
      project.chapterGenerationRecords.push({
        id: "generation_1",
        taskId: "task_1",
        actId: "act_1",
        chapterId: "chapter_1",
        chapterNumber: 1,
        chapterTitle: "第一章",
        modelProvider: "deepseek",
        modelId: "deepseek-chat",
        status: "failed",
        parseMode: "unparsed",
        responseText: "模型返回了未包装的正文候选。",
        error: "未能安全解析为章节正文。",
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:01.000Z",
      });
      await storage.saveProject(project);

      await expect(storage.listProjects()).resolves.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: project.id, name: "SQLite project" }),
        ]),
      );
      await expect(
        storage.getProjectDataDirectoryPath(project.id),
      ).resolves.toContain(".sqlite-project-files");
      await expect(storage.loadProject(project.id)).resolves.toMatchObject({
        chapterGenerationRecords: [
          expect.objectContaining({
            id: "generation_1",
            status: "failed",
            responseText: "模型返回了未包装的正文候选。",
          }),
        ],
      });
    } finally {
      await SqliteFileStorage.closeDatabaseForTests(baseDir);
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("migrates an existing SQLite chapter export from the current scene editor content", async () => {
    const baseDir = await mkdtemp(
      path.join(tmpdir(), "kaminoval-sqlite-prose-migration-"),
    );

    try {
      const project = createEmptyProject({ name: "Scene prose source" });
      project.chapters = [
        {
          id: "chapter_1",
          title: "第一章",
          summary: "",
          sceneIds: ["scene_1"],
        },
      ];
      project.scenes = [
        {
          id: "scene_1",
          title: "第一场",
          chapterId: "chapter_1",
          locationId: "",
          characters: [],
          context: "编辑器当前正文",
          conflict: "",
          dialogueMode: "guided",
          dialogueScript: "",
          granularity: "scene",
          dialogueHistory: [],
          draftCandidates: [],
          connections: [],
        },
      ];
      const initialStorage = new SqliteFileStorage({ baseDir });
      await initialStorage.saveProject(project);
      await SqliteFileStorage.closeDatabaseForTests(baseDir);

      const databasePath = path.join(baseDir, "kaminoval.sqlite");
      const database = new Database(databasePath);
      const row = database
        .prepare("SELECT payload FROM projects WHERE id = ?")
        .get(project.id) as { payload: string };
      const staleProject = JSON.parse(row.payload) as typeof project;
      staleProject.chapters[0]!.content = "过期的章节正文";
      database
        .prepare("UPDATE projects SET payload = ? WHERE id = ?")
        .run(JSON.stringify(staleProject), project.id);
      database
        .prepare("DELETE FROM storage_metadata WHERE key = ?")
        .run("chapter-prose-from-scenes-v1-complete");
      database.close();

      const migratedStorage = new SqliteFileStorage({ baseDir });
      await expect(
        migratedStorage.loadProject(project.id),
      ).resolves.toMatchObject({
        chapters: [expect.objectContaining({ content: "编辑器当前正文" })],
      });
    } finally {
      await SqliteFileStorage.closeDatabaseForTests(baseDir);
      await rm(baseDir, { recursive: true, force: true });
    }
  });
});
