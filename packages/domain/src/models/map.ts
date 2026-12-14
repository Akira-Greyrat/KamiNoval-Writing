export interface NarrativeMapPoint {
  /** Horizontal position relative to the map image, from 0 to 1. */
  x: number;
  /** Vertical position relative to the map image, from 0 to 1. */
  y: number;
}

export interface NarrativeMapMarker {
  id: string;
  label: string;
  position: NarrativeMapPoint;
  linkedLocationId?: string;
}

export interface NarrativeMapRegion {
  id: string;
  label: string;
  points: NarrativeMapPoint[];
  fill: string;
  /** Region fill opacity, independent from the selected color. */
  opacity?: number;
  /** Free-form keywords shown in the contextual region editor. */
  tags?: string[];
  /** Draggable label position; defaults to the polygon centroid. */
  labelPosition?: NarrativeMapPoint;
}

export interface NarrativeMapRoute {
  id: string;
  label: string;
  points: NarrativeMapPoint[];
  stroke: string;
}

export interface NarrativeMapLabel {
  id: string;
  label: string;
  position: NarrativeMapPoint;
  color?: string;
  fontSize?: number;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  fontFamily?: "Inter" | "Serif" | "Mono";
  textAlign?: "left" | "center" | "right";
}

export type NarrativeMapLayerKind =
  | "markers"
  | "regions"
  | "routes"
  | "labels";

export interface NarrativeMapLayer {
  id: string;
  name: string;
  kind: NarrativeMapLayerKind;
  visible: boolean;
  locked: boolean;
}

/**
 * Image-independent map annotations. Coordinates are stored relative to the
 * source image so they remain stable across viewport sizes and zoom levels.
 */
export interface NarrativeMapDocument {
  id: string;
  imagePath: string;
  markers: NarrativeMapMarker[];
  regions: NarrativeMapRegion[];
  routes: NarrativeMapRoute[];
  labels: NarrativeMapLabel[];
  layers: NarrativeMapLayer[];
  modifiedAt: string;
}
