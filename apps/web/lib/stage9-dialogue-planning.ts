import type {
  Character,
  DialogueCandidate,
  DialoguePlan,
  Scene,
} from "@kaminoval/domain";
import { dialoguePlanSchema } from "@kaminoval/domain";

import { AiResponseError } from "./ai/errors";
import { generateText } from "./ai/generate-text";
import type { AiRuntimeRequestOptions, SupportedAiProvider } from "./ai/types";
import { buildStage9DialoguePlanningPrompt } from "./novel-skill/stage9-dialogue-planning-prompts";

export interface GenerateStage9DialogueCandidateInput extends AiRuntimeRequestOptions {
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
  createId: () => string;
  now?: () => string;
}

function extractFirstJsonObject(raw: string): string | undefined {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/iu)?.[1]?.trim();
  const source = fenced || raw.trim();
  const start = source.indexOf("{");

  if (start === -1) return undefined;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < source.length; index += 1) {
    const character = source[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }

  return undefined;
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const candidate = extractFirstJsonObject(raw);

  try {
    const parsed = JSON.parse(candidate ?? raw.trim()) as unknown;
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") {
      throw new Error("Expected an object.");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new AiResponseError(
      "Generated Stage 9 dialogue plan could not be parsed.",
    );
  }
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeStage9DialoguePlan(
  raw: string,
  attachedCharacterIds: string[],
): DialoguePlan {
  const parsed = parseJsonObject(raw);
  const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];

  if (rawNodes.length === 0) {
    throw new AiResponseError(
      "Generated dialogue plan did not contain any nodes.",
    );
  }

  const allowedCharacterIds = new Set(attachedCharacterIds);
  const suppliedIds = rawNodes
    .map((node) =>
      node && !Array.isArray(node) && typeof node === "object"
        ? normalizeText((node as Record<string, unknown>).id)
        : "",
    )
    .filter(Boolean);

  if (new Set(suppliedIds).size !== suppliedIds.length) {
    throw new AiResponseError(
      "Generated dialogue plan contained duplicate node ids.",
    );
  }

  const nodes = rawNodes.map((rawNode, index) => {
    if (!rawNode || Array.isArray(rawNode) || typeof rawNode !== "object") {
      throw new AiResponseError(
        "Generated dialogue plan contained an invalid node.",
      );
    }

    const node = rawNode as Record<string, unknown>;
    const characterId = normalizeText(node.characterId);
    if (!allowedCharacterIds.has(characterId)) {
      throw new AiResponseError(
        "Generated dialogue plan referenced a character not attached to this scene.",
      );
    }

    return {
      id: normalizeText(node.id) || `dialogue_node_${index + 1}`,
      characterId,
      intent: normalizeText(node.intent),
      subtext: normalizeText(node.subtext),
      emotionalShift: normalizeText(node.emotionalShift),
      information: normalizeText(node.information),
      exampleLine: normalizeText(node.exampleLine),
    };
  });

  if (new Set(nodes.map((node) => node.id)).size !== nodes.length) {
    throw new AiResponseError(
      "Generated dialogue plan contained duplicate node ids.",
    );
  }

  const objective = normalizeText(parsed.objective);
  const pacing = normalizeText(parsed.pacing);
  if (!objective || !pacing) {
    throw new AiResponseError(
      "Generated dialogue plan omitted its objective or pacing.",
    );
  }

  if (
    nodes.some(
      (node) =>
        !node.intent ||
        !node.subtext ||
        !node.emotionalShift ||
        !node.information ||
        !node.exampleLine,
    )
  ) {
    throw new AiResponseError(
      "Generated dialogue plan omitted a required node field.",
    );
  }

  return {
    objective,
    pacing,
    nodes,
    notes: Array.isArray(parsed.notes)
      ? parsed.notes.map(normalizeText).filter(Boolean)
      : [],
  };
}

export function validateDialoguePlanSpeakers(
  plan: DialoguePlan,
  attachedCharacterIds: string[],
): DialoguePlan {
  const allowedCharacterIds = new Set(attachedCharacterIds);
  if (
    plan.nodes.some(
      (node) => !allowedCharacterIds.has(node.characterId),
    )
  ) {
    throw new AiResponseError(
      "Dialogue plan contains a character not attached to this scene.",
    );
  }

  return plan;
}

export function parseDialoguePlanJson(
  raw: string,
  attachedCharacterIds: string[],
): DialoguePlan {
  try {
    const plan = dialoguePlanSchema.parse(JSON.parse(raw));
    return validateDialoguePlanSpeakers(plan, attachedCharacterIds);
  } catch (error) {
    if (error instanceof AiResponseError) throw error;
    throw new AiResponseError("Dialogue plan form data was invalid.");
  }
}

export async function generateStage9DialogueCandidate(
  input: GenerateStage9DialogueCandidateInput,
): Promise<DialogueCandidate> {
  const attachedCharacterIds = input.scene.characters.map(
    (entry) => entry.characterId,
  );
  if (attachedCharacterIds.length === 0) {
    throw new AiResponseError(
      "Attach at least one formal character before generating dialogue planning.",
    );
  }

  const prompt = buildStage9DialoguePlanningPrompt(input);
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
  const plan = normalizeStage9DialoguePlan(
    result.text,
    attachedCharacterIds,
  );

  return {
    id: input.createId(),
    sourceSkillId: "novel-stage-9-dialogue-planning",
    provider: result.provider,
    model: result.model,
    lines: [],
    notes: [...plan.notes],
    plan,
    createdAt: (input.now ?? (() => new Date().toISOString()))(),
  };
}
