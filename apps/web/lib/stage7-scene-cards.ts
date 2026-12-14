import { createId } from "@kaminoval/common";
import type {
  CharacterDetail,
  Stage4ExpandedParagraph,
  Stage6SynopsisSection,
  Stage7SceneCard,
} from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import {
  buildStage7SceneCardRegenerationPrompt,
  buildStage7SceneCardsPrompt,
} from "./novel-skill/stage7-scene-card-prompts";

export interface GenerateStage7SceneCardsInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  stage5CharacterDetails?: CharacterDetail[];
  stage6SynopsisSections: Stage6SynopsisSection[];
  temperature?: number;
  maxTokens?: number;
}

export interface RegenerateStage7SceneCardInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  stage5CharacterDetails?: CharacterDetail[];
  currentStage6Section: Stage6SynopsisSection;
  currentCard: Stage7SceneCard;
  temperature?: number;
  maxTokens?: number;
}

interface ParsedStage7SceneCardPayload {
  title: string;
  summary: string;
  characterNames: string[];
  conflict: string;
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

function parseJson(text: string): unknown {
  const normalized = text.trim();

  if (!normalized) {
    throw new AiResponseError("Generated response was empty.");
  }

  const directCandidate = normalized
    .replace(/^```json\s*/iu, "")
    .replace(/^```\s*/u, "")
    .replace(/\s*```$/u, "");
  const bracketOrObjectMatch = directCandidate.match(/(\[[\s\S]*\]|\{[\s\S]*\})/u);
  const jsonCandidate = bracketOrObjectMatch ? bracketOrObjectMatch[0] : directCandidate;

  try {
    return JSON.parse(jsonCandidate) as unknown;
  } catch {
    throw new AiResponseError("Generated Stage 7 scene cards could not be parsed.");
  }
}

function normalizeCharacterNames(value: unknown): string[] {
  const deduped: string[] = [];
  const seen = new Set<string>();

  for (const name of normalizeStringList(value)) {
    const key = name.toLocaleLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(name);
  }

  return deduped;
}

function normalizeParsedStage7SceneCard(
  entry: unknown,
): ParsedStage7SceneCardPayload | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }

  const object = entry as Record<string, unknown>;
  const title = normalizeField(object.title);
  const summary = normalizeField(object.summary);
  const conflict = normalizeField(object.conflict);
  const outcome = normalizeField(object.outcome);

  if (!title && !summary) {
    return null;
  }

  return {
    title,
    summary,
    characterNames: normalizeCharacterNames(object.characterNames),
    conflict,
    outcome,
  };
}

function assertStage6Prerequisite(stage6SynopsisSections: Stage6SynopsisSection[]) {
  if (stage6SynopsisSections.length === 0) {
    throw new AiResponseError(
      "Stage 6 segmented synopsis sections are required before generating Stage 7 scene cards.",
    );
  }
}

function mapStage7CharacterNamesToIds(
  characterNames: string[],
  currentStage6Section: Stage6SynopsisSection,
  stage5CharacterDetails?: CharacterDetail[],
): string[] {
  const preferredByName = new Map<string, string>();
  const fallbackByName = new Map<string, string>();
  const currentSectionCharacterIds = new Set(currentStage6Section.characterIds);

  for (const detail of stage5CharacterDetails ?? []) {
    const normalizedName = detail.name.trim().toLocaleLowerCase();

    if (!normalizedName || !detail.linkedCharacterId) {
      continue;
    }

    if (
      currentSectionCharacterIds.has(detail.linkedCharacterId) &&
      !preferredByName.has(normalizedName)
    ) {
      preferredByName.set(normalizedName, detail.linkedCharacterId);
    }

    if (!fallbackByName.has(normalizedName)) {
      fallbackByName.set(normalizedName, detail.linkedCharacterId);
    }
  }

  const ids: string[] = [];
  const seen = new Set<string>();

  for (const name of characterNames) {
    const normalizedName = name.trim().toLocaleLowerCase();
    const mappedId =
      preferredByName.get(normalizedName) ?? fallbackByName.get(normalizedName);

    if (!mappedId || seen.has(mappedId)) {
      continue;
    }

    seen.add(mappedId);
    ids.push(mappedId);
  }

  return ids;
}

export function normalizeStage7SceneCards(
  text: string,
  options: {
    currentStage6Section: Stage6SynopsisSection;
    stage5CharacterDetails?: CharacterDetail[];
  },
): Stage7SceneCard[] {
  const parsed = parseJson(text);

  if (!Array.isArray(parsed)) {
    throw new AiResponseError("Generated Stage 7 scene cards were not returned as an array.");
  }

  const cards = parsed
    .map((entry) => normalizeParsedStage7SceneCard(entry))
    .filter((entry): entry is ParsedStage7SceneCardPayload => entry !== null)
    .slice(0, 4)
    .map((entry) => ({
      id: createId("stage7"),
      sourceStage6SectionId: options.currentStage6Section.id,
      title: entry.title,
      summary: entry.summary,
      characterIds: mapStage7CharacterNamesToIds(
        entry.characterNames,
        options.currentStage6Section,
        options.stage5CharacterDetails,
      ),
      conflict: entry.conflict,
      outcome: entry.outcome,
    }));

  if (cards.length < 2) {
    throw new AiResponseError(
      "Generated Stage 7 scene cards must include 2 to 4 valid scene cards.",
    );
  }

  return cards;
}

export function normalizeRegeneratedStage7SceneCard(
  text: string,
  currentCard: Stage7SceneCard,
  options: {
    currentStage6Section: Stage6SynopsisSection;
    stage5CharacterDetails?: CharacterDetail[];
  },
): Stage7SceneCard {
  const parsed = parseJson(text);

  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new AiResponseError("Generated Stage 7 scene card was not returned as an object.");
  }

  const normalized = normalizeParsedStage7SceneCard(parsed);

  if (!normalized) {
    throw new AiResponseError("Generated Stage 7 scene card did not include usable content.");
  }

  return {
    ...currentCard,
    title: normalized.title || currentCard.title,
    summary: normalized.summary || currentCard.summary,
    characterIds: mapStage7CharacterNamesToIds(
      normalized.characterNames,
      options.currentStage6Section,
      options.stage5CharacterDetails,
    ),
    conflict: normalized.conflict || currentCard.conflict,
    outcome: normalized.outcome || currentCard.outcome,
  };
}

export async function generateStage7SceneCards(
  input: GenerateStage7SceneCardsInput,
): Promise<Stage7SceneCard[]> {
  assertStage6Prerequisite(input.stage6SynopsisSections);

  const cards: Stage7SceneCard[] = [];

  for (const currentStage6Section of input.stage6SynopsisSections) {
    const prompt = buildStage7SceneCardsPrompt({
      projectName: input.projectName,
      genre: input.genre,
      stage2OneParagraph: input.stage2OneParagraph,
      stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
      currentStage6Section,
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

    cards.push(
      ...normalizeStage7SceneCards(result.text, {
        currentStage6Section,
        stage5CharacterDetails: input.stage5CharacterDetails,
      }),
    );
  }

  return cards;
}

function mapCurrentCardCharacterNames(
  currentCard: Stage7SceneCard,
  stage5CharacterDetails?: CharacterDetail[],
): string[] {
  const byLinkedCharacterId = new Map<string, string>();

  for (const detail of stage5CharacterDetails ?? []) {
    if (!detail.linkedCharacterId || byLinkedCharacterId.has(detail.linkedCharacterId)) {
      continue;
    }

    byLinkedCharacterId.set(detail.linkedCharacterId, detail.name);
  }

  return currentCard.characterIds
    .map((characterId) => byLinkedCharacterId.get(characterId) ?? "")
    .filter((name) => name.length > 0);
}

export async function regenerateStage7SceneCard(
  input: RegenerateStage7SceneCardInput,
): Promise<Stage7SceneCard> {
  assertStage6Prerequisite([input.currentStage6Section]);

  const prompt = buildStage7SceneCardRegenerationPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage2OneParagraph: input.stage2OneParagraph,
    stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
    currentStage6Section: input.currentStage6Section,
    stage5CharacterDetails: input.stage5CharacterDetails,
    currentCard: {
      title: input.currentCard.title,
      summary: input.currentCard.summary,
      characterNames: mapCurrentCardCharacterNames(
        input.currentCard,
        input.stage5CharacterDetails,
      ),
      conflict: input.currentCard.conflict,
      outcome: input.currentCard.outcome,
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

  return normalizeRegeneratedStage7SceneCard(result.text, input.currentCard, {
    currentStage6Section: input.currentStage6Section,
    stage5CharacterDetails: input.stage5CharacterDetails,
  });
}
