/**
 * Project-scoped tldraw document. The snapshot deliberately stays opaque to
 * the domain package so tldraw schema migrations remain owned by tldraw.
 */
export interface ProjectCanvasMediaAsset {
  createdAt: string;
  fileSize?: number;
  id: string;
  mimeType: string;
  name: string;
  publicPath: string;
  source: "local" | "remote";
}

export interface ProjectCanvasDocument {
  id: string;
  media: ProjectCanvasMediaAsset[];
  snapshot: Record<string, unknown> | null;
  modifiedAt: string;
}
