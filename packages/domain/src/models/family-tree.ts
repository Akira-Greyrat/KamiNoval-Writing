export interface FamilyTreeNode {
  id: string;
  characterId?: string;
  entityId?: string;
  entityType?: FamilyTreeEntityType;
  name: string;
  portrait?: string;
  x: number;
  y: number;
}

export type FamilyTreeEntityType =
  "character" | "location" | "scene" | "chapter" | "document";

export type FamilyRelationKind =
  | "parent"
  | "child"
  | "spouse"
  | "former_spouse"
  | "sibling"
  | "half_sibling"
  | "adopted"
  | "guardian"
  | "step_parent"
  | "step_child"
  | "custom"
  | "variant";

export interface FamilyRelation {
  id: string;
  sourceId: string;
  targetId: string;
  kind: FamilyRelationKind;
  customLabel?: string;
}

export interface FamilyTreeStroke {
  color: string;
  id: string;
  points: Array<{ x: number; y: number }>;
  width: number;
}

export interface FamilyTreeText {
  color: string;
  fontSize: number;
  id: string;
  text: string;
  x: number;
  y: number;
}

export interface FamilyTreeCamera {
  panX: number;
  panY: number;
  scale: number;
}

export interface FamilyTreeDocument {
  id: string;
  nodes: FamilyTreeNode[];
  relations: FamilyRelation[];
  strokes?: FamilyTreeStroke[];
  texts?: FamilyTreeText[];
  camera: FamilyTreeCamera;
  modifiedAt: string;
}
