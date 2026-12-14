import {
  createDefaultWorkspaceAiSettings,
  createEmptyWorkspace,
  type WorkspaceAiProvider,
  type WorkspaceAiSettings,
  type WorkspaceConfig,
} from "@kaminoval/domain";
import type { WorkspaceStorage } from "@kaminoval/storage";

type WorkspaceSettingsStorage = WorkspaceStorage & {
  listWorkspaceConfigs?: () => Promise<WorkspaceConfig[]>;
};

export interface WorkspaceAiSettingsInput {
  activeProvider: string;
  activeModel: string;
  anthropicApiKey?: string;
  autoUpdateProject: boolean;
  chapterWordCountMaximum: string;
  chapterWordCountMinimum: string;
  chapterTargetWordCount: string;
  deepseekApiKey?: string;
  /** Provider keyed credentials are the current transport.  The two legacy
   * fields above remain readable so existing API callers and workspace tests
   * keep working during the migration. */
  providerApiKeys?: Partial<Record<WorkspaceAiProvider, string>>;
  temperature: string;
  maxTokens: string;
}

const CHAPTER_TARGET_WORD_COUNT_MIN = 500;
const CHAPTER_TARGET_WORD_COUNT_MAX = 30_000;
const TEMPERATURE_MIN = 0;
const TEMPERATURE_MAX = 2;
const MAX_TOKENS_MIN = 1;
const MAX_TOKENS_MAX = 32_000;

function parseWorkspaceAiProvider(value: string): WorkspaceAiProvider {
  if (
    value === "anthropic" ||
    value === "deepseek" ||
    value === "openai" ||
    value === "qwen" ||
    value === "zhipu" ||
    value === "moonshot" ||
    value === "doubao" ||
    value === "siliconflow"
  ) {
    return value;
  }

  throw new Error("Unsupported AI provider.");
}

function parseTemperature(value: string): number {
  const parsed = Number(value.trim());

  if (!Number.isFinite(parsed)) {
    throw new Error("Temperature must be a valid number.");
  }

  if (parsed < TEMPERATURE_MIN || parsed > TEMPERATURE_MAX) {
    throw new Error("Temperature must be between 0 and 2.");
  }

  return parsed;
}

function parseMaxTokens(value: string): number {
  const parsed = Number(value.trim());

  if (!Number.isInteger(parsed)) {
    throw new Error("Max tokens must be a whole number.");
  }

  if (parsed < MAX_TOKENS_MIN || parsed > MAX_TOKENS_MAX) {
    throw new Error("Max tokens must be between 1 and 32000.");
  }

  return parsed;
}

function parseChapterTargetWordCount(value: string): number {
  const parsed = Number(value.trim());

  if (!Number.isInteger(parsed)) {
    throw new Error("Chapter target word count must be a whole number.");
  }

  if (
    parsed < CHAPTER_TARGET_WORD_COUNT_MIN ||
    parsed > CHAPTER_TARGET_WORD_COUNT_MAX
  ) {
    throw new Error("Chapter target word count must be between 500 and 30000.");
  }

  return parsed;
}

export interface ChapterWordCountRange {
  maximum: number;
  minimum: number;
}

function isValidChapterWordCount(value: number | undefined): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= CHAPTER_TARGET_WORD_COUNT_MIN &&
    value <= CHAPTER_TARGET_WORD_COUNT_MAX
  );
}

/**
 * Old workspaces only have a single target. Keep them usable by deriving the
 * former ±10% window until their next save writes an explicit range.
 */
export function resolveChapterWordCountRange(input: {
  chapterTargetWordCount: number;
  chapterWordCountMaximum?: number;
  chapterWordCountMinimum?: number;
}): ChapterWordCountRange {
  const legacyTarget = Math.min(
    CHAPTER_TARGET_WORD_COUNT_MAX,
    Math.max(CHAPTER_TARGET_WORD_COUNT_MIN, input.chapterTargetWordCount),
  );
  const minimum = isValidChapterWordCount(input.chapterWordCountMinimum)
    ? input.chapterWordCountMinimum
    : Math.max(CHAPTER_TARGET_WORD_COUNT_MIN, Math.round(legacyTarget * 0.9));
  const maximum = isValidChapterWordCount(input.chapterWordCountMaximum)
    ? input.chapterWordCountMaximum
    : Math.min(CHAPTER_TARGET_WORD_COUNT_MAX, Math.round(legacyTarget * 1.1));

  if (minimum < maximum) {
    return { minimum, maximum };
  }

  return {
    minimum: Math.max(
      CHAPTER_TARGET_WORD_COUNT_MIN,
      Math.round(legacyTarget * 0.9),
    ),
    maximum: Math.min(
      CHAPTER_TARGET_WORD_COUNT_MAX,
      Math.round(legacyTarget * 1.1),
    ),
  };
}

function parseChapterWordCountRange(
  input: Pick<
    WorkspaceAiSettingsInput,
    "chapterWordCountMaximum" | "chapterWordCountMinimum"
  >,
): ChapterWordCountRange {
  const minimum = parseChapterTargetWordCount(input.chapterWordCountMinimum);
  const maximum = parseChapterTargetWordCount(input.chapterWordCountMaximum);

  if (minimum >= maximum) {
    throw new Error(
      "Chapter word count minimum must be smaller than the maximum.",
    );
  }

  return { minimum, maximum };
}

export function normalizeWorkspaceAiSettingsInput(
  input: WorkspaceAiSettingsInput,
): WorkspaceAiSettings {
  const activeProvider = parseWorkspaceAiProvider(input.activeProvider.trim());
  const activeModel = input.activeModel.trim();
  const providerApiKeys = input.providerApiKeys ?? {};
  const apiKeyFor = (provider: WorkspaceAiProvider, legacyValue?: string) =>
    (providerApiKeys[provider] ?? legacyValue ?? "").trim();
  const chapterWordCountRange = parseChapterWordCountRange(input);
  const temperature = parseTemperature(input.temperature);
  const maxTokens = parseMaxTokens(input.maxTokens);

  if (!activeModel) {
    throw new Error("Active model is required.");
  }

  const settings: WorkspaceAiSettings = {
    activeProvider,
    activeModel,
    generationDefaults: {
      autoUpdateProject: input.autoUpdateProject === true,
      chapterWordCountMinimum: chapterWordCountRange.minimum,
      chapterWordCountMaximum: chapterWordCountRange.maximum,
      // Retain a midpoint for old workspace readers while all current writing
      // flows use the explicit range above.
      chapterTargetWordCount: Math.round(
        (chapterWordCountRange.minimum + chapterWordCountRange.maximum) / 2,
      ),
      temperature,
      maxTokens,
    },
    providers: {
      anthropic: {
        apiKey: apiKeyFor("anthropic", input.anthropicApiKey),
      },
      deepseek: {
        apiKey: apiKeyFor("deepseek", input.deepseekApiKey),
      },
      openai: {
        apiKey: apiKeyFor("openai"),
      },
      qwen: {
        apiKey: apiKeyFor("qwen"),
      },
      zhipu: {
        apiKey: apiKeyFor("zhipu"),
      },
      moonshot: {
        apiKey: apiKeyFor("moonshot"),
      },
      doubao: {
        apiKey: apiKeyFor("doubao"),
      },
      siliconflow: {
        apiKey: apiKeyFor("siliconflow"),
      },
    },
  };

  if (!resolveWorkspaceAiApiKey(settings)) {
    throw new Error("Active provider API key is required.");
  }

  return settings;
}

export function resolveWorkspaceAiApiKey(
  settings: WorkspaceAiSettings,
): string {
  return settings.providers[settings.activeProvider].apiKey;
}

export function getWorkspaceAiSettingsOrDefaults(
  workspace: WorkspaceConfig | null | undefined,
): WorkspaceAiSettings {
  return workspace?.ai ?? createDefaultWorkspaceAiSettings();
}

async function getDefaultWorkspaceStorage(): Promise<WorkspaceStorage> {
  const { getStorage } = await import("./storage");

  return getStorage();
}

function usesSharedWorkspaceSettings(
  storage: WorkspaceStorage,
): storage is WorkspaceSettingsStorage &
  Required<Pick<WorkspaceSettingsStorage, "listWorkspaceConfigs">> {
  return (
    typeof (storage as WorkspaceSettingsStorage).listWorkspaceConfigs ===
    "function"
  );
}

function sharedSettings(
  workspaces: readonly WorkspaceConfig[],
  fallback: WorkspaceConfig | null,
) {
  // Existing installations may have different workspace settings. Prefer the
  // first fully configured profile as the one-time migration source; future
  // saves write this same profile back to every workspace.
  const configured = workspaces.find((workspace) =>
    Boolean(resolveWorkspaceAiApiKey(workspace.ai)),
  );
  return getWorkspaceAiSettingsOrDefaults(
    configured ?? workspaces[0] ?? fallback,
  );
}

export async function loadWorkspaceAiSettings(
  storage?: WorkspaceStorage,
): Promise<WorkspaceAiSettings> {
  const resolvedStorage = storage ?? (await getDefaultWorkspaceStorage());
  const workspace = await resolvedStorage.loadWorkspaceConfig();

  if (!usesSharedWorkspaceSettings(resolvedStorage)) {
    return getWorkspaceAiSettingsOrDefaults(workspace);
  }

  return sharedSettings(
    await resolvedStorage.listWorkspaceConfigs(),
    workspace,
  );
}

export async function saveWorkspaceAiSettings(
  settings: WorkspaceAiSettings,
  storage?: WorkspaceStorage,
): Promise<WorkspaceConfig> {
  const resolvedStorage = storage ?? (await getDefaultWorkspaceStorage());
  const workspace =
    (await resolvedStorage.loadWorkspaceConfig()) ?? createEmptyWorkspace();

  const workspaces = usesSharedWorkspaceSettings(resolvedStorage)
    ? await resolvedStorage.listWorkspaceConfigs()
    : [];
  const targets = workspaces.length > 0 ? workspaces : [workspace];
  const nextWorkspaces = targets.map((entry) => ({ ...entry, ai: settings }));

  await Promise.all(
    nextWorkspaces.map((entry) => resolvedStorage.saveWorkspaceConfig(entry)),
  );

  return (
    nextWorkspaces.find((entry) => entry.id === workspace.id) ??
    nextWorkspaces[0]!
  );
}
