import { createId } from "@kaminoval/common";
import type {
  CharacterDetail,
  Stage3CharacterSummary,
  Stage4ExpandedParagraph,
} from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import {
  buildStage5AllCardsPrompt,
  buildStage5SingleCardPrompt,
} from "./novel-skill/stage5-character-card-prompts";

export interface GenerateStage5AllCardsInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries: Stage3CharacterSummary[];
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  temperature?: number;
  maxTokens?: number;
}

export interface RegenerateStage5CardInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage4ExpandedParagraphs?: Stage4ExpandedParagraph[];
  currentCard: CharacterDetail;
  temperature?: number;
  maxTokens?: number;
}

function normalizeField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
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
    throw new AiResponseError("Generated character cards could not be parsed.");
  }
}

export function normalizeStage5CharacterCards(
  text: string,
  existingStage3: Stage3CharacterSummary[],
): CharacterDetail[] {
  const parsed = parseJson(text);

  if (!Array.isArray(parsed)) {
    throw new AiResponseError("Generated character cards were not returned as an array.");
  }

  const byStage3Id = new Map(existingStage3.map((entry) => [entry.id, entry]));

  const cards: CharacterDetail[] = [];

  for (const entry of parsed) {
      if (!entry || typeof entry !== "object") {
        continue;
      }

      const object = entry as Record<string, unknown>;
      const sourceStage3SummaryId = normalizeField(object.sourceStage3SummaryId);
      const sourceStage3 = byStage3Id.get(sourceStage3SummaryId);
      const name = normalizeField(object.name);
      const role = normalizeField(object.role);
      const motivation = normalizeField(object.motivation);
      const conflict = normalizeField(object.conflict);
      const backstory = normalizeField(object.backstory);
      const arc = normalizeField(object.arc);

      if (!sourceStage3 && !name) {
        continue;
      }

      cards.push({
        id: createId("stage5"),
        sourceStage3SummaryId: sourceStage3?.id,
        linkedCharacterId: sourceStage3?.linkedCharacterId,
        name: name || sourceStage3?.name || "",
        role: role || sourceStage3?.role || "",
        motivation: motivation || sourceStage3?.motivation || "",
        conflict: conflict || sourceStage3?.conflict || "",
        backstory,
        arc,
      });
  }

  if (cards.length === 0) {
    throw new AiResponseError("No valid character cards were returned.");
  }

  return cards;
}

export function normalizeSingleStage5Card(
  text: string,
  currentCard: CharacterDetail,
): CharacterDetail {
  const parsed = parseJson(text);

  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new AiResponseError("Generated character card was not returned as an object.");
  }

  const object = parsed as Record<string, unknown>;

  return {
    ...currentCard,
    name: normalizeField(object.name) || currentCard.name,
    role: normalizeField(object.role) || currentCard.role,
    motivation: normalizeField(object.motivation) || currentCard.motivation,
    conflict: normalizeField(object.conflict) || currentCard.conflict,
    backstory: normalizeField(object.backstory) || currentCard.backstory,
    arc: normalizeField(object.arc) || currentCard.arc,
  };
}

export async function generateStage5CharacterCards(
  input: GenerateStage5AllCardsInput,
): Promise<CharacterDetail[]> {
  const prompt = buildStage5AllCardsPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage2OneParagraph: input.stage2OneParagraph,
    stage3CharacterSummaries: input.stage3CharacterSummaries,
    stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
  });

  const result = await generateText({
    ...input,
    provider: input.provider,
    model: input.model,
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
  });

  return normalizeStage5CharacterCards(result.text, input.stage3CharacterSummaries);
}

export async function regenerateStage5CharacterCard(
  input: RegenerateStage5CardInput,
): Promise<CharacterDetail> {
  const prompt = buildStage5SingleCardPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage2OneParagraph: input.stage2OneParagraph,
    stage4ExpandedParagraphs: input.stage4ExpandedParagraphs,
    currentCard: input.currentCard,
  });

  const result = await generateText({
    ...input,
    provider: input.provider,
    model: input.model,
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
  });

  return normalizeSingleStage5Card(result.text, input.currentCard);
}
