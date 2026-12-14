import { NextResponse } from "next/server";

import {
  loadWorkspaceAiSettings,
  normalizeWorkspaceAiSettingsInput,
  resolveChapterWordCountRange,
  saveWorkspaceAiSettings,
} from "../../../../lib/workspace-ai-settings";
import { isSupportedAiProvider } from "@kaminoval/providers";

function stringValue(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

function nonEmptyStringValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const current = await loadWorkspaceAiSettings();
    const currentChapterWordCountRange = resolveChapterWordCountRange(
      current.generationDefaults,
    );
    // A saved credential is deliberately never sent back to the settings UI.
    // An empty field means "keep the stored key"; a non-empty value replaces it.
    const activeProviderValue = stringValue(
      body.activeProvider,
      current.activeProvider,
    );
    const activeProvider = isSupportedAiProvider(activeProviderValue)
      ? activeProviderValue
      : current.activeProvider;
    // Only replace the selected provider's credential.  Switching providers
    // must never erase the key that belongs to the provider the user used
    // previously.
    const submittedApiKey =
      nonEmptyStringValue(body.apiKey) ||
      nonEmptyStringValue(body.anthropicApiKey) ||
      nonEmptyStringValue(body.deepseekApiKey);
    const providerApiKeys = Object.fromEntries(
      Object.entries(current.providers).map(([provider, credential]) => [
        provider,
        provider === activeProvider && submittedApiKey
          ? submittedApiKey
          : credential.apiKey,
      ]),
    );
    const settings = normalizeWorkspaceAiSettingsInput({
      activeModel: stringValue(body.activeModel, current.activeModel),
      activeProvider,
      providerApiKeys,
      autoUpdateProject: booleanValue(
        body.autoUpdateProject,
        current.generationDefaults.autoUpdateProject === true,
      ),
      chapterWordCountMinimum: stringValue(
        body.chapterWordCountMinimum,
        String(currentChapterWordCountRange.minimum),
      ),
      chapterWordCountMaximum: stringValue(
        body.chapterWordCountMaximum,
        String(currentChapterWordCountRange.maximum),
      ),
      chapterTargetWordCount: stringValue(
        body.chapterTargetWordCount,
        String(current.generationDefaults.chapterTargetWordCount),
      ),
      maxTokens: stringValue(
        body.maxTokens,
        String(current.generationDefaults.maxTokens),
      ),
      temperature: stringValue(
        body.temperature,
        String(current.generationDefaults.temperature),
      ),
    });

    await saveWorkspaceAiSettings(settings);

    return NextResponse.json({
      activeModel: settings.activeModel,
      activeProvider: settings.activeProvider,
      saved: true,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "保存供应商设置失败。",
      },
      { status: 400 },
    );
  }
}
