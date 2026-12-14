import { createId } from "@kaminoval/common";

import type {
  WritingStyleDraft,
  WritingStyleProfile,
} from "../models/writing-style";

export function createEmptyWritingStyle(
  input: WritingStyleDraft = {},
): WritingStyleProfile {
  const now = new Date().toISOString();
  const sampleExcerpts =
    input.sampleExcerpts?.filter((excerpt) => excerpt.trim()).slice(0, 3) ??
    (input.sampleExcerpt?.trim() ? [input.sampleExcerpt.trim()] : []);

  return {
    id: createId("style"),
    name: input.name ?? "未命名文风",
    summary: input.summary ?? "",
    tags: input.tags ?? [],
    pointOfView: input.pointOfView ?? "",
    tense: input.tense ?? "",
    narrativeDistance: input.narrativeDistance ?? "",
    sentenceRhythm: input.sentenceRhythm ?? "",
    diction: input.diction ?? "",
    languageDensity: input.languageDensity ?? "",
    imageryStyle: input.imageryStyle ?? "",
    dialogueStyle: input.dialogueStyle ?? "",
    pacing: input.pacing ?? "",
    emotionalTemperature: input.emotionalTemperature ?? "",
    preferredPatterns: input.preferredPatterns ?? [],
    avoidances: input.avoidances ?? [],
    sampleExcerpt: sampleExcerpts[0] ?? input.sampleExcerpt ?? "",
    sampleExcerpts,
    promptDirectives: input.promptDirectives ?? "",
    fingerprint: input.fingerprint,
    createdAt: now,
    modifiedAt: now,
  };
}
