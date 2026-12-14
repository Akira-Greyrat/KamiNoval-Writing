import type { ModelPreset, ProviderConfig, UserKeyConfig } from "./provider";
import type { SkillDefinition, SkillPreset } from "./skill";

/** The local installation always starts with one durable workspace. Projects
 * store this id instead of relying on where they happen to be rendered. */
export const DEFAULT_WORKSPACE_ID = "workspace_default";
export const DEFAULT_WORKSPACE_NAME = "kami_workspace";

/**
 * Built-in providers intentionally stay explicit.  A saved workspace can
 * therefore keep a separate credential for every provider, rather than
 * treating a provider switch as a replacement of the previous API key.
 */
export type WorkspaceAiProvider =
  | "anthropic"
  | "deepseek"
  | "openai"
  | "qwen"
  | "zhipu"
  | "moonshot"
  | "doubao"
  | "siliconflow";

export interface WorkspaceAiProviderCredential {
  apiKey: string;
}

export interface WorkspaceAiGenerationDefaults {
  /**
   * Whether the writing assistant may apply verified artifact patches and
   * complete chapter bodies to the current project without a second click.
   * Kept optional for workspaces created before this preference existed.
   */
  autoUpdateProject?: boolean;
  /** Preferred lower bound for a generated chapter's manuscript prose. */
  chapterWordCountMinimum?: number;
  /** Preferred upper bound for a generated chapter's manuscript prose. */
  chapterWordCountMaximum?: number;
  /** @deprecated Kept to read workspaces created before chapter ranges existed. */
  chapterTargetWordCount: number;
  temperature: number;
  maxTokens: number;
}

export interface WorkspaceAiSettings {
  activeProvider: WorkspaceAiProvider;
  activeModel: string;
  generationDefaults: WorkspaceAiGenerationDefaults;
  providers: Record<WorkspaceAiProvider, WorkspaceAiProviderCredential>;
}

export interface WorkspaceConfig {
  id: string;
  name: string;
  /** Absolute folder chosen by the user. Projects are stored in `<directoryPath>/projects`. */
  directoryPath: string;
  providerConfigs: ProviderConfig[];
  userKeyConfigs: UserKeyConfig[];
  modelPresets: ModelPreset[];
  skillDefinitions: SkillDefinition[];
  skillPresets: SkillPreset[];
  ai: WorkspaceAiSettings;
}

/**
 * The workspace file is a small registry rather than a single mutable
 * workspace.  Projects continue to own their `workspaceId`, which makes
 * moving a project between workspaces a metadata-only operation.
 */
export interface WorkspaceRegistry {
  activeWorkspaceId: string;
  workspaces: WorkspaceConfig[];
}
