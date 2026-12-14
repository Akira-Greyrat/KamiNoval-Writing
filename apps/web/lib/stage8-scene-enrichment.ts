import type { Character, Scene, SceneEnrichment } from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import { buildStage8SceneEnrichmentPrompt } from "./novel-skill/stage8-scene-enrichment-prompts";

export interface GenerateStage8SceneEnrichmentInput extends AiRuntimeRequestOptions {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  model: string;
  projectName: string;
  genre?: string;
  stage2OneParagraph?: string;
  scene: Scene;
  characters: Character[];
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
  const bracketOrObjectMatch = directCandidate.match(/(\{[\s\S]*\})/u);
  const jsonCandidate = bracketOrObjectMatch ? bracketOrObjectMatch[0] : directCandidate;

  try {
    return JSON.parse(jsonCandidate) as unknown;
  } catch {
    throw new AiResponseError("Generated Stage 8 scene enrichment could not be parsed.");
  }
}

export function normalizeStage8SceneEnrichment(text: string): SceneEnrichment {
  const parsed = parseJson(text);

  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new AiResponseError("Generated Stage 8 scene enrichment was not returned as an object.");
  }

  const object = parsed as Record<string, unknown>;
  const enrichment = {
    goal: normalizeField(object.goal),
    obstacle: normalizeField(object.obstacle),
    turn: normalizeField(object.turn),
    outcome: normalizeField(object.outcome),
  };

  if (
    !enrichment.goal &&
    !enrichment.obstacle &&
    !enrichment.turn &&
    !enrichment.outcome
  ) {
    throw new AiResponseError(
      "Generated Stage 8 scene enrichment did not include usable content.",
    );
  }

  return enrichment;
}

function assertScenePrerequisite(scene: Scene) {
  if (!scene.context.trim() && !scene.conflict.trim()) {
    throw new AiResponseError(
      "Scene context or conflict is required before generating Stage 8 scene enrichment.",
    );
  }
}

export async function generateStage8SceneEnrichment(
  input: GenerateStage8SceneEnrichmentInput,
): Promise<SceneEnrichment> {
  assertScenePrerequisite(input.scene);

  const prompt = buildStage8SceneEnrichmentPrompt({
    projectName: input.projectName,
    genre: input.genre,
    stage2OneParagraph: input.stage2OneParagraph,
    scene: input.scene,
    characters: input.characters,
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

  return normalizeStage8SceneEnrichment(result.text);
}
