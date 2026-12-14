import { z } from "zod";

export const flavorTagSchema = z.object({
  name: z.string(),
  intensity: z.number().min(0).max(1),
  description: z.string(),
});

export const capabilitySchema = z.object({
  name: z.string(),
  level: z.number().int().min(1).max(10),
  description: z.string(),
  unlocks: z.array(z.string()),
});

export const skillChangeSchema = z.object({
  target: z.string(),
  newLevel: z.number().int(),
  newTags: z.array(z.string()),
});

export const periodSchema = z.object({
  name: z.string(),
  triggerCondition: z.string(),
  triggerAuto: z.boolean(),
  personalityShift: z.string(),
  skillChanges: z.array(skillChangeSchema),
  keyEvents: z.array(z.string()),
  promptModifier: z.string(),
});

export const relationshipSchema = z.object({
  targetId: z.string(),
  type: z.string(),
  intensity: z.number().min(0).max(1),
  history: z.array(z.string()),
});

export const characterSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  narrativeAlias: z.string().optional(),
  identityStatus: z.enum(["concealed", "revealed"]).optional(),
  gender: z.enum(["female", "male"]).optional(),
  imagePath: z.string().optional().default(""),
  appearance: z.string(),
  personality: z.string(),
  backstory: z.string(),
  motivation: z.string(),
  tags: z.array(z.string()).optional().default([]),
  behaviorPatterns: z.array(z.string()).optional().default([]),
  flavorTags: z.array(flavorTagSchema),
  capabilities: z.array(capabilitySchema),
  periods: z.array(periodSchema),
  relationships: z.array(relationshipSchema),
  promptTemplate: z.string().optional(),
});
