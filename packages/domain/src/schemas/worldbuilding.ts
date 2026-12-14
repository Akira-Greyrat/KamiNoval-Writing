import { z } from "zod";

import {
  createDefaultNarrativeMapDocument,
  narrativeMapDocumentSchema,
} from "./map";

export function createDefaultWorldbuildingProfile() {
  const modifiedAt = new Date().toISOString();

  return {
    mapImagePath: "",
    mapDocument: createDefaultNarrativeMapDocument(modifiedAt),
    overview: "",
    rules: "",
    history: "",
    factions: [],
    conflicts: "",
    timeline: [],
    glossary: [],
    openQuestions: [],
    modifiedAt,
  };
}

export const worldbuildingProfileSchema = z.object({
  mapImagePath: z.string().default(""),
  mapDocument: narrativeMapDocumentSchema.default(
    createDefaultNarrativeMapDocument,
  ),
  overview: z.string().default(""),
  rules: z.string().default(""),
  history: z.string().default(""),
  factions: z.array(z.string()).default([]),
  conflicts: z.string().default(""),
  timeline: z.array(z.string()).default([]),
  glossary: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  modifiedAt: z.string().datetime().default(() => new Date().toISOString()),
});

