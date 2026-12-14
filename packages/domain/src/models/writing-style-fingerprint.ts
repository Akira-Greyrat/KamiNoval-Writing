export type WritingStyleSignalKind =
  "metaphor" | "contrastReveal" | "rhetoricalQuestion";

export interface WritingStyleSignal {
  kind: WritingStyleSignalKind;
  count: number;
  /** Occurrences per one thousand sampled Chinese characters. */
  perThousand: number;
}

export interface WritingStyleOpeningPattern {
  text: string;
  count: number;
}

/**
 * A source-derived style baseline. It contains measurements rather than the
 * source wording, so it can guide new prose without asking the model to copy
 * a reference work.
 */
export interface WritingStyleFingerprint {
  sourceCharacterCount: number;
  sampledCharacterCount: number;
  sampleRegions: string[];
  sentenceCount: number;
  averageSentenceLength: number;
  sentenceLengthStdDev: number;
  sentenceLengthP25: number;
  sentenceLengthP75: number;
  shortSentenceRatio: number;
  paragraphCount: number;
  averageParagraphLength: number;
  paragraphLengthMinimum: number;
  paragraphLengthMaximum: number;
  characterDiversity: number;
  dialogueRatio: number;
  repeatedOpenings: WritingStyleOpeningPattern[];
  signals: WritingStyleSignal[];
}

const SIGNAL_PATTERNS: Array<{
  kind: WritingStyleSignalKind;
  pattern: RegExp;
}> = [
  {
    kind: "metaphor",
    pattern:
      /(?:像|仿佛|好似|如同|宛如|犹如).{1,10}?(?:一样|一般|似的|般|似)|像(?:一|个|只|条|座|片|团|把|张|头|根|道|颗)/gu,
  },
  {
    kind: "contrastReveal",
    pattern: /(?:不是|并非).{0,18}(?:而是|却是|乃是)/gu,
  },
  {
    kind: "rhetoricalQuestion",
    pattern: /难道|怎(?:么|能)|何尝|岂(?:不是|能|会)/gu,
  },
];

function round(value: number, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function contentCharacters(value: string) {
  return value.replace(
    /[\s\d，。！？!?、：；“”‘’"'（）()【】\[\]《》…—\-]/gu,
    "",
  );
}

function quantile(sorted: number[], percentile: number) {
  if (sorted.length === 0) return 0;
  const position = (sorted.length - 1) * percentile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower] ?? 0;
  const ratio = position - lower;
  return (sorted[lower] ?? 0) * (1 - ratio) + (sorted[upper] ?? 0) * ratio;
}

function collectSentenceOpenings(sentences: string[]) {
  const counts = new Map<string, number>();

  for (const sentence of sentences) {
    const opening = sentence
      .replace(/^[“”‘’"'「」『』\s]+/u, "")
      .replace(/^[0-9一二三四五六七八九十]+[、.．]/u, "")
      .slice(0, 3)
      .trim();
    if (opening.length < 2) continue;
    counts.set(opening, (counts.get(opening) ?? 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count >= 3)
    .sort(
      (left, right) =>
        right[1] - left[1] || left[0].localeCompare(right[0], "zh-CN"),
    )
    .slice(0, 5)
    .map(([text, count]) => ({ text, count }));
}

/**
 * Preserve several evenly distributed source slices instead of allowing the
 * opening chapter alone to define the whole profile.
 */
export function sampleWritingStyleText(
  input: string,
  maxCharacters = 32_000,
  regionCount = 5,
) {
  const source = input.trim();
  if (source.length <= maxCharacters) {
    return {
      text: source,
      regions: source ? ["全文"] : [],
    };
  }

  const safeRegionCount = Math.max(2, Math.min(regionCount, maxCharacters));
  const chunkLength = Math.max(1, Math.floor(maxCharacters / safeRegionCount));
  const lastStart = Math.max(0, source.length - chunkLength);
  const chunks: string[] = [];
  const regions: string[] = [];

  for (let index = 0; index < safeRegionCount; index += 1) {
    const ratio = index / (safeRegionCount - 1);
    const start = Math.round(lastStart * ratio);
    const end = Math.min(source.length, start + chunkLength);
    chunks.push(source.slice(start, end));
    regions.push(
      index === 0
        ? "开篇"
        : index === safeRegionCount - 1
          ? "结尾"
          : `中段 ${index}`,
    );
  }

  return { text: chunks.join("\n\n"), regions };
}

export function analyzeWritingStyleFingerprint(
  input: string,
): WritingStyleFingerprint {
  const source = input.trim();
  const sampled = sampleWritingStyleText(source);
  const text = sampled.text;
  const characters = contentCharacters(text);
  const sentences = text
    .split(/[。！？!?\n]+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const paragraphs = text
    .split(/\n\s*\n+/u)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const sentenceLengths = sentences.map(
    (sentence) => contentCharacters(sentence).length,
  );
  const paragraphLengths = paragraphs.map(
    (paragraph) => contentCharacters(paragraph).length,
  );
  const averageSentenceLength =
    sentenceLengths.length > 0
      ? sentenceLengths.reduce((sum, length) => sum + length, 0) /
        sentenceLengths.length
      : 0;
  const sentenceLengthStdDev =
    sentenceLengths.length > 1
      ? Math.sqrt(
          sentenceLengths.reduce(
            (sum, length) => sum + (length - averageSentenceLength) ** 2,
            0,
          ) / sentenceLengths.length,
        )
      : 0;
  const sortedSentenceLengths = [...sentenceLengths].sort(
    (left, right) => left - right,
  );
  const dialogueCharacters = [
    ...text.matchAll(/[“"][^”"]{1,400}[”"]/gu),
  ].reduce((sum, match) => sum + contentCharacters(match[0] ?? "").length, 0);
  const denominator = Math.max(characters.length, 1);

  return {
    sourceCharacterCount: contentCharacters(source).length,
    sampledCharacterCount: characters.length,
    sampleRegions: sampled.regions,
    sentenceCount: sentences.length,
    averageSentenceLength: round(averageSentenceLength),
    sentenceLengthStdDev: round(sentenceLengthStdDev),
    sentenceLengthP25: round(quantile(sortedSentenceLengths, 0.25)),
    sentenceLengthP75: round(quantile(sortedSentenceLengths, 0.75)),
    shortSentenceRatio: round(
      sentenceLengths.filter((length) => length <= 12).length /
        Math.max(sentenceLengths.length, 1),
      3,
    ),
    paragraphCount: paragraphs.length,
    averageParagraphLength: round(
      paragraphLengths.reduce((sum, length) => sum + length, 0) /
        Math.max(paragraphLengths.length, 1),
    ),
    paragraphLengthMinimum:
      paragraphLengths.length > 0 ? Math.min(...paragraphLengths) : 0,
    paragraphLengthMaximum:
      paragraphLengths.length > 0 ? Math.max(...paragraphLengths) : 0,
    characterDiversity: round(new Set(characters).size / denominator, 3),
    dialogueRatio: round(dialogueCharacters / denominator, 3),
    repeatedOpenings: collectSentenceOpenings(sentences),
    signals: SIGNAL_PATTERNS.map(({ kind, pattern }) => {
      const count = [...text.matchAll(pattern)].length;
      return {
        kind,
        count,
        perThousand: round((count * 1000) / denominator, 2),
      };
    }),
  };
}
