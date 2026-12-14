import { describe, expect, it } from "vitest";

import {
  createDefaultWorkspaceAiSettings,
  createEmptyWorkspace,
} from "@kaminoval/domain";

import {
  getWorkspaceAiSettingsOrDefaults,
  loadWorkspaceAiSettings,
  normalizeWorkspaceAiSettingsInput,
  resolveChapterWordCountRange,
  resolveWorkspaceAiApiKey,
  saveWorkspaceAiSettings,
} from "./workspace-ai-settings";

describe("workspace ai settings helpers", () => {
  it("normalizes provider settings input", () => {
    const result = normalizeWorkspaceAiSettingsInput({
      activeProvider: "deepseek",
      activeModel: "deepseek-chat",
      anthropicApiKey: " ant-key ",
      autoUpdateProject: true,
      chapterWordCountMaximum: "4600",
      chapterWordCountMinimum: "3800",
      chapterTargetWordCount: "4200",
      deepseekApiKey: " ds-key ",
      temperature: "0.8",
      maxTokens: "1200",
    });

    expect(result.activeProvider).toBe("deepseek");
    expect(result.providers.anthropic.apiKey).toBe("ant-key");
    expect(result.providers.deepseek.apiKey).toBe("ds-key");
    expect(result.generationDefaults.chapterWordCountMinimum).toBe(3800);
    expect(result.generationDefaults.chapterWordCountMaximum).toBe(4600);
    expect(result.generationDefaults.chapterTargetWordCount).toBe(4200);
    expect(result.generationDefaults.temperature).toBe(0.8);
    expect(result.generationDefaults.maxTokens).toBe(1200);
    expect(result.generationDefaults.autoUpdateProject).toBe(true);
  });

  it("throws when active provider key is missing", () => {
    expect(() =>
      normalizeWorkspaceAiSettingsInput({
        activeProvider: "anthropic",
        activeModel: "claude-sonnet-4-20250514",
        anthropicApiKey: " ",
        autoUpdateProject: false,
        chapterWordCountMaximum: "3300",
        chapterWordCountMinimum: "2700",
        chapterTargetWordCount: "3000",
        deepseekApiKey: "",
        temperature: "0.7",
        maxTokens: "800",
      }),
    ).toThrowError("Active provider API key is required.");
  });

  it("rejects an inverted chapter word count range", () => {
    expect(() =>
      normalizeWorkspaceAiSettingsInput({
        activeProvider: "anthropic",
        activeModel: "claude-sonnet-4-20250514",
        anthropicApiKey: "ant-key",
        autoUpdateProject: false,
        chapterWordCountMaximum: "2400",
        chapterWordCountMinimum: "2800",
        chapterTargetWordCount: "2600",
        deepseekApiKey: "",
        temperature: "0.7",
        maxTokens: "800",
      }),
    ).toThrowError(
      "Chapter word count minimum must be smaller than the maximum.",
    );
  });

  it("derives a range for legacy single-target workspaces", () => {
    expect(
      resolveChapterWordCountRange({ chapterTargetWordCount: 2500 }),
    ).toEqual({
      minimum: 2250,
      maximum: 2750,
    });
  });

  it("resolves the active provider API key", () => {
    expect(
      resolveWorkspaceAiApiKey({
        activeProvider: "deepseek",
        activeModel: "deepseek-chat",
        generationDefaults: {
          chapterWordCountMinimum: 2700,
          chapterWordCountMaximum: 3300,
          chapterTargetWordCount: 3000,
          temperature: 0.7,
          maxTokens: 800,
        },
        providers: {
          anthropic: { apiKey: "ant-key" },
          deepseek: { apiKey: "ds-key" },
          openai: { apiKey: "" },
          qwen: { apiKey: "" },
          zhipu: { apiKey: "" },
          moonshot: { apiKey: "" },
          doubao: { apiKey: "" },
          siliconflow: { apiKey: "" },
        },
      }),
    ).toBe("ds-key");
  });

  it("returns defaults when the workspace is missing ai settings", () => {
    expect(getWorkspaceAiSettingsOrDefaults(null)).toEqual(
      createDefaultWorkspaceAiSettings(),
    );
  });

  it("creates a workspace settings object that can be saved", async () => {
    const result = normalizeWorkspaceAiSettingsInput({
      activeProvider: "anthropic",
      activeModel: "claude-sonnet-4-20250514",
      anthropicApiKey: "sk-ant-live",
      autoUpdateProject: false,
      chapterWordCountMaximum: "4000",
      chapterWordCountMinimum: "3000",
      chapterTargetWordCount: "3500",
      deepseekApiKey: "",
      temperature: "0.6",
      maxTokens: "900",
    });

    expect(result.providers.anthropic.apiKey).toBe("sk-ant-live");

    const storage = createInMemoryWorkspaceStorage();
    const savedWorkspace = await saveWorkspaceAiSettings(result, storage);

    expect(savedWorkspace.ai).toEqual(result);
    expect(storage.savedWorkspace?.ai.providers.anthropic.apiKey).toBe(
      "sk-ant-live",
    );
  });

  it("uses one configured profile across workspaces and synchronizes it on save", async () => {
    const shared = createEmptyWorkspace({ id: "workspace-shared" });
    shared.ai.providers.anthropic.apiKey = "shared-key";
    const empty = createEmptyWorkspace({ id: "workspace-empty" });
    const storage = createInMemoryWorkspaceStorage(
      [shared, empty],
      "workspace-empty",
    );

    expect(await loadWorkspaceAiSettings(storage)).toEqual(shared.ai);

    const next = { ...shared.ai, activeModel: "shared-model" };
    await saveWorkspaceAiSettings(next, storage);

    expect(storage.workspaces.map((workspace) => workspace.ai)).toEqual([
      next,
      next,
    ]);
  });
});

function createInMemoryWorkspaceStorage(
  initialWorkspaces: Array<ReturnType<typeof createEmptyWorkspace>> = [],
  activeWorkspaceId = initialWorkspaces[0]?.id,
) {
  const state: {
    activeWorkspaceId?: string;
    workspaces: Array<ReturnType<typeof createEmptyWorkspace>>;
  } = {
    activeWorkspaceId,
    workspaces: initialWorkspaces,
  };

  return {
    get savedWorkspace() {
      return (
        state.workspaces.find(
          (workspace) => workspace.id === state.activeWorkspaceId,
        ) ?? null
      );
    },
    get workspaces() {
      return state.workspaces;
    },
    async loadWorkspaceConfig() {
      return (
        state.workspaces.find(
          (workspace) => workspace.id === state.activeWorkspaceId,
        ) ?? null
      );
    },
    async listWorkspaceConfigs() {
      return state.workspaces;
    },
    async saveWorkspaceConfig(
      workspace: ReturnType<typeof createEmptyWorkspace>,
    ) {
      const index = state.workspaces.findIndex(
        (entry) => entry.id === workspace.id,
      );
      if (index >= 0) state.workspaces[index] = workspace;
      else {
        state.workspaces.push(workspace);
        state.activeWorkspaceId ??= workspace.id;
      }
    },
  };
}
