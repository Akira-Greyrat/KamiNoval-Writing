export type SkillCategory =
  | "structure"
  | "character"
  | "scene"
  | "analysis"
  | "export";

export interface SkillPreference {
  enabledSkillIds: string[];
  preferredStyle: string;
  preferredModelPresetIds: string[];
  targetPlatformStyle?: string;
}

export interface SkillExecutionRecord {
  id: string;
  skillId: string;
  targetEntityType: string;
  targetEntityId: string;
  provider: string;
  model: string;
  inputSnapshot: Record<string, unknown>;
  outputSnapshot: Record<string, unknown>;
  warnings: string[];
  createdAt: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  category: SkillCategory;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  defaultModelPresetId: string;
  promptTemplateId: string;
  validatorIds: string[];
}

export interface SkillPreset {
  id: string;
  name: string;
  targetGenre: string;
  tonePreferences: string[];
  platformStyle: string;
  enabledSkillIds: string[];
}
