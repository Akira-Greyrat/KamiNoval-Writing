import { z } from "zod";

import {
  modelPresetSchema,
  providerConfigSchema,
  userKeyConfigSchema,
} from "./provider";
import { skillDefinitionSchema, skillPresetSchema } from "./skill";
import {
  DEFAULT_WORKSPACE_ID,
  DEFAULT_WORKSPACE_NAME,
} from "../models/workspace";

export const workspaceAiProviderSchema = z.enum([
  "anthropic",
  "deepseek",
  "openai",
  "qwen",
  "zhipu",
  "moonshot",
  "doubao",
  "siliconflow",
]);

export const workspaceAiProviderCredentialSchema = z.object({
  apiKey: z.string(),
});

export const workspaceAiGenerationDefaultsSchema = z.object({
  autoUpdateProject: z.boolean().default(false),
  chapterWordCountMinimum: z.number().int().min(500).max(30_000).optional(),
  chapterWordCountMaximum: z.number().int().min(500).max(30_000).optional(),
  chapterTargetWordCount: z.number().int().min(500).max(30_000).default(3000),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().positive().max(32_000),
});

export const workspaceAiSettingsSchema = z.object({
  activeProvider: workspaceAiProviderSchema,
  activeModel: z.string().min(1),
  generationDefaults: workspaceAiGenerationDefaultsSchema,
  providers: z.object({
    // Defaults make workspace files written before a provider was introduced
    // forward-compatible on their next read.
    anthropic: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    deepseek: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    openai: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    qwen: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    zhipu: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    moonshot: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    doubao: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
    siliconflow: workspaceAiProviderCredentialSchema.default({ apiKey: "" }),
  }),
});

export const workspaceConfigSchema = z.object({
  id: z.string().min(1).default(DEFAULT_WORKSPACE_ID),
  name: z.string().min(1).default(DEFAULT_WORKSPACE_NAME),
  directoryPath: z.string().default(""),
  providerConfigs: z.array(providerConfigSchema),
  userKeyConfigs: z.array(userKeyConfigSchema),
  modelPresets: z.array(modelPresetSchema),
  skillDefinitions: z.array(skillDefinitionSchema),
  skillPresets: z.array(skillPresetSchema),
  ai: workspaceAiSettingsSchema,
});

export const workspaceRegistrySchema = z.object({
  activeWorkspaceId: z.string().min(1).default(DEFAULT_WORKSPACE_ID),
  workspaces: z.array(workspaceConfigSchema).min(1),
});
