import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";
import { createDefaultWorkspaceAiSettings } from "@kaminoval/domain";
import { PATCH } from "../app/api/settings/ai/route";
import { loadWorkspaceAiSettings, saveWorkspaceAiSettings } from "./workspace-ai-settings";

vi.mock("./workspace-ai-settings", async (importOriginal) => ({
  ...await importOriginal<typeof import("./workspace-ai-settings")>(),
  loadWorkspaceAiSettings: vi.fn(),
  saveWorkspaceAiSettings: vi.fn().mockResolvedValue(undefined),
}));

const webRoot = join(__dirname, "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

describe("AI key rendering boundary", () => {
  it("does not serialize saved provider keys into the settings page", () => {
    const page = source("app/settings/ai/page.tsx");
    const client = source("app/settings/ai/ai-model-settings-client.tsx");
    const writingSettings = source("app/settings/ai/writing-generation-settings.tsx");

    expect(page).toContain("initialHasApiKey");
    expect(page).not.toContain("initialApiKey=");
    expect(page).not.toContain("anthropicApiKey={");
    expect(page).not.toContain("deepseekApiKey={");
    expect(client).toContain("Saved keys are never rendered back");
    expect(writingSettings).not.toContain("anthropicApiKey");
    expect(writingSettings).not.toContain("deepseekApiKey");
  });

  it.each(["", "replacement-test-key"])("preserves other providers' keys when switching with key %j", async (apiKey) => {
    const current = createDefaultWorkspaceAiSettings();
    current.activeProvider = "anthropic";
    current.providers.anthropic.apiKey = "stored-anthropic-test-key";
    current.providers.deepseek.apiKey = "stored-deepseek-test-key";
    vi.mocked(loadWorkspaceAiSettings).mockResolvedValue(current);
    const response = await PATCH(new Request("http://localhost/api/settings/ai", {
      method: "PATCH",
      body: JSON.stringify({ activeProvider: "deepseek", activeModel: "deepseek-chat", apiKey }),
    }));
    expect(response.status).toBe(200);
    const saved = vi.mocked(saveWorkspaceAiSettings).mock.lastCall?.[0];
    expect(saved?.providers.anthropic.apiKey).toBe("stored-anthropic-test-key");
    expect(saved?.providers.deepseek.apiKey).toBe(apiKey || "stored-deepseek-test-key");
    expect(await response.text()).not.toContain("test-key");
  });
});
