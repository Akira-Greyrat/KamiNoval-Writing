import { z } from "zod";

import type { NarrativeMapDocument } from "../models/map";

export const narrativeMapPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export const narrativeMapMarkerSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(120),
  position: narrativeMapPointSchema,
  linkedLocationId: z.string().min(1).optional(),
});

export const narrativeMapRegionSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().max(120).default(""),
  points: z.array(narrativeMapPointSchema).min(3),
  fill: z.string().trim().default("rgba(56, 189, 248, 0.22)"),
  opacity: z.number().min(0.05).max(1).default(0.28),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  labelPosition: narrativeMapPointSchema.optional(),
});

export const narrativeMapRouteSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().max(120).default(""),
  points: z.array(narrativeMapPointSchema).min(2),
  stroke: z.string().trim().default("#38bdf8"),
});

export const narrativeMapLabelSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(120),
  position: narrativeMapPointSchema,
  color: z.string().trim().default("#ffffff"),
  fontSize: z.number().min(12).max(96).default(28),
  fontWeight: z.enum(["normal", "bold"]).default("normal"),
  fontStyle: z.enum(["normal", "italic"]).default("normal"),
  fontFamily: z.enum(["Inter", "Serif", "Mono"]).default("Inter"),
  textAlign: z.enum(["left", "center", "right"]).default("center"),
});

export const narrativeMapLayerKindSchema = z.enum([
  "markers",
  "regions",
  "routes",
  "labels",
]);

export const narrativeMapLayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  kind: narrativeMapLayerKindSchema,
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
});

export function createDefaultNarrativeMapDocument(
  modifiedAt = new Date().toISOString(),
): NarrativeMapDocument {
  return {
    id: "world-map",
    imagePath: "",
    markers: [],
    regions: [],
    routes: [],
    labels: [],
    layers: [
      {
        id: "map-markers",
        name: "地点标记",
        kind: "markers",
        visible: true,
        locked: false,
      },
    ],
    modifiedAt,
  };
}

export const narrativeMapDocumentSchema = z.object({
  id: z.string().min(1).default("world-map"),
  imagePath: z.string().default(""),
  markers: z.array(narrativeMapMarkerSchema).default([]),
  regions: z.array(narrativeMapRegionSchema).default([]),
  routes: z.array(narrativeMapRouteSchema).default([]),
  labels: z.array(narrativeMapLabelSchema).default([]),
  layers: z.array(narrativeMapLayerSchema).default(() => [
    {
      id: "map-markers",
      name: "地点标记",
      kind: "markers" as const,
      visible: true,
      locked: false,
    },
  ]),
  modifiedAt: z.string().datetime().default(() => new Date().toISOString()),
});
