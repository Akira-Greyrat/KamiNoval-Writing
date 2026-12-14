import { NextResponse } from "next/server";

import { createEmptyProject } from "@kaminoval/domain";
import {
  aiRuntime,
  isSupportedAiProvider,
  type GenerateTextInput,
  type SupportedAiProvider,
} from "@kaminoval/providers";
import { prepareWritingAssistantPrompt } from "@kaminoval/skills";

import { loadEffectiveAiSettings } from "../../../lib/effective-ai-settings";
import {
  buildFirecrawlResultsBlock,
  searchWithFirecrawl,
  shouldUseFirecrawl,
} from "../../../lib/firecrawl";
import { getStorage } from "../../../lib/storage";

interface AssistantPayload {
  assistantModel?: string;
  assistantProvider?: string;
  projectId?: string;
  prompt?: string;
  title?: string;
}

const ASSISTANT_REQUEST_TIMEOUT_MS = 180_000;

function normalizeAssistantProvider(
  value: string | undefined,
): SupportedAiProvider | undefined {
  return value && isSupportedAiProvider(value) ? value : undefined;
}

function systemPrompt() {
  return [
    "You are a creative project copilot inside a desktop novel-writing workspace.",
    "Answer with concrete, concise help that can be used immediately.",
    "Use the supplied project context when available.",
    "Do not explain hidden reasoning.",
    "When generating Chinese content for project records such as characters, writing styles, locations, worldbuilding, timelines, or chapters, use UTF-8 Chinese text: output real Chinese characters directly, not mojibake, Unicode escape sequences, HTML entities, percent-encoded text, or GBK/Latin-1 garbled text.",
  ].join(" ");
}

export async function POST(request: Request) {
  try {

    const payload = (await request.json()) as AssistantPayload;
    const prompt = payload.prompt?.trim() || "";

    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required." },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const aiSettings = await loadEffectiveAiSettings(storage);
    const activeProvider =
      normalizeAssistantProvider(payload.assistantProvider?.trim()) ??
      aiSettings.provider;
    const activeModel = payload.assistantModel?.trim() || aiSettings.model;
    const activeProfile = aiRuntime.resolveModelProfile(
      activeModel,
      activeProvider,
    );

    if (!aiSettings.apiKey) {
      return NextResponse.json(
        {
          error:
            "Please configure the current provider API key in settings first.",
        },
        { status: 400 },
      );
    }

    const loadedProject = payload.projectId?.trim()
      ? await storage.loadProject(payload.projectId.trim())
      : null;
    const project =
      loadedProject ??
      createEmptyProject({
        description: "",
        genre: "",
        name: "Workspace Assistant",
      });
    const prepared = prepareWritingAssistantPrompt({
      attachedCharacters: [],
      chapter: null,
      contextText: "",
      location: null,
      project,
      prompt,
      scene: null,
      skillId: undefined,
      title: payload.title?.trim() || "Workspace Assistant",
    });
    const firecrawlContext = shouldUseFirecrawl({ prompt })
      ? `\n\n${buildFirecrawlResultsBlock(
          await searchWithFirecrawl({
            limit: 5,
            query: prompt,
            signal: request.signal,
          }),
        )}`
      : "";

    const input: GenerateTextInput = {
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      capabilities: activeProfile
        ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
        : undefined,
      maxTokens: Math.min(aiSettings.maxTokens, 900),
      model: activeModel,
      provider: activeProvider,
      proxyEnabled: aiSettings.proxyEnabled,
      proxyUrl: aiSettings.proxyUrl,
      reasoningEffort: aiSettings.reasoningEffort,
      reasoningProtocol: aiSettings.reasoningProtocol,
      signal: request.signal,
      systemPrompt: systemPrompt(),
      temperature: Math.min(aiSettings.temperature, 0.9),
      timeoutMs: Math.max(
        aiSettings.streamIdleTimeoutMs,
        ASSISTANT_REQUEST_TIMEOUT_MS,
      ),
      userPrompt: `${prepared.userPrompt}${firecrawlContext}`,
    };

    const result = await aiRuntime.generateText(input);

    return NextResponse.json({
      capabilities: result.capabilities,
      model: result.model,
      provider: result.provider,
      reply: result.text.trim(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "AI assistant is unavailable.",
      },
      { status: 500 },
    );
  }
}
