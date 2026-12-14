import type { WritingStyleFingerprint } from "./writing-style-fingerprint";

export interface WritingStyleProfile {
  id: string;
  name: string;
  summary: string;
  tags: string[];
  pointOfView: string;
  tense: string;
  narrativeDistance: string;
  sentenceRhythm: string;
  diction: string;
  languageDensity: string;
  imageryStyle: string;
  dialogueStyle: string;
  pacing: string;
  emotionalTemperature: string;
  preferredPatterns: string[];
  avoidances: string[];
  sampleExcerpt: string;
  sampleExcerpts: string[];
  promptDirectives: string;
  /** Optional source-derived statistical baseline used as soft writing constraints. */
  fingerprint?: WritingStyleFingerprint;
  createdAt: string;
  modifiedAt: string;
}

export type WritingStyleDraft = Partial<
  Omit<WritingStyleProfile, "createdAt" | "id" | "modifiedAt">
>;
