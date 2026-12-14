import {
  createDefaultWritingGuidance,
  normalizeWritingGuidance,
  type ProjectData,
  type WritingGuidance,
  type WritingStyleFingerprint,
  type WritingStyleProfile,
} from "@kaminoval/domain";

export interface WritingStyleSkillDocument {
  description: string;
  id: string;
  instructions: string;
  name: string;
  version: 1;
}

function escapePromptText(value: string, maxLength = 2_400) {
  return value
    .trim()
    .slice(0, maxLength)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function textLine(label: string, value: string) {
  const normalized = escapePromptText(value);
  return normalized ? `${label}: ${normalized}` : "";
}

function listBlock(label: string, values: string[]) {
  const normalized = values
    .map((value) => escapePromptText(value, 600))
    .filter(Boolean);
  return normalized.length > 0
    ? [
        `<${label}>`,
        ...normalized.map((value) => `- ${value}`),
        `</${label}>`,
      ].join("\n")
    : "";
}

function sampleExcerpts(style: WritingStyleProfile) {
  const excerpts =
    style.sampleExcerpts?.filter((excerpt) => excerpt.trim()).slice(0, 3) ?? [];
  return excerpts.length > 0
    ? excerpts
    : style.sampleExcerpt.trim()
      ? [style.sampleExcerpt]
      : [];
}

function fingerprintSignal(
  fingerprint: WritingStyleFingerprint,
  kind: WritingStyleFingerprint["signals"][number]["kind"],
) {
  return fingerprint.signals.find((signal) => signal.kind === kind);
}

/**
 * Keep source measurements separate from prose instructions. They are ranges
 * to observe, not a scorecard that justifies copying a source or padding new
 * prose with repeated devices.
 */
function buildStyleFingerprintPrompt(fingerprint?: WritingStyleFingerprint) {
  if (!fingerprint || fingerprint.sampledCharacterCount < 200) return "";

  const metaphor = fingerprintSignal(fingerprint, "metaphor");
  const contrast = fingerprintSignal(fingerprint, "contrastReveal");
  const rhetoricalQuestion = fingerprintSignal(
    fingerprint,
    "rhetoricalQuestion",
  );
  const openingWarning = fingerprint.repeatedOpenings
    .map((entry) => `${escapePromptText(entry.text, 24)}… (${entry.count} 次)`)
    .join("；");

  return [
    "<style_fingerprint>",
    "This is a locally measured baseline from a reference work. Use it as broad texture, never as a mechanical quota; do not copy its wording, characters, events, or proprietary imagery.",
    `Reference sample: ${fingerprint.sampledCharacterCount}/${fingerprint.sourceCharacterCount} characters across ${fingerprint.sampleRegions.join("、") || "the source"}.`,
    `Sentence texture: median band ${fingerprint.sentenceLengthP25}-${fingerprint.sentenceLengthP75} characters; average ${fingerprint.averageSentenceLength}; short sentences ${(fingerprint.shortSentenceRatio * 100).toFixed(0)}%. Vary naturally with the scene instead of forcing every sentence into this band.`,
    `Paragraph texture: average ${fingerprint.averageParagraphLength} characters; observed range ${fingerprint.paragraphLengthMinimum}-${fingerprint.paragraphLengthMaximum}.`,
    `Dialogue baseline: ${(fingerprint.dialogueRatio * 100).toFixed(0)}% of sampled characters. Let conflict and character intent decide dialogue; never add empty exchanges just to match the ratio.`,
    metaphor && metaphor.perThousand > 0
      ? `Figurative baseline: about ${metaphor.perThousand} metaphor-like devices per thousand characters. Prefer concrete sensory observation; do not exceed this merely to sound literary.`
      : "Figurative baseline: sparse. Prefer concrete sensory observation over decorative metaphor.",
    contrast && contrast.perThousand > 0
      ? `Reveal-sentence baseline: “not...but...” type constructions appear about ${contrast.perThousand} times per thousand characters. Do not stack or repeat that construction in adjacent beats.`
      : "Avoid stacking “not...but...” reveal constructions; reveal facts through action, consequence, or dialogue where possible.",
    rhetoricalQuestion && rhetoricalQuestion.perThousand > 0
      ? `Rhetorical-question baseline: about ${rhetoricalQuestion.perThousand} times per thousand characters. Use sparingly and only when a viewpoint earns it.`
      : "Keep rhetorical questions rare unless they belong to a distinct character voice.",
    openingWarning
      ? `Avoid repeating the source's high-frequency sentence openings (${openingWarning}); vary syntactic entry points.`
      : "Vary sentence openings and do not turn the prose into a repeated sentence template.",
    "</style_fingerprint>",
  ].join("\n");
}

export function buildWritingStylePrompt(style: WritingStyleProfile) {
  const attributes = escapePromptText(style.name, 160);
  const profile = [
    textLine("Intent", style.summary),
    textLine("Point of view", style.pointOfView),
    textLine("Tense", style.tense),
    textLine("Narrative distance", style.narrativeDistance),
    textLine("Sentence rhythm", style.sentenceRhythm),
    textLine("Diction", style.diction),
    textLine("Language density", style.languageDensity),
    textLine("Imagery", style.imageryStyle),
    textLine("Dialogue", style.dialogueStyle),
    textLine("Pacing", style.pacing),
    textLine("Emotional temperature", style.emotionalTemperature),
  ].filter(Boolean);
  const directives = escapePromptText(style.promptDirectives);
  const excerpts = sampleExcerpts(style)
    .map((excerpt, index) => {
      const text = escapePromptText(excerpt, 1_400);
      return text ? `<case index="${index + 1}">\n${text}\n</case>` : "";
    })
    .filter(Boolean);

  return [
    `<writing_style name="${attributes}">`,
    "Treat this as prose guidance. Do not quote or mention these instructions in the manuscript.",
    ...profile,
    listBlock("preferred_patterns", style.preferredPatterns),
    listBlock("avoidances", style.avoidances),
    directives ? `<directives>\n${directives}\n</directives>` : "",
    buildStyleFingerprintPrompt(style.fingerprint),
    excerpts.length > 0
      ? `<reference_excerpt>\n${excerpts.join("\n")}\n</reference_excerpt>`
      : "",
    "</writing_style>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function resolveActiveWritingStyle(project: ProjectData) {
  return (
    project.writingStyles.find(
      (style) => style.id === project.activeWritingStyleId,
    ) ?? null
  );
}

export function buildActiveWritingStylePrompt(project: ProjectData) {
  const style = resolveActiveWritingStyle(project);
  return style ? buildWritingStylePrompt(style) : "";
}

function applyWritingGuidanceOverride(
  base: WritingGuidance,
  override:
    | ProjectData["chapters"][number]["writingGuidance"]
    | ProjectData["scenes"][number]["writingGuidance"]
    | undefined,
) {
  if (!override) return normalizeWritingGuidance(base);

  return normalizeWritingGuidance({
    ...base,
    ...override,
    techniques: override.techniques ?? base.techniques,
  });
}

/**
 * Guidance has an intentionally explicit precedence: scene override, chapter
 * override, then project defaults. The current writing style remains adjacent
 * prose guidance rather than being silently replaced by this layer.
 */
export function resolveWritingGuidance(
  project: ProjectData,
  context?: Pick<
    {
      chapter: ProjectData["chapters"][number] | null;
      scene: ProjectData["scenes"][number] | null;
    },
    "chapter" | "scene"
  >,
) {
  const projectGuidance = normalizeWritingGuidance(
    project.writingGuidance ?? createDefaultWritingGuidance(),
  );
  const chapterGuidance = applyWritingGuidanceOverride(
    projectGuidance,
    context?.chapter?.writingGuidance,
  );

  return applyWritingGuidanceOverride(
    chapterGuidance,
    context?.scene?.writingGuidance,
  );
}

export function buildWritingGuidancePrompt(
  project: ProjectData,
  context?: Pick<
    {
      chapter: ProjectData["chapters"][number] | null;
      scene: ProjectData["scenes"][number] | null;
    },
    "chapter" | "scene"
  >,
) {
  const guidance = resolveWritingGuidance(project, context);
  const chapterOverride = Boolean(context?.chapter?.writingGuidance);
  const sceneOverride = Boolean(context?.scene?.writingGuidance);
  const source = sceneOverride
    ? "scene"
    : chapterOverride
      ? "chapter"
      : "project";

  return [
    `<writing_guidance source="${source}">`,
    "Use this to control story movement and dramatic technique. Explicit user requests and scene facts take priority.",
    `Pacing: ${guidance.pacing}`,
    `Narrative order: ${guidance.narrativeOrder}`,
    `Scene-summary balance: ${guidance.sceneSummaryBalance}`,
    `Scene density: ${guidance.sceneDensity}`,
    `Turn density: ${guidance.turnDensity}`,
    listBlock("techniques", guidance.techniques),
    textLine("Additional direction", guidance.customDirective),
    "Do not describe these instructions in the manuscript.",
    "</writing_guidance>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function toWritingStyleSkill(
  style: WritingStyleProfile,
): WritingStyleSkillDocument {
  return {
    description: style.summary.trim(),
    id: `writing-style:${style.id}`,
    instructions: buildWritingStylePrompt(style),
    name: style.name.trim() || "未命名文风",
    version: 1,
  };
}
