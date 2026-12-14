import { createId } from "@kaminoval/common";
import type { Stage3CharacterSummary } from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import { buildStage3CharacterPrompt } from "./novel-skill/stage3-character-prompts";

export interface GenerateStage3CharacterSummariesInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage1OneSentence: string;
  stage2OneParagraph: string;
  temperature?: number;
  maxTokens?: number;
}

function normalizeField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function extractJsonArray(text: string): unknown[] {
  const normalized = text.trim();

  if (!normalized) {
    throw new AiResponseError("Generated response was empty.");
  }

  const directCandidate = normalized.replace(/^```json\s*/iu, "").replace(/^```\s*/u, "").replace(/\s*```$/u, "");

  const bracketMatch = directCandidate.match(/\[[\s\S]*\]/u);
  const jsonCandidate = bracketMatch ? bracketMatch[0] : directCandidate;

  let parsed: unknown;

  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    throw new AiResponseError("Generated character summaries could not be parsed.");
  }

  if (!Array.isArray(parsed)) {
    throw new AiResponseError("Generated character summaries were not returned as an array.");
  }

  return parsed;
}

export function normalizeStage3CharacterSummaries(
  text: string,
): Stage3CharacterSummary[] {
  const parsed = extractJsonArray(text);

  const summaries = parsed
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const object = entry as Record<string, unknown>;
      const name = normalizeField(object.name);
      const role = normalizeField(object.role);
      const motivation = normalizeField(object.motivation);
      const conflict = normalizeField(object.conflict);
      const summary = normalizeField(object.summary);

      if (!name && !summary) {
        return null;
      }

      return {
        id: createId("stage3"),
        name,
        role,
        motivation,
        conflict,
        summary,
      } satisfies Stage3CharacterSummary;
    })
    .filter((entry): entry is Stage3CharacterSummary => entry !== null)
    .slice(0, 5);

  if (summaries.length === 0) {
    throw new AiResponseError("No valid character summaries were returned.");
  }

  return summaries;
}

export async function generateStage3CharacterSummaries(
  input: GenerateStage3CharacterSummariesInput,
): Promise<Stage3CharacterSummary[]> {
  const prompt = buildStage3CharacterPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage1OneSentence: input.stage1OneSentence,
    stage2OneParagraph: input.stage2OneParagraph,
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

  return normalizeStage3CharacterSummaries(result.text);
}
