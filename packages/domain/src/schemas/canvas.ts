import { z } from "zod";

import type { ProjectCanvasDocument } from "../models/canvas";

export function createDefaultProjectCanvasDocument(
  modifiedAt = new Date().toISOString(),
): ProjectCanvasDocument {
  return {
    id: "project-canvas",
    media: [],
    snapshot: null,
    modifiedAt,
  };
}

export const projectCanvasMediaAssetSchema = z.object({
  createdAt: z.string().datetime(),
  fileSize: z.number().int().nonnegative().optional(),
  id: z.string().min(1),
  mimeType: z.string().min(1),
  name: z.string().trim().min(1).max(180),
  publicPath: z.string().min(1),
  source: z.enum(["local", "remote"]),
});

export const projectCanvasDocumentSchema = z.object({
  id: z.string().min(1).default("project-canvas"),
  media: z.array(projectCanvasMediaAssetSchema).default([]),
  snapshot: z.record(z.string(), z.unknown()).nullable().default(null),
  modifiedAt: z.string().datetime().default(() => new Date().toISOString()),
});
