import { generateText } from "./ai/generate-text";
import { normalizeSuggestionText } from "./ai/normalize-suggestions";
import type {
  AiRuntimeRequestOptions,
  SuggestionValue,
  SupportedAiProvider,
} from "./ai/types";
import {
  buildSnowflakeStage1Prompt,
  buildSnowflakeStage2Prompt,
} from "./novel-skill/snowflake-prompts";

export interface GenerateSnowflakeStageSuggestionsInput extends AiRuntimeRequestOptions {
  stage: 1 | 2;
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  description?: string;
  currentText?: string;
  stage1OneSentence?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface SnowflakeSuggestionResult {
  source: SupportedAiProvider;
  stage: 1 | 2;
  suggestions: SuggestionValue[];
}

export async function generateSnowflakeStageSuggestions(
  input: GenerateSnowflakeStageSuggestionsInput,
): Promise<SnowflakeSuggestionResult> {
  const prompt =
    input.stage === 1
      ? buildSnowflakeStage1Prompt({
          projectName: input.projectName,
          genre: input.genre,
          premise: input.description,
          currentText: input.currentText,
        })
      : buildSnowflakeStage2Prompt({
          projectName: input.projectName,
          genre: input.genre,
          premise: input.description,
          currentText: input.currentText,
          stage1OneSentence: input.stage1OneSentence ?? "",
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

  return {
    source: result.provider,
    stage: input.stage,
    suggestions: normalizeSuggestionText(result.text),
  };
}
