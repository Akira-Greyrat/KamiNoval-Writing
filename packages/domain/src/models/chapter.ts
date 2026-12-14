import type { WritingGuidanceOverride } from "./writing-guidance";

export interface Chapter {
  id: string;
  title: string;
  summary: string;
  /** The confirmed outline act that created this prose chapter. */
  plotTreeActId?: string;
  /** Complete chapter body, persisted alongside the chapter metadata. */
  content?: string;
  sourceStage6SectionId?: string;
  sceneIds: string[];
  writingGuidance?: WritingGuidanceOverride;
}
