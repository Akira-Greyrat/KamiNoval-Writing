import { createId } from "@kaminoval/common";
import type { Stage3CharacterSummary, Stage4ExpandedParagraph } from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import { buildStage4ExpandedParagraphPrompt } from "./novel-skill/stage4-expanded-paragraph-prompts";

export interface GenerateStage4ExpandedParagraphsInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph: string;
  stage3CharacterSummaries?: Pick<Stage3CharacterSummary, "name" | "role" | "summary">[];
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

  const directCandidate = normalized
    .replace(/^```json\s*/iu, "")
    .replace(/^```\s*/u, "")
    .replace(/\s*```$/u, "");
  const bracketMatch = directCandidate.match(/\[[\s\S]*\]/u);
  const jsonCandidate = bracketMatch ? bracketMatch[0] : directCandidate;

  try {
    const parsed = JSON.parse(jsonCandidate) as unknown;

    if (!Array.isArray(parsed)) {
      throw new AiResponseError("Generated outline paragraphs were not returned as an array.");
    }

    return parsed;
  } catch (error) {
    if (error instanceof AiResponseError) {
      throw error;
    }

    throw new AiResponseError("Generated outline paragraphs could not be parsed.");
  }
}

export function normalizeStage4ExpandedParagraphs(
  text: string,
): Stage4ExpandedParagraph[] {
  const parsed = extractJsonArray(text);

  const paragraphs = parsed
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const object = entry as Record<string, unknown>;
      const title = normalizeField(object.title);
      const content = normalizeField(object.content);
      const coreConflict = normalizeField(object.coreConflict);
      const outcome = normalizeField(object.outcome);

      if (!title && !content) {
        return null;
      }

      return {
        id: createId("stage4"),
        title,
        content,
        coreConflict,
        outcome,
      } satisfies Stage4ExpandedParagraph;
    })
    .filter((entry): entry is Stage4ExpandedParagraph => entry !== null)
    .slice(0, 5);

  if (paragraphs.length === 0) {
    throw new AiResponseError("No valid outline paragraphs were returned.");
  }

  return paragraphs;
}

export async function generateStage4ExpandedParagraphs(
  input: GenerateStage4ExpandedParagraphsInput,
): Promise<Stage4ExpandedParagraph[]> {
  const prompt = buildStage4ExpandedParagraphPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage2OneParagraph: input.stage2OneParagraph,
    stage3CharacterSummaries: input.stage3CharacterSummaries,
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

  return normalizeStage4ExpandedParagraphs(result.text);
}
