import type { SupportedAiProvider } from "./types";

export interface AiReasoningProfile {
  defaultEffort: "high" | "max" | "medium" | "off";
  requestProtocol: "anthropic-thinking" | "deepseek-chat-completions" | "none";
  supportedEfforts: Array<"high" | "max" | "medium" | "off">;
}

export interface AiModelProfile {
  contextWindowTokens: number;
  description: string;
  id: string;
  label: string;
  provider: SupportedAiProvider;
  reasoning?: AiReasoningProfile;
  supportsSkillInvocation: boolean;
}

const DEFAULT_CONTEXT_WINDOW_TOKENS = 128_000;

export const WRITING_ASSISTANT_MODEL_PROFILES: readonly AiModelProfile[] = [
  {
    contextWindowTokens: 200_000,
    description: "Balanced drafting and revision model for long-form scene work.",
    id: "claude-sonnet-4-20250514",
    label: "Claude Sonnet 4",
    provider: "anthropic",
    reasoning: {
      defaultEffort: "medium",
      requestProtocol: "anthropic-thinking",
      supportedEfforts: ["off", "medium", "high"],
    },
    supportsSkillInvocation: true,
  },
  {
    contextWindowTokens: 200_000,
    description: "Highest-judgment Claude profile for structural rewrites and difficult scenes.",
    id: "claude-opus-4-20250514",
    label: "Claude Opus 4",
    provider: "anthropic",
    reasoning: {
      defaultEffort: "high",
      requestProtocol: "anthropic-thinking",
      supportedEfforts: ["off", "medium", "high", "max"],
    },
    supportsSkillInvocation: true,
  },
  {
    contextWindowTokens: 200_000,
    description: "Compact Claude profile for quick follow-up, light polishing, and high-frequency turns.",
    id: "claude-3-5-haiku-latest",
    label: "Claude Haiku 3.5",
    provider: "anthropic",
    reasoning: {
      defaultEffort: "off",
      requestProtocol: "anthropic-thinking",
      supportedEfforts: ["off", "medium"],
    },
    supportsSkillInvocation: true,
  },
  {
    contextWindowTokens: 1_000_000,
    description: "Fast DeepSeek profile suited to iterative drafting and outline passes.",
    id: "deepseek-chat",
    label: "DeepSeek Chat",
    provider: "deepseek",
    reasoning: {
      defaultEffort: "high",
      requestProtocol: "deepseek-chat-completions",
      supportedEfforts: ["off", "high", "max"],
    },
    supportsSkillInvocation: true,
  },
  {
    contextWindowTokens: 1_000_000,
    description: "Reasoning-oriented DeepSeek profile for denser planning and analysis turns.",
    id: "deepseek-reasoner",
    label: "DeepSeek Reasoner",
    provider: "deepseek",
    reasoning: {
      defaultEffort: "max",
      requestProtocol: "deepseek-chat-completions",
      supportedEfforts: ["off", "high", "max"],
    },
    supportsSkillInvocation: true,
  },
] as const;

const MODEL_PROFILE_LOOKUP = new Map(
  WRITING_ASSISTANT_MODEL_PROFILES.map((profile) => [profile.id.toLowerCase(), profile] as const),
);

export function listAiModelProfiles(provider?: SupportedAiProvider): AiModelProfile[] {
  return WRITING_ASSISTANT_MODEL_PROFILES.filter(
    (profile) => !provider || profile.provider === provider,
  ).map((profile) => ({ ...profile }));
}

export function resolveAiModelProfile(
  modelId: string | undefined,
  provider?: SupportedAiProvider,
): AiModelProfile | null {
  const normalized = modelId?.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  const profile = MODEL_PROFILE_LOOKUP.get(normalized) ?? null;

  if (!profile) {
    return null;
  }

  if (provider && profile.provider !== provider) {
    return null;
  }

  return { ...profile };
}

export function resolveDefaultModelForProvider(provider: SupportedAiProvider): string {
  return provider === "deepseek" ? "deepseek-chat" : "claude-sonnet-4-20250514";
}

export function resolveContextWindowForModel(
  modelId: string | undefined,
  provider?: SupportedAiProvider,
): number {
  return (
    resolveAiModelProfile(modelId, provider)?.contextWindowTokens ??
    DEFAULT_CONTEXT_WINDOW_TOKENS
  );
}

export function formatContextWindowLabel(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${Math.round(tokens / 100_000) / 10}M`;
  }

  if (tokens >= 1_000) {
    return `${Math.round(tokens / 100) / 10}K`;
  }

  return `${tokens}`;
}
