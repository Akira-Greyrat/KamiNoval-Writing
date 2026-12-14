import path from "node:path";

import {
  DEFAULT_WORKSPACE_ID,
  mergeBuiltinSkillDefinitions,
  normalizeProjectStructure,
  projectDataSchema,
  syncProjectChapterContentsFromScenes,
  workspaceConfigSchema,
  workspaceRegistrySchema,
  type Chapter,
  type Character,
  type Location,
  type PlotTreeData,
  type ProjectData,
  type ProjectWorkspaceItem,
  type Scene,
  type WritingStyleProfile,
  type WorkspaceConfig,
  type WorkspaceRegistry,
} from "@kaminoval/domain";

import {
  ensureDirectory,
  listDirectories,
  listFiles,
  moveDirectory,
  pathExists,
  readJsonFile,
  removeDirectory,
  removeFile,
  writeJsonFile,
  writeJsonFileIfChanged,
} from "./filesystem";
import type {
  ProjectListItem,
  ProjectStorage,
  StorageAdapter,
  WorkspaceRegistryStorage,
  WorkspaceStorage,
} from "../types";

export interface JsonFileStorageOptions {
  baseDir: string;
}

export type ProjectCollectionKey =
  "chapters" | "characters" | "locations" | "scenes" | "writingStyles";
export type WorkspaceItemCollectionKey = "notes" | "research" | "trash";
type SplitCollectionKey = ProjectCollectionKey | WorkspaceItemCollectionKey;

type ProjectCollectionMap = {
  chapters: Chapter;
  characters: Character;
  locations: Location;
  scenes: Scene;
  writingStyles: WritingStyleProfile;
};

type SplitProjectManifest = Partial<ProjectData> & {
  storageLayout?: {
    version: 2 | 3 | 4 | 5;
    collections?: Partial<Record<SplitCollectionKey, string[]>>;
    content?: Partial<Record<ProjectContentKey, string>>;
  };
};

type ProjectContentKey =
  | "canvasDocument"
  | "worldbuilding"
  | "snowflake"
  | "plotTree"
  | "writingStrategies"
  | "writingGuidance"
  | "narrative"
  | "chapterControlCards"
  | "narrativeThreads"
  | "currentStateEntries"
  | "assistantSessions"
  | "chapterGenerationRecords"
  | "skillPreference"
  | "skillExecutionHistory"
  | "novelAgentSettings"
  | "novelAgentTasks"
  | "novelAgentResults"
  | "artifactPatchHistory";

type ProjectManifestConfig = Pick<
  ProjectData,
  | "id"
  | "workspaceId"
  | "name"
  | "description"
  | "genre"
  | "status"
  | "theme"
  | "onboarding"
  | "familyTree"
  | "timelineDocument"
  | "createdAt"
  | "modifiedAt"
  | "activeWritingStyleId"
  | "activeWritingStrategyId"
>;

type PlotTreeIndex = Omit<PlotTreeData, "acts"> & {
  actIds: string[];
};

const splitProjectCollections = [
  "chapters",
  "characters",
  "locations",
  "scenes",
  "writingStyles",
] as const satisfies ProjectCollectionKey[];

const workspaceItemCollections = [
  "notes",
  "research",
  "trash",
] as const satisfies WorkspaceItemCollectionKey[];

// These were virtual sidebar-only Research entries.  A short-lived build
// accidentally persisted their ids in a few projects, so remove them during
// loading and let the two real research documents be the single source of
// truth for both reading and AI context.
const LEGACY_VIRTUAL_RESEARCH_IDS = new Set([
  "research-built-in-jump-cut",
  "research-built-in-rhythm",
]);

const projectContentKeys = [
  "canvasDocument",
  "worldbuilding",
  "snowflake",
  "plotTree",
  "writingStrategies",
  "writingGuidance",
  "narrative",
  "chapterControlCards",
  "narrativeThreads",
  "currentStateEntries",
  "assistantSessions",
  "chapterGenerationRecords",
  "skillPreference",
  "skillExecutionHistory",
  "novelAgentSettings",
  "novelAgentTasks",
  "novelAgentResults",
  "artifactPatchHistory",
] as const satisfies ProjectContentKey[];

// Web routes construct a lightweight storage adapter per request. Keep this
// process-local lookup cache outside the instance so opening another project
// tab does not repeatedly scan every workspace directory and manifest.
const projectDirectoryCache = new Map<string, string>();
const readableLayoutCache = new Map<string, string>();
const projectWriteQueues = new Map<string, Promise<void>>();

export class JsonFileStorage
  implements
    StorageAdapter,
    ProjectStorage,
    WorkspaceStorage,
    WorkspaceRegistryStorage
{
  readonly kind = "json" as const;

  constructor(private readonly options: JsonFileStorageOptions) {}

  async saveProject(project: ProjectData): Promise<void> {
    return this.withProjectWriteLock(project.id, () =>
      this.saveProjectUnlocked(project),
    );
  }

  /**
   * The web layer creates a storage adapter per request, so instance fields
   * cannot serialize concurrent saves. Keep a process-wide queue per project
   * until the SQLite migration supplies transactional writes.
   */
  private async withProjectWriteLock<T>(
    projectId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const previous = projectWriteQueues.get(projectId) ?? Promise.resolve();
    let releaseCurrent!: () => void;
    const currentGate = new Promise<void>((resolve) => {
      releaseCurrent = resolve;
    });
    const current = previous.then(() => currentGate);
    projectWriteQueues.set(projectId, current);

    await previous;
    try {
      return await operation();
    } finally {
      releaseCurrent();
      if (projectWriteQueues.get(projectId) === current) {
        projectWriteQueues.delete(projectId);
      }
    }
  }

  private async saveProjectUnlocked(project: ProjectData): Promise<void> {
    const validatedProject = this.materializeChapterContents(
      projectDataSchema.parse(normalizeProjectStructure(project)),
    );
    const manifest = this.createProjectManifest(validatedProject);
    const projectDir = await this.resolveProjectDir(validatedProject.id);
    const projectsDir = await this.getProjectsDirForWorkspace(
      validatedProject.workspaceId,
    );
    const namedProjectDir = path.join(
      projectsDir,
      this.getProjectDirectoryName(validatedProject),
    );

    await ensureDirectory(projectsDir);
    await this.assertNoUnexpectedBulkCollectionDeletion(
      projectDir,
      validatedProject,
    );

    if (projectDir !== namedProjectDir && (await pathExists(projectDir))) {
      await moveDirectory(projectDir, namedProjectDir);
    }

    await Promise.all([
      this.writeProjectContent(namedProjectDir, validatedProject),
      ...splitProjectCollections.map((collection) =>
        this.writeProjectCollection(
          namedProjectDir,
          collection,
          validatedProject[collection],
        ),
      ),
      ...workspaceItemCollections.map((collection) =>
        this.writeWorkspaceItemCollection(
          namedProjectDir,
          collection,
          validatedProject.workspaceItems.filter(
            (item) => this.getWorkspaceItemCollection(item) === collection,
          ),
        ),
      ),
      ...splitProjectCollections.map((collection) =>
        this.writeCollectionIndex(
          namedProjectDir,
          collection,
          validatedProject[collection].map((item) => item.id),
        ),
      ),
      ...workspaceItemCollections.map((collection) =>
        this.writeCollectionIndex(
          namedProjectDir,
          collection,
          validatedProject.workspaceItems
            .filter(
              (item) => this.getWorkspaceItemCollection(item) === collection,
            )
            .map((item) => item.id),
        ),
      ),
    ]);
    // Write the compact manifest last so an interrupted migration never loses
    // the legacy inline payload before its dedicated files have been created.
    await writeJsonFileIfChanged(
      this.getProjectFilePath(namedProjectDir),
      manifest,
    );
    this.cacheProjectDirectory(validatedProject.id, namedProjectDir);
    this.cacheReadableLayout(namedProjectDir, validatedProject.modifiedAt);
  }

  async loadProject(projectId: string): Promise<ProjectData | null> {
    const projectDir = await this.resolveProjectDir(projectId);
    const raw = await readJsonFile(this.getProjectFilePath(projectDir));

    if (raw === null) {
      return null;
    }

    const manifest = raw as SplitProjectManifest;
    const [
      splitCollections,
      splitWorkspaceItems,
      splitContent,
      owningWorkspaceId,
    ] = await Promise.all([
      this.readProjectCollections(projectDir, manifest),
      this.readWorkspaceItemCollections(projectDir, manifest),
      this.readProjectContent(projectDir, manifest),
      this.getWorkspaceIdForProjectDir(projectDir),
    ]);
    const projectWithCollections = {
      ...manifest,
      ...splitContent,
      ...splitCollections,
      workspaceItems: splitWorkspaceItems ?? [],
    };

    const loadedProject = normalizeProjectStructure(
      projectDataSchema.parse(projectWithCollections),
    );
    const manifestWorkspaceId =
      typeof manifest.workspaceId === "string"
        ? manifest.workspaceId.trim()
        : "";
    const projectWithWorkspace =
      owningWorkspaceId && loadedProject.workspaceId !== owningWorkspaceId
        ? { ...loadedProject, workspaceId: owningWorkspaceId }
        : loadedProject;
    const project = this.removeLegacyVirtualResearchItems(projectWithWorkspace);

    // Persist the default workspace relation when a legacy manifest is first
    // opened, so project ownership is not merely a UI-derived fallback.
    const needsWorkspaceMigration =
      !manifestWorkspaceId ||
      (owningWorkspaceId !== undefined &&
        loadedProject.workspaceId !== owningWorkspaceId);

    if (
      project !== loadedProject ||
      needsWorkspaceMigration ||
      (await this.needsReadableLayout(project, projectDir, manifest))
    ) {
      await this.saveProject(project);
    }

    return project;
  }

  async listProjects(): Promise<ProjectListItem[]> {
    const registry = await this.loadWorkspaceRegistry();
    const workspaceProjectDirectories = registry
      ? registry.workspaces.map((workspace) => ({
          projectsDir: path.join(
            workspace.directoryPath || this.options.baseDir,
            "projects",
          ),
          workspaceId: workspace.id,
        }))
      : [
          {
            projectsDir: this.getProjectsDir(),
            workspaceId: DEFAULT_WORKSPACE_ID,
          },
        ];
    const seenProjectDirectories = new Set<string>();
    const projectLocations = (
      await Promise.all(
        workspaceProjectDirectories.map(
          async ({ projectsDir, workspaceId }) => {
            const normalizedProjectsDir = path.resolve(projectsDir);
            if (seenProjectDirectories.has(normalizedProjectsDir)) return [];
            seenProjectDirectories.add(normalizedProjectsDir);
            return (await listDirectories(projectsDir)).map(
              (directoryName) => ({
                projectDir: path.join(projectsDir, directoryName),
                workspaceId,
              }),
            );
          },
        ),
      )
    ).flat();
    const projects = await Promise.all(
      projectLocations.map(({ projectDir, workspaceId }) =>
        this.loadProjectFromDirectory(projectDir, workspaceId),
      ),
    );

    return projects
      .filter((project): project is ProjectData => project !== null)
      .map((project) => ({
        id: project.id,
        workspaceId: project.workspaceId,
        name: project.name,
        description: project.description,
        genre: project.genre,
        status: project.status,
        createdAt: project.createdAt,
        modifiedAt: project.modifiedAt,
      }))
      .sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt));
  }

  async deleteProject(projectId: string): Promise<void> {
    const projectDir = await this.resolveProjectDir(projectId);
    await removeDirectory(projectDir);
    projectDirectoryCache.delete(this.projectDirectoryCacheKey(projectId));
    readableLayoutCache.delete(path.resolve(projectDir));
  }

  async getProjectDataDirectoryPath(projectId: string): Promise<string> {
    return await this.resolveProjectDir(projectId);
  }

  async saveWorkspaceConfig(config: WorkspaceConfig): Promise<void> {
    const validatedConfig = workspaceConfigSchema.parse(config);
    const registry = (await this.loadWorkspaceRegistry()) ?? {
      activeWorkspaceId: validatedConfig.id,
      workspaces: [],
    };
    const existingIndex = registry.workspaces.findIndex(
      (workspace) => workspace.id === validatedConfig.id,
    );

    if (existingIndex >= 0) {
      registry.workspaces[existingIndex] = validatedConfig;
    } else {
      registry.workspaces.push(validatedConfig);
    }

    if (!registry.activeWorkspaceId) {
      registry.activeWorkspaceId = validatedConfig.id;
    }

    await this.saveWorkspaceRegistry(registry);
  }

  async loadWorkspaceConfig(): Promise<WorkspaceConfig | null> {
    const registry = await this.loadWorkspaceRegistry();

    if (!registry) {
      return null;
    }

    return (
      registry.workspaces.find(
        (workspace) => workspace.id === registry.activeWorkspaceId,
      ) ??
      registry.workspaces[0] ??
      null
    );
  }

  async listWorkspaceConfigs(): Promise<WorkspaceConfig[]> {
    return (await this.loadWorkspaceRegistry())?.workspaces ?? [];
  }

  async setActiveWorkspaceId(workspaceId: string): Promise<void> {
    const registry = await this.loadWorkspaceRegistry();

    if (
      !registry ||
      !registry.workspaces.some((workspace) => workspace.id === workspaceId)
    ) {
      throw new Error("工作区不存在。");
    }

    registry.activeWorkspaceId = workspaceId;
    await this.saveWorkspaceRegistry(registry);
  }

  async deleteWorkspaceConfig(workspaceId: string): Promise<void> {
    const registry = await this.loadWorkspaceRegistry();

    if (!registry) {
      throw new Error("工作区不存在。");
    }

    if (registry.workspaces.length <= 1) {
      throw new Error("至少需要保留一个工作区。");
    }

    const remaining = registry.workspaces.filter(
      (workspace) => workspace.id !== workspaceId,
    );

    if (remaining.length === registry.workspaces.length) {
      throw new Error("工作区不存在。");
    }

    registry.workspaces = remaining;
    if (registry.activeWorkspaceId === workspaceId) {
      registry.activeWorkspaceId = remaining[0]!.id;
    }
    await this.saveWorkspaceRegistry(registry);
  }

  async loadWorkspaceRegistry(): Promise<WorkspaceRegistry | null> {
    const workspaceFilePath = this.getWorkspaceFilePath();
    const exists = await pathExists(workspaceFilePath);

    if (!exists) {
      return null;
    }

    const raw = await readJsonFile(workspaceFilePath);

    if (raw === null) {
      return null;
    }

    const parsedRegistry = workspaceRegistrySchema.safeParse(raw);
    const registry = parsedRegistry.success
      ? parsedRegistry.data
      : {
          activeWorkspaceId: DEFAULT_WORKSPACE_ID,
          workspaces: [workspaceConfigSchema.parse(raw)],
        };
    const normalized: WorkspaceRegistry = {
      activeWorkspaceId: registry.workspaces.some(
        (workspace) => workspace.id === registry.activeWorkspaceId,
      )
        ? registry.activeWorkspaceId
        : registry.workspaces[0]!.id,
      workspaces: registry.workspaces.map((workspace) => ({
        ...workspace,
        directoryPath: workspace.directoryPath.trim() || this.options.baseDir,
        skillDefinitions: mergeBuiltinSkillDefinitions(
          workspace.skillDefinitions,
        ),
      })),
    };

    // Older installations stored a single WorkspaceConfig in this file. The
    // first read upgrades it in place, without changing existing project data.
    if (
      !parsedRegistry.success ||
      registry.workspaces.some((workspace) => !workspace.directoryPath.trim())
    ) {
      await this.saveWorkspaceRegistry(normalized);
    }

    return normalized;
  }

  private async saveWorkspaceRegistry(
    registry: WorkspaceRegistry,
  ): Promise<void> {
    const validatedRegistry = workspaceRegistrySchema.parse(registry);
    await ensureDirectory(this.getWorkspaceDir());
    await writeJsonFile(this.getWorkspaceFilePath(), validatedRegistry);
  }

  async getProjectCollectionItemFilePath(
    projectId: string,
    collection: ProjectCollectionKey,
    itemId: string,
  ): Promise<string> {
    const project = await this.loadProject(projectId);

    if (!project) {
      throw new Error("Project not found.");
    }

    const item = project[collection].find((entry) => entry.id === itemId);

    if (!item) {
      throw new Error("Project collection item not found.");
    }

    return this.getProjectCollectionFilePath(
      await this.resolveProjectDir(projectId),
      collection,
      item,
      project[collection].findIndex((entry) => entry.id === itemId),
    );
  }

  async getWorkspaceItemFilePathForProject(
    projectId: string,
    item: ProjectWorkspaceItem,
  ): Promise<string> {
    return this.getWorkspaceItemFilePath(
      await this.resolveProjectDir(projectId),
      this.getWorkspaceItemCollection(item),
      item,
    );
  }

  async getWorkspaceItemCollectionDirectoryPath(
    projectId: string,
    collection: WorkspaceItemCollectionKey,
  ): Promise<string> {
    const directoryPath = this.getWorkspaceItemCollectionDir(
      await this.resolveProjectDir(projectId),
      collection,
    );
    await ensureDirectory(directoryPath);
    return directoryPath;
  }

  private getWorkspaceItemCollection(
    item: ProjectWorkspaceItem,
  ): WorkspaceItemCollectionKey {
    if (item.kind === "research") {
      return "research";
    }

    if (item.kind === "trash") {
      return "trash";
    }

    return "notes";
  }

  private async writeCollectionIndex(
    projectDir: string,
    collection: SplitCollectionKey,
    ids: string[],
  ): Promise<void> {
    await ensureDirectory(this.getProjectIndexDir(projectDir));
    await writeJsonFileIfChanged(
      this.getProjectIndexFilePath(projectDir, collection),
      {
        collection,
        ids,
        version: 1,
      },
    );
  }

  private async readCollectionIndex(
    projectDir: string,
    collection: SplitCollectionKey,
  ): Promise<string[] | null> {
    const payload = await readJsonFile(
      this.getProjectIndexFilePath(projectDir, collection),
    );

    if (!payload || typeof payload !== "object") {
      return null;
    }

    const ids = (payload as { ids?: unknown }).ids;

    if (!Array.isArray(ids)) {
      return null;
    }

    return ids.filter((item): item is string => typeof item === "string");
  }

  private async writeProjectCollection<Key extends ProjectCollectionKey>(
    projectDir: string,
    collection: Key,
    items: ProjectCollectionMap[Key][],
  ): Promise<void> {
    const collectionDir = this.getProjectCollectionDir(projectDir, collection);
    await ensureDirectory(collectionDir);
    const expectedFileNames = new Set(
      items.map((item, index) =>
        path.basename(
          this.getProjectCollectionFilePath(
            projectDir,
            collection,
            item,
            index,
          ),
        ),
      ),
    );
    await Promise.all(
      items.map((item, index) =>
        writeJsonFileIfChanged(
          this.getProjectCollectionFilePath(
            projectDir,
            collection,
            item,
            index,
          ),
          item,
        ),
      ),
    );
    const staleFileNames = (await listFiles(collectionDir)).filter(
      (fileName) => !expectedFileNames.has(fileName),
    );
    await Promise.all(
      staleFileNames.map((fileName) =>
        removeFile(path.join(collectionDir, fileName)),
      ),
    );
  }

  /**
   * A normal edit may remove the last item from one collection, but clearing
   * several populated collections in one snapshot means the caller almost
   * certainly loaded an incomplete project. Refuse that write before touching
   * any files so a malformed migration or partial API payload cannot erase a
   * whole project.
   */
  private async assertNoUnexpectedBulkCollectionDeletion(
    projectDir: string,
    project: ProjectData,
  ): Promise<void> {
    if (!(await pathExists(this.getProjectFilePath(projectDir)))) return;

    const threatenedProjectCollections = await Promise.all(
      splitProjectCollections.map(async (collection) => ({
        collection,
        hasExistingFiles:
          (
            await listFiles(
              this.getProjectCollectionDir(projectDir, collection),
            )
          ).length > 0,
        willBeEmpty: project[collection].length === 0,
      })),
    );
    const threatenedWorkspaceCollections = await Promise.all(
      workspaceItemCollections.map(async (collection) => ({
        collection,
        hasExistingFiles:
          (
            await listFiles(
              this.getWorkspaceItemCollectionDir(projectDir, collection),
            )
          ).length > 0,
        willBeEmpty: !project.workspaceItems.some(
          (item) => this.getWorkspaceItemCollection(item) === collection,
        ),
      })),
    );
    const threatenedCollections = [
      ...threatenedProjectCollections,
      ...threatenedWorkspaceCollections,
    ]
      .filter(
        ({ hasExistingFiles, willBeEmpty }) => hasExistingFiles && willBeEmpty,
      )
      .map(({ collection }) => collection);

    if (threatenedCollections.length >= 2) {
      throw new Error(
        `Refusing to clear multiple populated project collections in one save: ${threatenedCollections.join(", ")}`,
      );
    }
  }

  private async readProjectCollections(
    projectDir: string,
    manifest: SplitProjectManifest,
  ): Promise<Partial<Pick<ProjectData, ProjectCollectionKey>>> {
    const entries = await Promise.all(
      splitProjectCollections.map(async (collection) => {
        const items = await this.readProjectCollection(
          projectDir,
          collection,
          manifest,
        );
        return [collection, items] as const;
      }),
    );

    return entries.reduce<Partial<Pick<ProjectData, ProjectCollectionKey>>>(
      (collections, [collection, items]) => {
        if (items !== null) {
          collections[collection] = items as never;
        }

        return collections;
      },
      {},
    );
  }

  private async readProjectCollection<Key extends ProjectCollectionKey>(
    projectDir: string,
    collection: Key,
    manifest: SplitProjectManifest,
  ): Promise<ProjectCollectionMap[Key][] | null> {
    const collectionDir = this.getProjectCollectionDir(projectDir, collection);
    const fileNames = await listFiles(collectionDir);
    const items = await Promise.all(
      fileNames.map((fileName) =>
        readJsonFile(path.join(collectionDir, fileName)),
      ),
    );
    const itemById = new Map<string, ProjectCollectionMap[Key]>();

    for (const item of items) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as { id?: unknown }).id === "string"
      ) {
        itemById.set(
          (item as { id: string }).id,
          item as ProjectCollectionMap[Key],
        );
      }
    }

    if (itemById.size === 0) {
      const inlineItems = manifest[collection];
      if (Array.isArray(inlineItems)) {
        return inlineItems as ProjectCollectionMap[Key][];
      }

      // A split-layout project intentionally stores empty collections as an
      // empty directory. Do not drop those fields when rebuilding the
      // project, otherwise a newly created project cannot pass the schema on
      // its first subsequent list/load operation.
      if (await pathExists(collectionDir)) {
        return [];
      }

      return null;
    }

    const preferredIds =
      (await this.readCollectionIndex(projectDir, collection)) ??
      manifest.storageLayout?.collections?.[collection] ??
      [];
    const orderedIds = [
      ...preferredIds.filter((itemId) => itemById.has(itemId)),
      ...[...itemById.keys()]
        .filter((itemId) => !preferredIds.includes(itemId))
        .sort((left, right) => left.localeCompare(right)),
    ];

    return orderedIds
      .map((itemId) => itemById.get(itemId))
      .filter((item): item is ProjectCollectionMap[Key] => item !== undefined);
  }

  private getWorkspaceItemCollectionDir(
    projectDir: string,
    collection: WorkspaceItemCollectionKey,
  ): string {
    return path.join(projectDir, collection);
  }

  private getWorkspaceItemFilePath(
    projectDir: string,
    collection: WorkspaceItemCollectionKey,
    item: ProjectWorkspaceItem,
  ): string {
    return path.join(
      this.getWorkspaceItemCollectionDir(projectDir, collection),
      this.getCollectionFileName(item.title, item.id),
    );
  }

  private async writeWorkspaceItemCollection(
    projectDir: string,
    collection: WorkspaceItemCollectionKey,
    items: ProjectWorkspaceItem[],
  ): Promise<void> {
    const collectionDir = this.getWorkspaceItemCollectionDir(
      projectDir,
      collection,
    );
    await ensureDirectory(collectionDir);
    const expectedFileNames = new Set(
      items.map((item) =>
        path.basename(
          this.getWorkspaceItemFilePath(projectDir, collection, item),
        ),
      ),
    );
    await Promise.all(
      items.map((item) =>
        writeJsonFileIfChanged(
          this.getWorkspaceItemFilePath(projectDir, collection, item),
          item,
        ),
      ),
    );
    const staleFileNames = (await listFiles(collectionDir)).filter(
      (fileName) => !expectedFileNames.has(fileName),
    );
    await Promise.all(
      staleFileNames.map((fileName) =>
        removeFile(path.join(collectionDir, fileName)),
      ),
    );
  }

  private async readWorkspaceItemCollections(
    projectDir: string,
    manifest: SplitProjectManifest,
  ): Promise<ProjectWorkspaceItem[] | null> {
    const collections = await Promise.all(
      workspaceItemCollections.map((collection) =>
        this.readWorkspaceItemCollection(projectDir, collection, manifest),
      ),
    );
    const hasSplitItems = collections.some((items) => items !== null);

    if (!hasSplitItems) {
      return null;
    }

    return collections.flatMap((items) => items ?? []);
  }

  private async readWorkspaceItemCollection(
    projectDir: string,
    collection: WorkspaceItemCollectionKey,
    manifest: SplitProjectManifest,
  ): Promise<ProjectWorkspaceItem[] | null> {
    const collectionDir = this.getWorkspaceItemCollectionDir(
      projectDir,
      collection,
    );
    const fileNames = await listFiles(collectionDir);
    const items = await Promise.all(
      fileNames.map((fileName) =>
        readJsonFile(path.join(collectionDir, fileName)),
      ),
    );
    const itemById = new Map<string, ProjectWorkspaceItem>();

    for (const item of items) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as { id?: unknown }).id === "string"
      ) {
        itemById.set((item as { id: string }).id, item as ProjectWorkspaceItem);
      }
    }

    if (itemById.size === 0) {
      const inlineItems = Array.isArray(manifest.workspaceItems)
        ? manifest.workspaceItems.filter(
            (item): item is ProjectWorkspaceItem =>
              Boolean(item) &&
              typeof item === "object" &&
              this.getWorkspaceItemCollection(item as ProjectWorkspaceItem) ===
                collection,
          )
        : [];
      return inlineItems.length > 0 ? inlineItems : null;
    }

    const preferredIds =
      (await this.readCollectionIndex(projectDir, collection)) ??
      manifest.storageLayout?.collections?.[collection] ??
      [];
    const orderedIds = [
      ...preferredIds.filter((itemId) => itemById.has(itemId)),
      ...[...itemById.keys()]
        .filter((itemId) => !preferredIds.includes(itemId))
        .sort((left, right) => left.localeCompare(right)),
    ];
    return orderedIds
      .map((itemId) => itemById.get(itemId))
      .filter((item): item is ProjectWorkspaceItem => item !== undefined);
  }

  private createProjectManifest(project: ProjectData): SplitProjectManifest {
    const config: ProjectManifestConfig = {
      id: project.id,
      workspaceId: project.workspaceId,
      name: project.name,
      description: project.description,
      genre: project.genre,
      status: project.status,
      theme: project.theme,
      onboarding: project.onboarding,
      familyTree: project.familyTree,
      timelineDocument: project.timelineDocument,
      createdAt: project.createdAt,
      modifiedAt: project.modifiedAt,
      ...(project.activeWritingStyleId
        ? { activeWritingStyleId: project.activeWritingStyleId }
        : {}),
      ...(project.activeWritingStrategyId
        ? { activeWritingStrategyId: project.activeWritingStrategyId }
        : {}),
    };

    return {
      ...config,
      storageLayout: {
        version: 5,
      },
    };
  }

  private getProjectContentRelativePath(key: ProjectContentKey): string {
    const paths: Record<ProjectContentKey, string> = {
      canvasDocument: "canvas/document.json",
      worldbuilding: "worldbuilding/worldbuilding.json",
      snowflake: "snowflake/snowflake.json",
      plotTree: "plot-tree/index.json",
      writingStrategies: "writing-strategies/strategies.json",
      writingGuidance: "writing-guidance/guidance.json",
      narrative: "narrative/graph.json",
      chapterControlCards: "continuity/chapter-control-cards.json",
      narrativeThreads: "continuity/narrative-threads.json",
      currentStateEntries: "continuity/current-state.json",
      assistantSessions: "session/assistant-sessions.json",
      chapterGenerationRecords: "agent/chapter-generation-records.json",
      skillPreference: "skills/preference.json",
      skillExecutionHistory: "skills/execution-history.json",
      novelAgentSettings: "agent/settings.json",
      novelAgentTasks: "agent/tasks.json",
      novelAgentResults: "agent/results.json",
      artifactPatchHistory: "agent/artifact-patch-history.json",
    };

    return paths[key];
  }

  private getProjectContentFilePath(
    projectDir: string,
    key: ProjectContentKey,
  ): string {
    return path.join(
      projectDir,
      ...this.getProjectContentRelativePath(key).split("/"),
    );
  }

  private async writeProjectContent(
    projectDir: string,
    project: ProjectData,
  ): Promise<void> {
    await Promise.all([
      ...projectContentKeys
        .filter((key) => key !== "plotTree")
        .map(async (key) => {
          const targetPath = this.getProjectContentFilePath(projectDir, key);
          await ensureDirectory(path.dirname(targetPath));
          await writeJsonFileIfChanged(targetPath, project[key]);
        }),
      this.writePlotTree(projectDir, project.plotTree),
    ]);
  }

  private async readProjectContent(
    projectDir: string,
    manifest: SplitProjectManifest,
  ): Promise<Partial<Pick<ProjectData, ProjectContentKey>>> {
    const entries = await Promise.all(
      projectContentKeys.map(async (key) => {
        if (key === "plotTree") {
          return [key, await this.readPlotTree(projectDir)] as const;
        }
        const relativePath =
          manifest.storageLayout?.content?.[key] ??
          this.getProjectContentRelativePath(key);
        const value = await readJsonFile(
          path.join(projectDir, ...relativePath.split("/")),
        );
        return [key, value ?? manifest[key]] as const;
      }),
    );

    return entries.reduce<Partial<Pick<ProjectData, ProjectContentKey>>>(
      (content, [key, value]) => {
        if (value !== null && value !== undefined) {
          content[key] = value as never;
        }
        return content;
      },
      {},
    );
  }

  private getPlotTreeDirectory(projectDir: string): string {
    return path.join(projectDir, "plot-tree");
  }

  private getPlotTreeIndexFilePath(projectDir: string): string {
    return path.join(this.getPlotTreeDirectory(projectDir), "index.json");
  }

  private getPlotTreeActFilePath(
    projectDir: string,
    act: PlotTreeData["acts"][number],
    index: number,
  ): string {
    return path.join(
      this.getPlotTreeDirectory(projectDir),
      `${index + 1}_${this.sanitizeFileSegment(act.title, "untitled-act")}_${act.id}.json`,
    );
  }

  private async writePlotTree(
    projectDir: string,
    plotTree: PlotTreeData,
  ): Promise<void> {
    const plotTreeDirectory = this.getPlotTreeDirectory(projectDir);
    const index: PlotTreeIndex = {
      version: plotTree.version,
      volumes: plotTree.volumes,
      recommendationBatches: plotTree.recommendationBatches,
      storyContract: plotTree.storyContract,
      actIds: plotTree.acts.map((act) => act.id),
    };

    await ensureDirectory(plotTreeDirectory);
    const expectedFileNames = new Set([
      "index.json",
      ...plotTree.acts.map((act, actIndex) =>
        path.basename(this.getPlotTreeActFilePath(projectDir, act, actIndex)),
      ),
    ]);
    await Promise.all([
      writeJsonFileIfChanged(this.getPlotTreeIndexFilePath(projectDir), index),
      ...plotTree.acts.map((act, actIndex) =>
        writeJsonFileIfChanged(
          this.getPlotTreeActFilePath(projectDir, act, actIndex),
          act,
        ),
      ),
    ]);
    const staleFileNames = (await listFiles(plotTreeDirectory)).filter(
      (fileName) => !expectedFileNames.has(fileName),
    );
    await Promise.all(
      staleFileNames.map((fileName) =>
        removeFile(path.join(plotTreeDirectory, fileName)),
      ),
    );
  }

  private async readPlotTree(projectDir: string): Promise<PlotTreeData | null> {
    const index = await readJsonFile(this.getPlotTreeIndexFilePath(projectDir));
    if (
      !index ||
      typeof index !== "object" ||
      !Array.isArray((index as Partial<PlotTreeIndex>).actIds)
    ) {
      return null;
    }

    const actIds = (index as Partial<PlotTreeIndex>).actIds as string[];
    const acts = await Promise.all(
      (await listFiles(this.getPlotTreeDirectory(projectDir)))
        .filter((fileName) => fileName !== "index.json")
        .map((fileName) =>
          readJsonFile(
            path.join(this.getPlotTreeDirectory(projectDir), fileName),
          ),
        ),
    );
    const actsById = new Map(
      acts.flatMap((act) =>
        act &&
        typeof act === "object" &&
        typeof (act as { id?: unknown }).id === "string"
          ? [[(act as { id: string }).id, act] as const]
          : [],
      ),
    );
    const { actIds: _actIds, ...plotTree } = index as PlotTreeIndex;

    return {
      ...plotTree,
      acts: actIds
        .map((actId) => actsById.get(actId))
        .filter(
          (act): act is PlotTreeData["acts"][number] => act !== undefined,
        ),
    };
  }

  private materializeChapterContents(project: ProjectData): ProjectData {
    syncProjectChapterContentsFromScenes(project);
    return project;
  }

  private removeLegacyVirtualResearchItems(project: ProjectData): ProjectData {
    const workspaceItems = project.workspaceItems.filter(
      (item) => !LEGACY_VIRTUAL_RESEARCH_IDS.has(item.id),
    );

    return workspaceItems.length === project.workspaceItems.length
      ? project
      : { ...project, workspaceItems };
  }

  private getProjectsDir(): string {
    return path.join(this.options.baseDir, "projects");
  }

  private async getProjectsDirForWorkspace(
    workspaceId: string,
  ): Promise<string> {
    const registry = await this.loadWorkspaceRegistry();
    const workspace = registry?.workspaces.find(
      (item) => item.id === workspaceId,
    );

    if (!workspace) {
      throw new Error("项目所属工作区不存在。");
    }

    return path.join(
      workspace.directoryPath || this.options.baseDir,
      "projects",
    );
  }

  private async getAllProjectsDirs(): Promise<string[]> {
    const registry = await this.loadWorkspaceRegistry();

    if (!registry) {
      return [this.getProjectsDir()];
    }

    return [
      ...new Set(
        registry.workspaces.map((workspace) =>
          path.join(
            workspace.directoryPath || this.options.baseDir,
            "projects",
          ),
        ),
      ),
    ];
  }

  private async getWorkspaceIdForProjectDir(
    projectDir: string,
  ): Promise<string | undefined> {
    const registry = await this.loadWorkspaceRegistry();
    if (!registry) return DEFAULT_WORKSPACE_ID;

    const projectParentDir = path.resolve(path.dirname(projectDir));
    return registry.workspaces.find(
      (workspace) =>
        path.resolve(
          workspace.directoryPath || this.options.baseDir,
          "projects",
        ) === projectParentDir,
    )?.id;
  }

  private getProjectFilePath(projectDir: string): string {
    return path.join(projectDir, "project.json");
  }

  private getProjectCollectionDir(
    projectDir: string,
    collection: ProjectCollectionKey,
  ): string {
    return path.join(
      projectDir,
      collection === "writingStyles" ? "writing-styles" : collection,
    );
  }

  private getProjectCollectionFilePath(
    projectDir: string,
    collection: ProjectCollectionKey,
    item: ProjectCollectionMap[ProjectCollectionKey],
    index = 0,
  ): string {
    return path.join(
      this.getProjectCollectionDir(projectDir, collection),
      collection === "chapters"
        ? `${index + 1}_${this.sanitizeFileSegment((item as Chapter).title, "untitled-chapter")}_${item.id}.json`
        : this.getCollectionFileName(
            this.getProjectCollectionItemLabel(collection, item),
            item.id,
          ),
    );
  }

  private getProjectIndexDir(projectDir: string): string {
    return path.join(projectDir, "indexes");
  }

  private getProjectIndexFilePath(
    projectDir: string,
    collection: SplitCollectionKey,
  ): string {
    const fileName =
      collection === "writingStyles" ? "writing-styles" : collection;
    return path.join(this.getProjectIndexDir(projectDir), `${fileName}.json`);
  }

  private getCollectionFileName(label: string, itemId: string): string {
    return `${this.sanitizeFileSegment(label, "untitled")}__${itemId}.json`;
  }

  private getProjectCollectionItemLabel(
    collection: ProjectCollectionKey,
    item: ProjectCollectionMap[ProjectCollectionKey],
  ): string {
    if (collection === "chapters" || collection === "scenes") {
      return (item as Chapter | Scene).title;
    }

    return (item as Character | Location | WritingStyleProfile).name;
  }

  private getProjectDirectoryName(project: ProjectData): string {
    return `${this.sanitizeFileSegment(project.name, "untitled-project")}__${project.id}`;
  }

  private sanitizeFileSegment(value: string, fallback: string): string {
    const sanitized = value
      .normalize("NFKC")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/g, "")
      .trim();

    return (
      sanitized && sanitized !== "." && sanitized !== ".."
        ? sanitized
        : fallback
    ).slice(0, 72);
  }

  private async loadProjectFromDirectory(
    projectDir: string,
    owningWorkspaceId?: string,
  ): Promise<ProjectData | null> {
    const raw = await readJsonFile(this.getProjectFilePath(projectDir));

    if (
      !raw ||
      typeof raw !== "object" ||
      typeof (raw as { id?: unknown }).id !== "string"
    ) {
      return null;
    }

    const manifest = raw as SplitProjectManifest;
    const splitCollections = await this.readProjectCollections(
      projectDir,
      manifest,
    );
    const splitWorkspaceItems = await this.readWorkspaceItemCollections(
      projectDir,
      manifest,
    );
    const splitContent = await this.readProjectContent(projectDir, manifest);
    const manifestWorkspaceId =
      typeof manifest.workspaceId === "string"
        ? manifest.workspaceId.trim()
        : "";
    const loadedProject = normalizeProjectStructure(
      projectDataSchema.parse({
        ...manifest,
        ...splitContent,
        ...splitCollections,
        workspaceItems: splitWorkspaceItems ?? [],
      }),
    );
    const projectWithWorkspace =
      owningWorkspaceId && loadedProject.workspaceId !== owningWorkspaceId
        ? { ...loadedProject, workspaceId: owningWorkspaceId }
        : loadedProject;
    const project = this.removeLegacyVirtualResearchItems(projectWithWorkspace);

    if (
      project !== loadedProject ||
      !manifestWorkspaceId ||
      (owningWorkspaceId !== undefined &&
        loadedProject.workspaceId !== owningWorkspaceId) ||
      (await this.needsReadableLayout(project, projectDir, manifest))
    ) {
      await this.saveProject(project);
    }

    return project;
  }

  private async resolveProjectDir(projectId: string): Promise<string> {
    const cacheKey = this.projectDirectoryCacheKey(projectId);
    const cachedProjectDir = projectDirectoryCache.get(cacheKey);
    if (cachedProjectDir) {
      if (await pathExists(this.getProjectFilePath(cachedProjectDir))) {
        return cachedProjectDir;
      }
      projectDirectoryCache.delete(cacheKey);
    }

    const projectsDirs = await this.getAllProjectsDirs();

    const legacyProjectDirs = projectsDirs.map((projectsDir) =>
      path.join(projectsDir, projectId),
    );
    const legacyMatchIndex = (
      await Promise.all(
        legacyProjectDirs.map((projectDir) =>
          pathExists(this.getProjectFilePath(projectDir)),
        ),
      )
    ).findIndex(Boolean);
    if (legacyMatchIndex >= 0) {
      const projectDir = legacyProjectDirs[legacyMatchIndex]!;
      this.cacheProjectDirectory(projectId, projectDir);
      return projectDir;
    }

    const discoveredDirectories = await Promise.all(
      projectsDirs.map(async (projectsDir) => {
        const directoryNames = await listDirectories(projectsDir);
        const manifests = await Promise.all(
          directoryNames.map(async (directoryName) => {
            const projectDir = path.join(projectsDir, directoryName);
            return {
              manifest: await readJsonFile(this.getProjectFilePath(projectDir)),
              projectDir,
            };
          }),
        );
        return manifests.find(({ manifest }) =>
          Boolean(
            manifest &&
            typeof manifest === "object" &&
            (manifest as { id?: unknown }).id === projectId,
          ),
        )?.projectDir;
      }),
    );
    const resolvedProjectDir = discoveredDirectories.find(
      (projectDir): projectDir is string => Boolean(projectDir),
    );
    if (resolvedProjectDir) {
      this.cacheProjectDirectory(projectId, resolvedProjectDir);
      return resolvedProjectDir;
    }

    return path.join(this.getProjectsDir(), projectId);
  }

  private projectDirectoryCacheKey(projectId: string) {
    return `${path.resolve(this.options.baseDir)}\u0000${projectId}`;
  }

  private cacheProjectDirectory(projectId: string, projectDir: string) {
    projectDirectoryCache.set(
      this.projectDirectoryCacheKey(projectId),
      projectDir,
    );
  }

  private cacheReadableLayout(projectDir: string, modifiedAt: string) {
    readableLayoutCache.set(path.resolve(projectDir), modifiedAt);
  }

  private async needsReadableLayout(
    project: ProjectData,
    projectDir: string,
    manifest?: SplitProjectManifest,
  ): Promise<boolean> {
    const layoutCacheKey = path.resolve(projectDir);
    if (
      manifest?.storageLayout?.version === 5 &&
      readableLayoutCache.get(layoutCacheKey) === project.modifiedAt
    ) {
      return false;
    }

    if (path.basename(projectDir) !== this.getProjectDirectoryName(project)) {
      return true;
    }

    const projectCollectionsMatch = await Promise.all(
      splitProjectCollections.map(async (collection) => {
        const actualFiles = new Set(
          await listFiles(this.getProjectCollectionDir(projectDir, collection)),
        );
        const expectedFiles = project[collection].map((item, index) =>
          path.basename(
            this.getProjectCollectionFilePath(
              projectDir,
              collection,
              item,
              index,
            ),
          ),
        );

        return expectedFiles.every((fileName) => actualFiles.has(fileName));
      }),
    );
    const workspaceCollectionsMatch = await Promise.all(
      workspaceItemCollections.map(async (collection) => {
        const items = project.workspaceItems.filter(
          (item) => this.getWorkspaceItemCollection(item) === collection,
        );
        const actualFiles = new Set(
          await listFiles(
            this.getWorkspaceItemCollectionDir(projectDir, collection),
          ),
        );
        const expectedFiles = items.map((item) =>
          path.basename(
            this.getWorkspaceItemFilePath(projectDir, collection, item),
          ),
        );

        return expectedFiles.every((fileName) => actualFiles.has(fileName));
      }),
    );

    const contentFilesMatch = await Promise.all(
      projectContentKeys.map((key) =>
        pathExists(this.getProjectContentFilePath(projectDir, key)),
      ),
    );
    const requiresManifestMigration = manifest?.storageLayout?.version !== 5;

    const needsLayoutMigration =
      requiresManifestMigration ||
      ![
        ...projectCollectionsMatch,
        ...workspaceCollectionsMatch,
        ...contentFilesMatch,
      ].every(Boolean);
    if (!needsLayoutMigration)
      this.cacheReadableLayout(projectDir, project.modifiedAt);
    return needsLayoutMigration;
  }

  private getWorkspaceDir(): string {
    return path.join(this.options.baseDir, "workspace");
  }

  private getWorkspaceFilePath(): string {
    return path.join(this.getWorkspaceDir(), "workspace.json");
  }
}
