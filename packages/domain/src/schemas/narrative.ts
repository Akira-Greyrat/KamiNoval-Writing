import { z } from "zod";

import { sceneConnectionSchema } from "./scene";

export const narrativeModeSchema = z.enum(["linear", "network"]);

export const point2DSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const narrativeOutlineParagraphSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  coreConflict: z.string(),
  outcome: z.string(),
});

export const narrativeSynopsisSectionSchema = z.object({
  id: z.string().min(1),
  sourceStage4ParagraphId: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  beats: z.array(z.string()),
  characterIds: z.array(z.string()),
  outcome: z.string(),
});

export const narrativeGraphSchema = z.object({
  mode: narrativeModeSchema,
  sceneOrder: z.array(z.string()),
  connections: z.array(sceneConnectionSchema),
  layoutPositions: z.record(point2DSchema),
  outlineParagraphs: z.array(narrativeOutlineParagraphSchema),
  synopsisSections: z.array(narrativeSynopsisSectionSchema),
});
