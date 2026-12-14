import { NextResponse } from "next/server";

import {
  aiRuntime,
  isSupportedAiProvider,
  type SupportedAiProvider,
} from "@kaminoval/providers";

import { loadEffectiveAiSettings } from "../../../../../lib/effective-ai-settings";
import { loadWorkspaceAiSettings } from "../../../../../lib/workspace-ai-settings";

const MODELS_TIMEOUT_MS = 12_000;

function createTimeoutSignal() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, MODELS_TIMEOUT_MS);

  return {
    signal: controller.signal,
    clear() {
      clearTimeout(timeoutId);
    },
  };
}

function parseProvider(
  value: string | null,
  fallback: SupportedAiProvider,
): SupportedAiProvider {
  if (value && isSupportedAiProvider(value)) {
    return value;
  }

  return fallback;
}

export async function GET(request: Request) {
  const [ai, effective] = await Promise.all([
    loadWorkspaceAiSettings(),
    loadEffectiveAiSettings(),
  ]);
  const requestedProvider = parseProvider(
    new URL(request.url).searchParams.get("provider"),
    effective.provider,
  );
  const apiKey =
    requestedProvider === effective.provider
      ? effective.apiKey
      : ai.providers[requestedProvider].apiKey;
  const baseUrl =
    requestedProvider === effective.provider ? effective.baseUrl : undefined;
  const timeout = createTimeoutSignal();

  try {
    const catalog = await aiRuntime.fetchModelCatalog({
      apiKey,
      baseUrl,
      provider: requestedProvider,
      proxyEnabled: effective.proxyEnabled,
      proxyUrl: effective.proxyUrl,
      signal: timeout.signal,
      timeoutMs: effective.streamIdleTimeoutMs,
    });

    return NextResponse.json({
      activeModel: effective.model,
      activeModelProfile: aiRuntime.resolveModelProfile(
        effective.model,
        effective.provider,
      ),
      activeProvider: effective.provider,
      catalog,
      requestedProvider,
    });
  } finally {
    timeout.clear();
  }
}
