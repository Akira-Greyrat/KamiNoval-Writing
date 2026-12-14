import { createId } from "@kaminoval/common";
import type {
  CharacterDetail,
  Stage3CharacterSummary,
  Stage4ExpandedParagraph,
  Stage6SynopsisSection,
} from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import {
  buildStage6SynopsisSectionPrompt,
  buildStage6SynopsisSectionRegenerationPrompt,
} from "./novel-skill/stage6-segmented-synopsis-prompts";

export interface GenerateStage6SegmentedSynopsisInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage1OneSentence: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries?: Stage3CharacterSummary[];
  stage4ExpandedParagraphs: Stage4ExpandedParagraph[];
  stage5CharacterDetails?: CharacterDetail[];
  temperature?: number;
  maxTokens?: number;
}

export interface RegenerateStage6SynopsisSectionInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage1OneSentence: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries?: Stage3CharacterSummary[];
  stage4ExpandedParagraphs: Stage4ExpandedParagraph[];
  stage5CharacterDetails?: CharacterDetail[];
  currentStage4Paragraph: Stage4ExpandedParagraph;
  currentSection: Stage6SynopsisSection;
  temperature?: number;
  maxTokens?: number;
}

interface ParsedStage6SectionPayload {
  title: string;
  summary: string;
  beats: string[];
  characterNames: string[];
  outcome: string;
}

function normalizeField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => normalizeField(entry))
    .filter((entry) => entry.length > 0);
}

function parseJsonObject(text: string): Record<string, unknown> {
  const normalized = text.trim();

  if (!normalized) {
    throw new AiResponseError("Generated response was empty.");
  }

  const directCandidate = normalized
    .replace(/^```json\s*/iu, "")
    .replace(/^```\s*/u, "")
    .replace(/\s*```$/u, "");
  const objectMatch = directCandidate.match(/\{[\s\S]*\}/u);
  const jsonCandidate = objectMatch ? objectMatch[0] : directCandidate;

  try {
    const parsed = JSON.parse(jsonCandidate) as unknown;

    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
      throw new AiResponseError("Generated synopsis section was not returned as an object.");
    }

    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AiResponseError) {
      throw error;
    }

    throw new AiResponseError("Generated synopsis section could not be parsed.");
  }
}

function normalizeBeats(value: unknown): string[] {
  const beats = normalizeStringList(value).slice(0, 4);

  if (beats.length < 2) {
    throw new AiResponseError(
      "Generated synopsis section must include 2 to 4 valid story beats.",
    );
  }

  return beats;
}

function normalizeCharacterNames(value: unknown): string[] {
  const names = normalizeStringList(value);
  const deduped: string[] = [];
  const seen = new Set<string>();

  for (const name of names) {
    const key = name.toLocaleLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(name);
  }

  return deduped;
}

function buildCharacterIdMap(
  stage3CharacterSummaries?: Stage3CharacterSummary[],
  stage5CharacterDetails?: CharacterDetail[],
) {
  const byName = new Map<string, string>();

  for (const detail of stage5CharacterDetails ?? []) {
    const normalizedName = detail.name.trim().toLocaleLowerCase();
    const linkedCharacterId =
      detail.linkedCharacterId ||
      stage3CharacterSummaries?.find(
        (summary) => summary.id === detail.sourceStage3SummaryId,
      )?.linkedCharacterId;

    if (!normalizedName || !linkedCharacterId || byName.has(normalizedName)) {
      continue;
    }

    byName.set(normalizedName, linkedCharacterId);
  }

  for (const summary of stage3CharacterSummaries ?? []) {
    const normalizedName = summary.name.trim().toLocaleLowerCase();

    if (!normalizedName || !summary.linkedCharacterId || byName.has(normalizedName)) {
      continue;
    }

    byName.set(normalizedName, summary.linkedCharacterId);
  }

  return byName;
}

export function mapStage6CharacterNamesToIds(
  characterNames: string[],
  stage3CharacterSummaries?: Stage3CharacterSummary[],
  stage5CharacterDetails?: CharacterDetail[],
): string[] {
  const byName = buildCharacterIdMap(stage3CharacterSummaries, stage5CharacterDetails);
  const ids: string[] = [];
  const seen = new Set<string>();

  for (const name of characterNames) {
    const mappedId = byName.get(name.trim().toLocaleLowerCase());

    if (!mappedId || seen.has(mappedId)) {
      continue;
    }

    seen.add(mappedId);
    ids.push(mappedId);
  }

  return ids;
}

function normalizeParsedStage6Section(text: string): ParsedStage6SectionPayload {
  const parsed = parseJsonObject(text);
  const title = normalizeField(parsed.title);
  const summary = normalizeField(parsed.summary);
  const outcome = normalizeField(parsed.outcome);

  if (!title && !summary) {
    throw new AiResponseError("Generated synopsis section did not include usable content.");
  }

  return {
    title,
    summary,
    beats: normalizeBeats(parsed.beats),
    characterNames: normalizeCharacterNames(parsed.characterNames),
    outcome,
  };
}

function assertStage4Prerequisite(stage4ExpandedParagraphs: Stage4ExpandedParagraph[]) {
  if (stage4ExpandedParagraphs.length === 0) {
    throw new AiResponseError(
      "Stage 4 expanded paragraphs are required before generating Stage 6 segmented synopsis.",
    );
  }
}

export function normalizeStage6SynopsisSection(
  text: string,
  options: {
    sourceStage4ParagraphId: string;
    stage3CharacterSummaries?: Stage3CharacterSummary[];
    stage5CharacterDetails?: CharacterDetail[];
  },
): Stage6SynopsisSection {
  const normalized = normalizeParsedStage6Section(text);

  return {
    id: createId("stage6"),
    sourceStage4ParagraphId: options.sourceStage4ParagraphId,
    title: normalized.title,
    summary: normalized.summary,
    beats: normalized.beats,
    characterIds: mapStage6CharacterNamesToIds(
      normalized.characterNames,
      options.stage3CharacterSummaries,
      options.stage5CharacterDetails,
    ),
    outcome: normalized.outcome,
  };
}

export function normalizeRegeneratedStage6SynopsisSection(
  text: string,
  currentSection: Stage6SynopsisSection,
  options: {
    stage3CharacterSummaries?: Stage3CharacterSummary[];
    stage5CharacterDetails?: CharacterDetail[];
  },
): Stage6SynopsisSection {
  const normalized = normalizeParsedStage6Section(text);

  return {
    ...currentSection,
    title: normalized.title || currentSection.title,
    summary: normalized.summary || currentSection.summary,
    beats: normalized.beats,
    characterIds: mapStage6CharacterNamesToIds(
      normalized.characterNames,
      options.stage3CharacterSummaries,
      options.stage5CharacterDetails,
    ),
    outcome: normalized.outcome || currentSection.outcome,
  };
}

export async function generateStage6SegmentedSynopsis(
  input: GenerateStage6SegmentedSynopsisInput,
): Promise<Stage6SynopsisSection[]> {
  assertStage4Prerequisite(input.stage4ExpandedParagraphs);

  const sections: Stage6SynopsisSection[] = [];

  for (const currentStage4Paragraph of input.stage4ExpandedParagraphs) {
    const prompt = buildStage6SynopsisSectionPrompt({
      projectName: input.projectName,
      genre: input.genre,
      stage1OneSentence: input.stage1OneSentence,
      stage2OneParagraph: input.stage2OneParagraph,
      stage3CharacterSummaries: input.stage3CharacterSummaries,
      stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
      currentStage4Paragraph,
      stage5CharacterDetails: input.stage5CharacterDetails,
    });

    const result = await generateText({
      ...input,
      provider: input.provider,
      model: input.model,
      apiKey: input.apiKey,
    baseUrl: input.baseUrl,
      systemPrompt: prompt.system,
      userPrompt: prompt.user,
      temperature: input.temperature,
      maxTokens: input.maxTokens,
    });

    sections.push(
      normalizeStage6SynopsisSection(result.text, {
        sourceStage4ParagraphId: currentStage4Paragraph.id,
        stage3CharacterSummaries: input.stage3CharacterSummaries,
        stage5CharacterDetails: input.stage5CharacterDetails,
      }),
    );
  }

  return sections;
}

export async function regenerateStage6SynopsisSection(
  input: RegenerateStage6SynopsisSectionInput,
): Promise<Stage6SynopsisSection> {
  assertStage4Prerequisite(input.stage4ExpandedParagraphs);

  const prompt = buildStage6SynopsisSectionRegenerationPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage1OneSentence: input.stage1OneSentence,
    stage2OneParagraph: input.stage2OneParagraph,
    stage3CharacterSummaries: input.stage3CharacterSummaries,
    stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
    currentStage4Paragraph: input.currentStage4Paragraph,
    stage5CharacterDetails: input.stage5CharacterDetails,
    currentSection: {
      title: input.currentSection.title,
      summary: input.currentSection.summary,
      beats: input.currentSection.beats,
      characterNames: [],
      outcome: input.currentSection.outcome,
    },
  });

  const result = await generateText({
    ...input,
    provider: input.provider,
    model: input.model,
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    systemPrompt: prompt.system,
    userPrompt: prompt.user,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
  });

  return normalizeRegeneratedStage6SynopsisSection(result.text, input.currentSection, {
    stage3CharacterSummaries: input.stage3CharacterSummaries,
    stage5CharacterDetails: input.stage5CharacterDetails,
  });
}
