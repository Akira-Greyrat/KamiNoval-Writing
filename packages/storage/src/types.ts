import type {
  ProjectData,
  ProjectWorkspaceItem,
  WorkspaceConfig,
  WorkspaceRegistry,
} from "@kaminoval/domain";

export type StorageKind = "json" | "sqlite" | "memory";

export interface StorageAdapter {
  kind: StorageKind;
}

export interface ProjectListItem {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  genre: string;
  status: ProjectData["status"];
  createdAt: string;
  modifiedAt: string;
}

export interface ProjectStorage {
  saveProject(project: ProjectData): Promise<void>;
  loadProject(projectId: string): Promise<ProjectData | null>;
  listProjects(): Promise<ProjectListItem[]>;
  deleteProject(projectId: string): Promise<void>;
}

export interface WorkspaceStorage {
  saveWorkspaceConfig(config: WorkspaceConfig): Promise<void>;
  loadWorkspaceConfig(): Promise<WorkspaceConfig | null>;
}

export interface WorkspaceRegistryStorage {
  loadWorkspaceRegistry(): Promise<WorkspaceRegistry | null>;
  listWorkspaceConfigs(): Promise<WorkspaceConfig[]>;
  setActiveWorkspaceId(workspaceId: string): Promise<void>;
  deleteWorkspaceConfig(workspaceId: string): Promise<void>;
}

/**
 * Local-only paths exposed to desktop integrations. They are intentionally
 * separate from the persistence interfaces: a storage backend may materialize
 * an export on demand instead of treating individual JSON files as canonical.
 */
export interface LocalProjectFileStorage {
  getProjectDataDirectoryPath(projectId: string): Promise<string>;
  getProjectCollectionItemFilePath(
    projectId: string,
    collection: "chapters" | "characters" | "locations" | "scenes" | "writingStyles",
    itemId: string,
  ): Promise<string>;
  getWorkspaceItemFilePathForProject(
    projectId: string,
    item: ProjectWorkspaceItem,
  ): Promise<string>;
  getWorkspaceItemCollectionDirectoryPath(
    projectId: string,
    collection: "notes" | "research" | "trash",
  ): Promise<string>;
}

export function isLocalProjectFileStorage(
  storage: unknown,
): storage is LocalProjectFileStorage {
  if (!storage || typeof storage !== "object") return false;

  const candidate = storage as Partial<LocalProjectFileStorage>;
  return (
    typeof candidate.getProjectDataDirectoryPath === "function" &&
    typeof candidate.getProjectCollectionItemFilePath === "function" &&
    typeof candidate.getWorkspaceItemFilePathForProject === "function" &&
    typeof candidate.getWorkspaceItemCollectionDirectoryPath === "function"
  );
}
