import { describe, expect, it } from "vitest";

import { createDefaultWorkspaceAiSettings } from "@kaminoval/domain";

import { mergeEffectiveAiSettings } from "./effective-ai-settings";

describe("effective AI settings", () => {
  it("does not load obsolete concise or token-economy preferences", () => {
    const effective = mergeEffectiveAiSettings(createDefaultWorkspaceAiSettings(), {
      conciseResponses: true,
      tokenEconomyMode: "concise",
    });
    expect(effective).not.toHaveProperty("conciseResponses");
    expect(effective).not.toHaveProperty("tokenEconomyMode");
  });

  it("removes response-density controls from the settings UI", async () => {
    const { readFile } = await import("node:fs/promises");
    const source = await readFile("apps/web/app/settings/ai/local-settings-client.tsx", "utf8");
    expect(source).not.toContain('id: "conciseResponses"');
    expect(source).not.toContain('id: "tokenEconomyMode"');
  });
  it("combines a workspace key with a local MiniMax Anthropic profile", () => {
    const workspace = createDefaultWorkspaceAiSettings();
    workspace.activeModel = "MiniMax-M2.7";
    workspace.providers.anthropic.apiKey = "secret-value";

    const effective = mergeEffectiveAiSettings(workspace, {
      // Historical local values must no longer override the current provider selector.
      defaultProviderProfile: "deepseek",
      providerBaseUrl: "https://api.minimaxi.com/anthropic",
      providerDefaultModel: "deepseek-chat",
      providerEndpointFormat: "messages",
    });

    expect(effective.provider).toBe("anthropic");
    expect(effective.model).toBe("MiniMax-M2.7");
    expect(effective.apiKey).toBe("secret-value");
    expect(effective.baseUrl).toBe(
      "https://api.minimaxi.com/anthropic/v1/messages",
    );
  });

  it("keeps a custom endpoint unchanged", () => {
    const workspace = createDefaultWorkspaceAiSettings();
    workspace.providers.anthropic.apiKey = "secret-value";

    const effective = mergeEffectiveAiSettings(workspace, {
      providerBaseUrl: "https://gateway.example.test/my-message-endpoint/",
      providerEndpointFormat: "custom_endpoint",
    });

    expect(effective.baseUrl).toBe(
      "https://gateway.example.test/my-message-endpoint",
    );
  });

  it("migrates the legacy Chat Completions format to Anthropic Messages", () => {
    const workspace = createDefaultWorkspaceAiSettings();
    workspace.providers.anthropic.apiKey = "secret-value";

    const effective = mergeEffectiveAiSettings(workspace, {
      providerBaseUrl: "https://api.example.test/v1",
      providerEndpointFormat: "chat_completions",
    });

    expect(effective.provider).toBe("anthropic");
    expect(effective.baseUrl).toBe("https://api.example.test/v1/messages");
  });

  it("keeps an unsaved DeepSeek Anthropic-compatible profile on the Messages endpoint", () => {
    const workspace = createDefaultWorkspaceAiSettings();
    workspace.activeProvider = "deepseek";
    workspace.activeModel = "deepseek-chat";
    workspace.providers.deepseek.apiKey = "secret-value";

    const effective = mergeEffectiveAiSettings(workspace, {
      // The UI renders Messages as the default, even before that default has
      // been explicitly persisted to local settings.
      providerBaseUrl: "https://api.deepseek.com/anthropic",
    });

    expect(effective.baseUrl).toBe(
      "https://api.deepseek.com/anthropic/v1/messages",
    );
  });
});
