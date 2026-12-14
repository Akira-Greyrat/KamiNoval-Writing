import type { SupportedAiProvider } from "./types";
import {
  createAiFetchOptions,
  type AiFetchRuntimeOptions,
} from "./fetch-options";
import { createCapabilitySnapshot } from "./capabilities";
import { listAiModelProfiles, resolveAiModelProfile } from "./model-profiles";
import {
  isDeepSeekAnthropicCompatibleUrl,
  resolveProviderModelsUrl,
} from "./endpoint-urls";

export type AiModelCatalogSource = "fallback" | "remote";

export interface AiModelCatalogItem {
  contextWindowTokens?: number;
  id: string;
  label: string;
  provider: SupportedAiProvider;
  source: AiModelCatalogSource;
  supportsReasoning: boolean;
  supportsSkillInvocation: boolean;
}

export interface AiProviderModelCatalog {
  configured: boolean;
  error?: string;
  models: AiModelCatalogItem[];
  provider: SupportedAiProvider;
  source: AiModelCatalogSource;
}

interface AnthropicModelsResponse {
  data?: Array<{
    created_at?: string;
    display_name?: string;
    id?: string;
    type?: string;
  }>;
}

interface DeepSeekModelsResponse {
  data?: Array<{
    id?: string;
    object?: string;
    owned_by?: string;
  }>;
}

function fallbackModelsFor(
  provider: SupportedAiProvider,
): AiModelCatalogItem[] {
  return listAiModelProfiles(provider).map((profile) => ({
    contextWindowTokens: profile.contextWindowTokens,
    id: profile.id,
    label: profile.label,
    provider: profile.provider,
    source: "fallback",
    supportsReasoning: Boolean(profile.reasoning),
    supportsSkillInvocation: profile.supportsSkillInvocation,
  }));
}

export function getFallbackAiModels(
  provider: SupportedAiProvider,
): AiModelCatalogItem[] {
  return fallbackModelsFor(provider);
}

function modelLabelFromId(id: string): string {
  return id
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function createCatalogItem(
  id: string,
  provider: SupportedAiProvider,
  label?: string,
): AiModelCatalogItem {
  const capability = createCapabilitySnapshot(id, provider);

  return {
    contextWindowTokens: capability?.contextWindowTokens,
    id,
    label:
      label?.trim() ||
      resolveAiModelProfile(id, provider)?.label ||
      modelLabelFromId(id),
    provider,
    source: "remote",
    supportsReasoning: capability?.supportsReasoning ?? false,
    supportsSkillInvocation: capability?.supportsSkillInvocation ?? true,
  };
}

async function fetchAnthropicModels(
  apiKey: string,
  runtime: AiFetchRuntimeOptions,
  baseUrl?: string,
): Promise<AiModelCatalogItem[]> {
  const deepSeekCompatible = isDeepSeekAnthropicCompatibleUrl(baseUrl);
  const response = await fetch(
    resolveProviderModelsUrl("anthropic", baseUrl),
    createAiFetchOptions(runtime, {
      headers: deepSeekCompatible
        ? { authorization: `Bearer ${apiKey}` }
        : {
            "anthropic-version": "2023-06-01",
            "x-api-key": apiKey,
          },
    }),
  );

  if (!response.ok) {
    throw new Error(
      `${deepSeekCompatible ? "DeepSeek" : "Anthropic"} model list failed with status ${response.status}.`,
    );
  }

  const payload = (await response.json()) as AnthropicModelsResponse;

  return (payload.data ?? [])
    .map((model) => model.id?.trim())
    .filter((id): id is string => Boolean(id))
    .map((id) =>
      createCatalogItem(
        id,
        "anthropic",
        payload.data?.find((model) => model.id === id)?.display_name,
      ),
    );
}

async function fetchOpenAiCompatibleModels(
  apiKey: string,
  runtime: AiFetchRuntimeOptions,
  provider: Exclude<SupportedAiProvider, "anthropic">,
  baseUrl?: string,
): Promise<AiModelCatalogItem[]> {
  const response = await fetch(
    resolveProviderModelsUrl(provider, baseUrl),
    createAiFetchOptions(runtime, {
      headers: {
        authorization: `Bearer ${apiKey}`,
      },
    }),
  );

  if (!response.ok) {
    throw new Error(
      `${provider} model list failed with status ${response.status}.`,
    );
  }

  const payload = (await response.json()) as DeepSeekModelsResponse;

  return (payload.data ?? [])
    .map((model) => model.id?.trim())
    .filter((id): id is string => Boolean(id))
    .map((id) => createCatalogItem(id, provider));
}

export async function fetchAiProviderModelCatalog(input: {
  apiKey: string;
  baseUrl?: string;
  provider: SupportedAiProvider;
  proxyEnabled?: boolean;
  proxyUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<AiProviderModelCatalog> {
  const configured = Boolean(input.apiKey.trim());

  if (!configured) {
    return {
      configured,
      models: getFallbackAiModels(input.provider),
      provider: input.provider,
      source: "fallback",
    };
  }

  try {
    const models =
      input.provider === "anthropic"
        ? await fetchAnthropicModels(input.apiKey, input, input.baseUrl)
        : await fetchOpenAiCompatibleModels(
            input.apiKey,
            input,
            input.provider,
            input.baseUrl,
          );

    if (models.length === 0) {
      throw new Error("Provider returned an empty model list.");
    }

    return {
      configured,
      models,
      provider: input.provider,
      source: "remote",
    };
  } catch (error) {
    return {
      configured,
      error:
        error instanceof Error ? error.message : "Model list request failed.",
      models: getFallbackAiModels(input.provider),
      provider: input.provider,
      source: "fallback",
    };
  }
}
