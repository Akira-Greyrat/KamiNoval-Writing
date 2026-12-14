import type { Character } from "./character";
import type { Location } from "./location";
import type { SceneCharacter } from "./scene";

export type ProjectWorkspaceItemKind = "note" | "research" | "trash";
export type RestorableWorkspaceItemKind = Exclude<ProjectWorkspaceItemKind, "trash">;

export interface CharacterTrashRestoreData {
  type: "character";
  character: Character;
  sceneCharacters: Array<{
    sceneId: string;
    character: SceneCharacter;
  }>;
}

export interface LocationTrashRestoreData {
  type: "location";
  location: Location;
  sceneIds: string[];
}

export type ProjectWorkspaceRestoreData = CharacterTrashRestoreData | LocationTrashRestoreData;

export interface ProjectWorkspaceItem {
  id: string;
  kind: ProjectWorkspaceItemKind;
  archivedFromKind?: RestorableWorkspaceItemKind;
  title: string;
  body: string;
  sourceType?: "character" | "location" | "scene" | "project";
  sourceId?: string;
  /** User-authored labels for notes and research entries. */
  tags?: string[];
  restoreData?: ProjectWorkspaceRestoreData;
  createdAt: string;
  modifiedAt: string;
}
