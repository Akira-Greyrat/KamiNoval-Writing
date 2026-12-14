import type { WorkspaceStorage } from "@kaminoval/storage";
import {
  isDeepSeekAnthropicCompatibleUrl,
  resolveAnthropicMessagesUrl,
} from "@kaminoval/providers";
import type { WorkspaceAiSettings } from "@kaminoval/domain";

import {
  resolveAiModelProfile,
  resolveContextWindowForModel,
} from "./ai/model-profiles";
import type { SupportedAiProvider } from "./ai/types";
import {
  loadLocalAppSettings,
  type LocalAppSettings,
} from "./local-app-settings";
import {
  loadWorkspaceAiSettings,
  resolveChapterWordCountRange,
} from "./workspace-ai-settings";

export interface EffectiveAiSettings {
  apiKey: string;
  autoUpdateProject: boolean;
  baseUrl?: string;
  chapterWordCountMaximum: number;
  chapterWordCountMinimum: number;
  chapterTargetWordCount: number;
  contextWindowTokens: number;
  maxTokens: number;
  model: string;
  provider: SupportedAiProvider;
  proxyEnabled: boolean;
  proxyUrl?: string;
  reasoningEffort?: string;
  reasoningProtocol?: string;
  streamIdleTimeoutMs: number;
  temperature: number;
}

function normalizeEndpointFormat(
  provider: SupportedAiProvider,
  value: unknown,
): "chat_completions" | "custom_endpoint" | "messages" {
  if (provider === "anthropic") {
    return value === "custom_endpoint" ? "custom_endpoint" : "messages";
  }

  return value === "messages" ||
    value === "custom_endpoint" ||
    value === "chat_completions"
    ? value
    : "chat_completions";
}

function normalizeBaseUrl(
  provider: SupportedAiProvider,
  value: unknown,
  endpointFormat: "chat_completions" | "custom_endpoint" | "messages",
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim().replace(/\/+$/u, "");

  if (!trimmed) {
    return undefined;
  }

  if (endpointFormat === "custom_endpoint") {
    return trimmed;
  }

  // DeepSeek's Anthropic-compatible endpoint must always remain on the
  // Messages transport. Older local settings have no persisted endpoint
  // format, which otherwise defaults DeepSeek to Chat Completions and turns
  // `/anthropic` into the invalid `/anthropic/chat/completions`.
  if (
    endpointFormat === "messages" ||
    (provider === "deepseek" && isDeepSeekAnthropicCompatibleUrl(trimmed))
  ) {
    return resolveAnthropicMessagesUrl(trimmed);
  }

  if (provider === "deepseek" || endpointFormat === "chat_completions") {
    return trimmed.endsWith("/chat/completions")
      ? trimmed
      : `${trimmed}/chat/completions`;
  }

  return trimmed.endsWith("/messages") ? trimmed : `${trimmed}/messages`;
}

function normalizeBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

function normalizeString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function loadEffectiveAiSettings(
  storage?: WorkspaceStorage,
): Promise<EffectiveAiSettings> {
  const [workspaceSettings, localSettings] = await Promise.all([
    loadWorkspaceAiSettings(storage),
    loadLocalAppSettings(),
  ]);
  return mergeEffectiveAiSettings(workspaceSettings, localSettings);
}

export function mergeEffectiveAiSettings(
  workspaceSettings: WorkspaceAiSettings,
  localSettings: LocalAppSettings,
): EffectiveAiSettings {
  // 供应商、模型和 API Key 由同一份工作区配置保存，避免本地旧配置
  // 覆盖设置页中刚刚选择的供应商，导致“显示已保存、实际未生效”。
  const provider = workspaceSettings.activeProvider;
  const model = workspaceSettings.activeModel;
  const modelProfile = resolveAiModelProfile(model, provider);
  const endpointFormat = normalizeEndpointFormat(
    provider,
    localSettings.providerEndpointFormat,
  );
  const chapterWordCountRange = resolveChapterWordCountRange(
    workspaceSettings.generationDefaults,
  );
  const contextWindowTokens = normalizeNumber(
    localSettings.modelProfileContextWindow,
    resolveContextWindowForModel(model, provider),
    4_096,
    2_000_000,
  );

  return {
    apiKey: workspaceSettings.providers[provider].apiKey,
    autoUpdateProject:
      workspaceSettings.generationDefaults.autoUpdateProject === true,
    baseUrl: normalizeBaseUrl(
      provider,
      localSettings.providerBaseUrl,
      endpointFormat,
    ),
    chapterWordCountMinimum: chapterWordCountRange.minimum,
    chapterWordCountMaximum: chapterWordCountRange.maximum,
    chapterTargetWordCount: Math.round(
      (chapterWordCountRange.minimum + chapterWordCountRange.maximum) / 2,
    ),
    contextWindowTokens,
    maxTokens: workspaceSettings.generationDefaults.maxTokens,
    model,
    provider,
    proxyEnabled: normalizeBoolean(localSettings.providerProxyEnabled, false),
    proxyUrl: normalizeString(localSettings.providerProxyUrl),
    reasoningEffort:
      normalizeString(localSettings.modelProfileReasoningEffort) ??
      modelProfile?.reasoning?.defaultEffort,
    reasoningProtocol:
      normalizeString(localSettings.modelProfileReasoningProtocol) ??
      modelProfile?.reasoning?.requestProtocol,
    streamIdleTimeoutMs: normalizeNumber(
      localSettings.streamIdleTimeoutMs,
      60_000,
      5_000,
      300_000,
    ),
    temperature: workspaceSettings.generationDefaults.temperature,
  };
}
