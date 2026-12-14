import { z } from "zod";

export const providerNameSchema = z.enum([
  "openai",
  "anthropic",
  "gemini",
  "openrouter",
  "deepseek",
  "moonshot",
  "zhipu",
  "qwen",
  "groq",
  "together",
]);

export const keyStorageStrategySchema = z.enum([
  "system_keychain",
  "local_encrypted",
  "cloud_encrypted",
]);

export const userKeyStatusSchema = z.enum([
  "unknown",
  "valid",
  "invalid",
  "expired",
]);

export const providerConfigSchema = z.object({
  id: z.string().min(1),
  provider: providerNameSchema,
  label: z.string(),
  baseUrl: z.string().url(),
  model: z.string(),
  apiKeyRef: z.string(),
  capabilities: z.array(z.string()),
  priority: z.number().int(),
  enabled: z.boolean(),
});

export const userKeyConfigSchema = z.object({
  id: z.string().min(1),
  provider: providerNameSchema,
  maskedKey: z.string(),
  storageStrategy: keyStorageStrategySchema,
  validatedAt: z.string().datetime(),
  status: userKeyStatusSchema,
});

export const modelPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  taskType: z.string(),
  preferredProviderConfigId: z.string(),
  fallbackProviderConfigIds: z.array(z.string()),
  temperature: z.number(),
  maxTokens: z.number().int().nonnegative(),
});
