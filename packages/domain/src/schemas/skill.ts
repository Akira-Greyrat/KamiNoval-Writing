import { z } from "zod";

export const skillCategorySchema = z.enum([
  "structure",
  "character",
  "scene",
  "analysis",
  "export",
]);

export const skillPreferenceSchema = z.object({
  enabledSkillIds: z.array(z.string()),
  preferredStyle: z.string(),
  preferredModelPresetIds: z.array(z.string()),
  targetPlatformStyle: z.string().optional(),
});

export const skillExecutionRecordSchema = z.object({
  id: z.string().min(1),
  skillId: z.string(),
  targetEntityType: z.string(),
  targetEntityId: z.string(),
  provider: z.string(),
  model: z.string(),
  inputSnapshot: z.record(z.unknown()),
  outputSnapshot: z.record(z.unknown()),
  warnings: z.array(z.string()),
  createdAt: z.string().datetime(),
});

export const skillDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: skillCategorySchema,
  description: z.string(),
  inputSchema: z.record(z.unknown()),
  outputSchema: z.record(z.unknown()),
  defaultModelPresetId: z.string(),
  promptTemplateId: z.string(),
  validatorIds: z.array(z.string()),
});

export const skillPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  targetGenre: z.string(),
  tonePreferences: z.array(z.string()),
  platformStyle: z.string(),
  enabledSkillIds: z.array(z.string()),
});
