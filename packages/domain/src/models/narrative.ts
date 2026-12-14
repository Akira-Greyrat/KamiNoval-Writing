import type { SceneConnection } from "./scene";

export type NarrativeMode = "linear" | "network";

export interface Point2D {
  x: number;
  y: number;
}

export type NarrativeLayoutPositions = Record<string, Point2D>;

export interface NarrativeOutlineParagraph {
  id: string;
  title: string;
  content: string;
  coreConflict: string;
  outcome: string;
}

export interface NarrativeSynopsisSection {
  id: string;
  sourceStage4ParagraphId: string;
  title: string;
  summary: string;
  beats: string[];
  characterIds: string[];
  outcome: string;
}

export interface NarrativeGraph {
  mode: NarrativeMode;
  sceneOrder: string[];
  connections: SceneConnection[];
  layoutPositions: NarrativeLayoutPositions;
  outlineParagraphs: NarrativeOutlineParagraph[];
  synopsisSections: NarrativeSynopsisSection[];
}
