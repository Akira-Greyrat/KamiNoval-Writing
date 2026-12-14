import { z } from "zod";

const writingStyleSignalSchema = z.object({
  kind: z.enum(["metaphor", "contrastReveal", "rhetoricalQuestion"]),
  count: z.number().int().nonnegative(),
  perThousand: z.number().nonnegative(),
});

const writingStyleFingerprintSchema = z.object({
  sourceCharacterCount: z.number().int().nonnegative(),
  sampledCharacterCount: z.number().int().nonnegative(),
  sampleRegions: z.array(z.string()).max(8),
  sentenceCount: z.number().int().nonnegative(),
  averageSentenceLength: z.number().nonnegative(),
  sentenceLengthStdDev: z.number().nonnegative(),
  sentenceLengthP25: z.number().nonnegative(),
  sentenceLengthP75: z.number().nonnegative(),
  shortSentenceRatio: z.number().min(0).max(1),
  paragraphCount: z.number().int().nonnegative(),
  averageParagraphLength: z.number().nonnegative(),
  paragraphLengthMinimum: z.number().int().nonnegative(),
  paragraphLengthMaximum: z.number().int().nonnegative(),
  characterDiversity: z.number().min(0).max(1),
  dialogueRatio: z.number().min(0).max(1),
  repeatedOpenings: z
    .array(
      z.object({
        text: z.string().min(1).max(24),
        count: z.number().int().positive(),
      }),
    )
    .max(5),
  signals: z.array(writingStyleSignalSchema).max(8),
});

const writingStyleProfileBaseSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  summary: z.string().default(""),
  tags: z.array(z.string()).default([]),
  pointOfView: z.string().default(""),
  tense: z.string().default(""),
  narrativeDistance: z.string().default(""),
  sentenceRhythm: z.string().default(""),
  diction: z.string().default(""),
  languageDensity: z.string().default(""),
  imageryStyle: z.string().default(""),
  dialogueStyle: z.string().default(""),
  pacing: z.string().default(""),
  emotionalTemperature: z.string().default(""),
  preferredPatterns: z.array(z.string()).default([]),
  avoidances: z.array(z.string()).default([]),
  sampleExcerpt: z.string().default(""),
  sampleExcerpts: z.array(z.string()).default([]),
  promptDirectives: z.string().default(""),
  fingerprint: writingStyleFingerprintSchema.optional(),
  createdAt: z.string().datetime(),
  modifiedAt: z.string().datetime(),
});

export const writingStyleProfileSchema =
  writingStyleProfileBaseSchema.transform((style) => {
    const sampleExcerpts = style.sampleExcerpts
      .map((excerpt) => excerpt.trim())
      .filter(Boolean)
      .slice(0, 3);
    const legacyExcerpt = style.sampleExcerpt.trim();
    const normalizedExcerpts =
      sampleExcerpts.length > 0
        ? sampleExcerpts
        : legacyExcerpt
          ? [legacyExcerpt]
          : [];

    return {
      ...style,
      sampleExcerpt: normalizedExcerpts[0] ?? legacyExcerpt,
      sampleExcerpts: normalizedExcerpts,
    };
  });
