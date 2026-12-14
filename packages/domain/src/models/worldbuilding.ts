import type { NarrativeMapDocument } from "./map";

export interface WorldbuildingProfile {
  /** Legacy mirror retained for compatibility with older project exports. */
  mapImagePath: string;
  mapDocument: NarrativeMapDocument;
  overview: string;
  rules: string;
  history: string;
  factions: string[];
  conflicts: string;
  timeline: string[];
  glossary: string[];
  openQuestions: string[];
  modifiedAt: string;
}

