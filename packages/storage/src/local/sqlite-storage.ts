import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import {
  mergeBuiltinSkillDefinitions,
  normalizeProjectStructure,
  projectDataSchema,
  syncProjectChapterContentsFromScenes,
  workspaceConfigSchema,
  workspaceRegistrySchema,
  type ProjectData,
  type ProjectWorkspaceItem,
  type WorkspaceConfig,
  type WorkspaceRegistry,
} from "@kaminoval/domain";

import {
  ensureDirectory,
  removeDirectory,
  writeJsonFileIfChanged,
} from "./filesystem";
import {
  JsonFileStorage,
  type JsonFileStorageOptions,
  type ProjectCollectionKey,
  type WorkspaceItemCollectionKey,
} from "./json-storage";
import type {
  LocalProjectFileStorage,
  ProjectListItem,
  ProjectStorage,
  StorageAdapter,
  WorkspaceRegistryStorage,
  WorkspaceStorage,
} from "../types";

const SCHEMA_VERSION = 1;
const JSON_MIGRATION_KEY = "json-migration-v1-complete";
const CHAPTER_PROSE_MIGRATION_KEY = "chapter-prose-from-scenes-v1-complete";

type SqliteStorageState = {
  database: Database.Database;
  databasePath: string;
};

type ProjectRow = {
  payload: string;
};

type WorkspaceConfigRow = {
  payload: string;
};

type WorkspaceRegistryRow = {
  active_workspace_id: string;
};

const sqliteStates = new Map<string, Promise<SqliteStorageState>>();

/**
 * SQLite is the canonical local project store. Existing JSON data is imported
 * once, transactionally, and intentionally left untouched as a rollback
 * snapshot. Set KAMINOVAL_STORAGE_BACKEND=json to use that snapshot directly.
 */
export class SqliteFileStorage
  implements
    StorageAdapter,
    ProjectStorage,
    WorkspaceStorage,
    WorkspaceRegistryStorage,
    LocalProjectFileStorage
{
  readonly kind = "sqlite" as const;
  private readonly legacy: JsonFileStorage;

  /** Test-only cleanup for temporary databases on Windows. */
  static async closeDatabaseForTests(baseDir: string): Promise<void> {
    const resolvedBaseDir = path.resolve(baseDir);
    const state = sqliteStates.get(resolvedBaseDir);
    if (!state) return;
    sqliteStates.delete(resolvedBaseDir);
    (await state).database.close();
  }

  constructor(private readonly options: JsonFileStorageOptions & {
    createExampleProject?: () => ProjectData;
  }) {
    this.legacy = new JsonFileStorage(options);
  }

  async saveProject(project: ProjectData): Promise<void> {
    syncProjectChapterContentsFromScenes(project);
    const validatedProject = projectDataSchema.parse(
      normalizeProjectStructure(project),
    );
    const database = await this.getDatabase();
    const payload = JSON.stringify(validatedProject);

    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          `INSERT INTO projects (
            id, workspace_id, name, description, genre, status,
            created_at, modified_at, revision, payload
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          ON CONFLICT(id) DO UPDATE SET
            workspace_id = excluded.workspace_id,
            name = excluded.name,
            description = excluded.description,
            genre = excluded.genre,
            status = excluded.status,
            created_at = excluded.created_at,
            modified_at = excluded.modified_at,
            revision = projects.revision + 1,
            payload = excluded.payload`,
        )
        .run(
          validatedProject.id,
          validatedProject.workspaceId,
          validatedProject.name,
          validatedProject.description,
          validatedProject.genre,
          validatedProject.status,
          validatedProject.createdAt,
          validatedProject.modifiedAt,
          payload,
        );
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  async loadProject(projectId: string): Promise<ProjectData | null> {
    const database = await this.getDatabase();
    const row = database
      .prepare("SELECT payload FROM projects WHERE id = ?")
      .get(projectId) as ProjectRow | undefined;

    if (!row) return null;

    return projectDataSchema.parse(normalizeProjectStructure(JSON.parse(row.payload)));
  }

  async listProjects(): Promise<ProjectListItem[]> {
    const database = await this.getDatabase();
    return database
      .prepare(
        `SELECT id, workspace_id AS workspaceId, name, description, genre,
                status, created_at AS createdAt, modified_at AS modifiedAt
         FROM projects
         ORDER BY modified_at DESC`,
      )
      .all() as unknown as ProjectListItem[];
  }

  async deleteProject(projectId: string): Promise<void> {
    const database = await this.getDatabase();
    database.prepare("DELETE FROM projects WHERE id = ?").run(projectId);
    await removeDirectory(this.getMaterializedProjectDir(projectId));
  }

  async saveWorkspaceConfig(config: WorkspaceConfig): Promise<void> {
    const validatedConfig = workspaceConfigSchema.parse(config);
    const database = await this.getDatabase();
    const registry = (await this.loadWorkspaceRegistry()) ?? {
      activeWorkspaceId: validatedConfig.id,
      workspaces: [],
    };
    const workspaces = registry.workspaces.filter(
      (workspace) => workspace.id !== validatedConfig.id,
    );
    workspaces.push(validatedConfig);
    const nextRegistry: WorkspaceRegistry = {
      activeWorkspaceId: registry.activeWorkspaceId || validatedConfig.id,
      workspaces,
    };

    database.exec("BEGIN IMMEDIATE");
    try {
      this.upsertWorkspaceConfig(database, validatedConfig);
      this.saveWorkspaceRegistry(database, nextRegistry);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  async loadWorkspaceConfig(): Promise<WorkspaceConfig | null> {
    const registry = await this.loadWorkspaceRegistry();
    if (!registry) return null;
    return (
      registry.workspaces.find(
        (workspace) => workspace.id === registry.activeWorkspaceId,
      ) ?? registry.workspaces[0] ?? null
    );
  }

  async listWorkspaceConfigs(): Promise<WorkspaceConfig[]> {
    return (await this.loadWorkspaceRegistry())?.workspaces ?? [];
  }

  async setActiveWorkspaceId(workspaceId: string): Promise<void> {
    const database = await this.getDatabase();
    const registry = await this.requireWorkspaceRegistry();
    if (!registry.workspaces.some((workspace) => workspace.id === workspaceId)) {
      throw new Error("工作区不存在。");
    }

    this.saveWorkspaceRegistry(database, { ...registry, activeWorkspaceId: workspaceId });
  }

  async deleteWorkspaceConfig(workspaceId: string): Promise<void> {
    const database = await this.getDatabase();
    const registry = await this.requireWorkspaceRegistry();
    if (registry.workspaces.length <= 1) {
      throw new Error("至少需要保留一个工作区。");
    }

    const workspaces = registry.workspaces.filter(
      (workspace) => workspace.id !== workspaceId,
    );
    if (workspaces.length === registry.workspaces.length) {
      throw new Error("工作区不存在。");
    }

    database.exec("BEGIN IMMEDIATE");
    try {
      database.prepare("DELETE FROM workspace_configs WHERE id = ?").run(workspaceId);
      this.saveWorkspaceRegistry(database, {
        activeWorkspaceId:
          registry.activeWorkspaceId === workspaceId
            ? workspaces[0]!.id
            : registry.activeWorkspaceId,
        workspaces,
      });
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  async loadWorkspaceRegistry(): Promise<WorkspaceRegistry | null> {
    const database = await this.getDatabase();
    const registryRow = database
      .prepare("SELECT active_workspace_id FROM workspace_registry WHERE id = 1")
      .get() as WorkspaceRegistryRow | undefined;
    if (!registryRow) return null;

    const rows = database
      .prepare("SELECT payload FROM workspace_configs ORDER BY id")
      .all() as WorkspaceConfigRow[];
    const registry = workspaceRegistrySchema.parse({
      activeWorkspaceId: registryRow.active_workspace_id,
      workspaces: rows.map((row) => workspaceConfigSchema.parse(JSON.parse(row.payload))),
    });
    const workspaces = registry.workspaces.map((workspace) => ({
      ...workspace,
      directoryPath: workspace.directoryPath.trim() || this.options.baseDir,
      skillDefinitions: mergeBuiltinSkillDefinitions(workspace.skillDefinitions),
    }));

    return {
      activeWorkspaceId: workspaces.some(
        (workspace) => workspace.id === registry.activeWorkspaceId,
      )
        ? registry.activeWorkspaceId
        : workspaces[0]?.id ?? "",
      workspaces,
    };
  }

  async getProjectDataDirectoryPath(projectId: string): Promise<string> {
    // Existing projects keep their legacy directories for sessions and other
    // opaque desktop artifacts. New SQLite-only projects get an isolated path.
    if (await this.legacy.loadProject(projectId)) {
      return await this.legacy.getProjectDataDirectoryPath(projectId);
    }

    const project = await this.loadProject(projectId);
    if (!project) throw new Error("Project not found.");
    const directoryPath = this.getMaterializedProjectDir(projectId);
    await ensureDirectory(directoryPath);
    return directoryPath;
  }

  async getProjectCollectionItemFilePath(
    projectId: string,
    collection: ProjectCollectionKey,
    itemId: string,
  ): Promise<string> {
    const project = await this.requireProject(projectId);
    const item = project[collection].find((entry) => entry.id === itemId);
    if (!item) throw new Error("Project collection item not found.");

    const directoryPath = path.join(this.getMaterializedProjectDir(projectId), collection);
    const filePath = path.join(directoryPath, `${this.fileSegment(itemId)}.json`);
    await writeJsonFileIfChanged(filePath, item);
    return filePath;
  }

  async getWorkspaceItemFilePathForProject(
    projectId: string,
    item: ProjectWorkspaceItem,
  ): Promise<string> {
    const collection = this.workspaceItemCollection(item);
    const directoryPath = path.join(this.getMaterializedProjectDir(projectId), collection);
    const filePath = path.join(directoryPath, `${this.fileSegment(item.id)}.json`);
    await writeJsonFileIfChanged(filePath, item);
    return filePath;
  }

  async getWorkspaceItemCollectionDirectoryPath(
    projectId: string,
    collection: WorkspaceItemCollectionKey,
  ): Promise<string> {
    await this.requireProject(projectId);
    const directoryPath = path.join(this.getMaterializedProjectDir(projectId), collection);
    await ensureDirectory(directoryPath);
    return directoryPath;
  }

  private async getDatabase(): Promise<Database.Database> {
    return (await this.getState()).database;
  }

  private async getState(): Promise<SqliteStorageState> {
    const baseDir = path.resolve(this.options.baseDir);
    let state = sqliteStates.get(baseDir);
    if (!state) {
      state = this.createState(baseDir);
      sqliteStates.set(baseDir, state);
      void state.catch(() => {
        if (sqliteStates.get(baseDir) === state) sqliteStates.delete(baseDir);
      });
    }
    return await state;
  }

  private async createState(baseDir: string): Promise<SqliteStorageState> {
    await ensureDirectory(baseDir);
    const databasePath = path.join(baseDir, "kaminoval.sqlite");
    const database = new Database(databasePath, {
      nativeBinding: this.resolveNativeBindingPath(),
    });
    database.pragma("journal_mode = WAL");
    database.pragma("synchronous = FULL");
    database.pragma("foreign_keys = ON");
    database.pragma("busy_timeout = 5000");
    this.applySchema(database);
    await this.importLegacyJsonOnce(database);
    this.syncLegacyChapterProseFromScenes(database);
    return { database, databasePath };
  }

  private applySchema(database: Database.Database) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS storage_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS workspace_registry (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        active_workspace_id TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS workspace_configs (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        genre TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        modified_at TEXT NOT NULL,
        revision INTEGER NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS projects_workspace_modified_idx
        ON projects (workspace_id, modified_at DESC);
      CREATE TABLE IF NOT EXISTS json_migration_journal (
        project_id TEXT PRIMARY KEY,
        source_hash TEXT NOT NULL,
        migrated_at TEXT NOT NULL
      );
    `);
    database
      .prepare("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)")
      .run(SCHEMA_VERSION, new Date().toISOString());
  }

  private async importLegacyJsonOnce(database: Database.Database): Promise<void> {
    const migrated = database
      .prepare("SELECT value FROM storage_metadata WHERE key = ?")
      .get(JSON_MIGRATION_KEY) as { value: string } | undefined;
    if (migrated?.value === "true") return;

    const registry = await this.legacy.loadWorkspaceRegistry();
    const projects = await Promise.all(
      (await this.legacy.listProjects()).map(async (project) => {
        const loaded = await this.legacy.loadProject(project.id);
        if (!loaded) throw new Error(`无法读取 JSON 项目 ${project.id}。`);
        return loaded;
      }),
    );
    const importedAt = new Date().toISOString();

    database.exec("BEGIN IMMEDIATE");
    try {
      // Another runtime can finish initialization while we read the legacy files.
      if (database.prepare("SELECT 1 FROM storage_metadata WHERE key = ? AND value = ?").get(JSON_MIGRATION_KEY, "true")) {
        database.exec("COMMIT");
        return;
      }
      // Seed once, in the same transaction as the first-run marker. Deleting
      // the example must leave the library empty on subsequent launches.
      const seed = this.options.createExampleProject;
      const isNewLibrary = !registry && projects.length === 0 &&
        !database.prepare("SELECT 1 FROM projects LIMIT 1").get() &&
        !database.prepare("SELECT 1 FROM workspace_configs LIMIT 1").get();
      if (seed && isNewLibrary) {
        projects.push(projectDataSchema.parse(normalizeProjectStructure(seed())));
      }
      for (const workspace of registry?.workspaces ?? []) {
        this.upsertWorkspaceConfig(database, workspace, importedAt);
      }
      if (registry) this.saveWorkspaceRegistry(database, registry);

      const projectStatement = database.prepare(
        `INSERT INTO projects (
          id, workspace_id, name, description, genre, status,
          created_at, modified_at, revision, payload
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(id) DO NOTHING`,
      );
      const journalStatement = database.prepare(
        `INSERT OR REPLACE INTO json_migration_journal
          (project_id, source_hash, migrated_at) VALUES (?, ?, ?)`,
      );
      for (const project of projects) {
        const payload = JSON.stringify(project);
        projectStatement.run(
          project.id,
          project.workspaceId,
          project.name,
          project.description,
          project.genre,
          project.status,
          project.createdAt,
          project.modifiedAt,
          payload,
        );
        if (!isNewLibrary) {
          journalStatement.run(project.id, this.contentHash(payload), importedAt);
        }
      }
      database
        .prepare("INSERT OR REPLACE INTO storage_metadata (key, value) VALUES (?, ?)")
        .run(JSON_MIGRATION_KEY, "true");
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  private syncLegacyChapterProseFromScenes(database: Database.Database) {
    const completed = database
      .prepare("SELECT value FROM storage_metadata WHERE key = ?")
      .get(CHAPTER_PROSE_MIGRATION_KEY) as { value: string } | undefined;
    if (completed?.value === "true") return;

    const rows = database.prepare("SELECT id, payload FROM projects").all() as Array<
      ProjectRow & { id: string }
    >;
    const updateProject = database.prepare(
      "UPDATE projects SET revision = revision + 1, payload = ? WHERE id = ?",
    );

    database.exec("BEGIN IMMEDIATE");
    try {
      for (const row of rows) {
        const project = projectDataSchema.parse(
          normalizeProjectStructure(JSON.parse(row.payload)),
        );

        if (syncProjectChapterContentsFromScenes(project)) {
          updateProject.run(JSON.stringify(project), row.id);
        }
      }
      database
        .prepare("INSERT OR REPLACE INTO storage_metadata (key, value) VALUES (?, ?)")
        .run(CHAPTER_PROSE_MIGRATION_KEY, "true");
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  private saveWorkspaceRegistry(database: Database.Database, registry: WorkspaceRegistry) {
    const validated = workspaceRegistrySchema.parse(registry);
    database
      .prepare(
        `INSERT INTO workspace_registry (id, active_workspace_id) VALUES (1, ?)
         ON CONFLICT(id) DO UPDATE SET active_workspace_id = excluded.active_workspace_id`,
      )
      .run(validated.activeWorkspaceId);
  }

  private upsertWorkspaceConfig(
    database: Database.Database,
    config: WorkspaceConfig,
    updatedAt = new Date().toISOString(),
  ) {
    const validated = workspaceConfigSchema.parse(config);
    database
      .prepare(
        `INSERT INTO workspace_configs (id, payload, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      )
      .run(validated.id, JSON.stringify(validated), updatedAt);
  }

  private async requireProject(projectId: string): Promise<ProjectData> {
    const project = await this.loadProject(projectId);
    if (!project) throw new Error("Project not found.");
    return project;
  }

  private async requireWorkspaceRegistry(): Promise<WorkspaceRegistry> {
    const registry = await this.loadWorkspaceRegistry();
    if (!registry) throw new Error("工作区不存在。");
    return registry;
  }

  private workspaceItemCollection(
    item: ProjectWorkspaceItem,
  ): WorkspaceItemCollectionKey {
    if (item.kind === "research") return "research";
    if (item.kind === "trash") return "trash";
    return "notes";
  }

  private getMaterializedProjectDir(projectId: string): string {
    return path.join(this.options.baseDir, ".sqlite-project-files", this.fileSegment(projectId));
  }

  private fileSegment(value: string): string {
    return createHash("sha256").update(value).digest("hex").slice(0, 24);
  }

  private contentHash(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }

  /**
   * Next bundles the driver's JavaScript into a server chunk, while the native
   * binary is deliberately copied beside this workspace package in standalone
   * output. Passing it explicitly keeps local development and the Tauri
   * sidecar on the same stable driver path.
   */
  private resolveNativeBindingPath(): string | undefined {
    const configured = process.env.KAMINOVAL_SQLITE_NATIVE_BINDING?.trim();
    if (configured) return configured;

    const bindingName = `${process.platform}-${process.arch}.node`;
    const storagePackagePath = path.join(
      "packages",
      "storage",
      "node_modules",
      "better-sqlite3",
      "prebuilds",
      bindingName,
    );
    const candidates = [
      path.resolve(process.cwd(), storagePackagePath),
      path.resolve(process.cwd(), "../..", storagePackagePath),
    ];

    return candidates.find((candidate) => existsSync(candidate));
  }
}
