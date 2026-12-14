import { NextResponse } from "next/server";

import { aiRuntime, SUPPORTED_AI_PROVIDERS } from "@kaminoval/providers";

import { loadEffectiveAiSettings } from "../../../../../lib/effective-ai-settings";
import {
  loadWorkspaceAiSettings,
  resolveWorkspaceAiApiKey,
} from "../../../../../lib/workspace-ai-settings";

export async function GET() {
  const [ai, effective] = await Promise.all([
    loadWorkspaceAiSettings(),
    loadEffectiveAiSettings(),
  ]);
  const activeApiKey = resolveWorkspaceAiApiKey(ai);
  const activeModelProfile = aiRuntime.resolveModelProfile(
    effective.model,
    effective.provider,
  );

  return NextResponse.json({
    activeProvider: effective.provider,
    activeModel: effective.model,
    activeModelProfile,
    defaults: {
      chapterTargetWordCount: ai.generationDefaults.chapterTargetWordCount,
      chapterWordCountMinimum: effective.chapterWordCountMinimum,
      chapterWordCountMaximum: effective.chapterWordCountMaximum,
      maxTokens: ai.generationDefaults.maxTokens,
      temperature: ai.generationDefaults.temperature,
    },
    hasActiveApiKey: Boolean(activeApiKey),
    reasoningEffort: effective.reasoningEffort ?? "auto",
    providers: Object.fromEntries(
      SUPPORTED_AI_PROVIDERS.map((provider) => [
        provider,
        { configured: Boolean(ai.providers[provider].apiKey), streaming: true },
      ]),
    ),
    runtimeBoundary: "local-next-sidecar",
    supportedModels: aiRuntime.listModelProfiles(),
    supportedProviders: SUPPORTED_AI_PROVIDERS,
  });
}
