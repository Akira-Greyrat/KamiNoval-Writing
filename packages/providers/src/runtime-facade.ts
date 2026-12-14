import {
  fetchAiProviderModelCatalog,
  type AiProviderModelCatalog,
} from "./model-catalog";
import {
  listAiModelProfiles,
  resolveAiModelProfile,
  resolveContextWindowForModel,
  resolveDefaultModelForProvider,
} from "./model-profiles";
import { createCapabilitySnapshot } from "./capabilities";
import { generateText } from "./generate-text";
import { streamText } from "./stream-text";
import type {
  GenerateTextInput,
  GenerateTextResult,
  StreamTextEvent,
  SupportedAiProvider,
} from "./types";

export interface AiRuntimeFacade {
  createCapabilitySnapshot: typeof createCapabilitySnapshot;
  fetchModelCatalog: (input: {
    apiKey: string;
    baseUrl?: string;
    provider: SupportedAiProvider;
    proxyEnabled?: boolean;
    proxyUrl?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  }) => Promise<AiProviderModelCatalog>;
  generateText: (input: GenerateTextInput) => Promise<GenerateTextResult>;
  listModelProfiles: typeof listAiModelProfiles;
  resolveContextWindow: typeof resolveContextWindowForModel;
  resolveDefaultModel: typeof resolveDefaultModelForProvider;
  resolveModelProfile: typeof resolveAiModelProfile;
  streamText: (input: GenerateTextInput) => AsyncGenerator<StreamTextEvent>;
}

export const aiRuntime: AiRuntimeFacade = {
  createCapabilitySnapshot,
  fetchModelCatalog: fetchAiProviderModelCatalog,
  generateText,
  listModelProfiles: listAiModelProfiles,
  resolveContextWindow: resolveContextWindowForModel,
  resolveDefaultModel: resolveDefaultModelForProvider,
  resolveModelProfile: resolveAiModelProfile,
  streamText,
};
