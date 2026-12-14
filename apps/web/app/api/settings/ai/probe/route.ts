import { NextResponse } from "next/server";

import { aiRuntime } from "@kaminoval/providers";

import { loadEffectiveAiSettings } from "../../../../../lib/effective-ai-settings";
import {
  loadWorkspaceAiSettings,
  resolveWorkspaceAiApiKey,
} from "../../../../../lib/workspace-ai-settings";

const PROBE_TIMEOUT_MS = 15_000;

function createTimeoutSignal() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, PROBE_TIMEOUT_MS);

  return {
    signal: controller.signal,
    clear() {
      clearTimeout(timeoutId);
    },
  };
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const [ai, workspaceAi] = await Promise.all([
    loadEffectiveAiSettings(),
    loadWorkspaceAiSettings(),
  ]);
  const activeApiKey = resolveWorkspaceAiApiKey(workspaceAi) || ai.apiKey;

  if (!activeApiKey) {
    return NextResponse.json(
      {
        error: "Active provider API key is not configured.",
        ok: false,
        provider: ai.provider,
        model: ai.model,
      },
      { status: 400 },
    );
  }

  const timeout = createTimeoutSignal();

  try {
    const result = await aiRuntime.generateText({
      apiKey: activeApiKey,
      baseUrl: ai.baseUrl,
      maxTokens: 12,
      model: ai.model,
      provider: ai.provider,
      proxyEnabled: ai.proxyEnabled,
      proxyUrl: ai.proxyUrl,
      // This endpoint only verifies transport and credentials. Asking the
      // model to think before returning its fixed "OK" response wastes the
      // shared output budget on DeepSeek's Anthropic-compatible endpoint.
      reasoningEffort: "off",
      reasoningProtocol: "none",
      signal: timeout.signal,
      systemPrompt: "You are a health-check endpoint. Reply with exactly: OK",
      temperature: 0,
      timeoutMs: ai.streamIdleTimeoutMs,
      userPrompt: "Return OK.",
    });

    return NextResponse.json({
      latencyMs: Date.now() - startedAt,
      model: result.model,
      ok: true,
      provider: result.provider,
      sample: result.text.slice(0, 24),
      usage: result.usage ?? null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: timeout.signal.aborted
          ? "Provider probe timed out."
          : error instanceof Error
            ? error.message
            : "Provider probe failed.",
        latencyMs: Date.now() - startedAt,
        model: ai.model,
        ok: false,
        provider: ai.provider,
      },
      { status: timeout.signal.aborted ? 408 : 502 },
    );
  } finally {
    timeout.clear();
  }
}
