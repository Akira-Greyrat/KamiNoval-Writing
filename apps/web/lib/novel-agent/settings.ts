import type { NovelAgentSettings } from "@kaminoval/domain";

const DEFAULT_NOVEL_AGENT_SETTINGS: NovelAgentSettings = {
  enabled: true,
  automationMode: "confirm-artifacts",
  autoMaintainProject: false,
  maxContextCharacters: 24000,
  defaultOptionCount: 3,
};

function numberInRange(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function normalizeNovelAgentSettings(value: unknown): NovelAgentSettings {
  const input = value && typeof value === "object" && !Array.isArray(value)
    ? value as Partial<NovelAgentSettings>
    : {};

  return {
    enabled: typeof input.enabled === "boolean"
      ? input.enabled
      : DEFAULT_NOVEL_AGENT_SETTINGS.enabled,
    automationMode: input.automationMode === "auto-safe-artifacts"
      ? "auto-safe-artifacts"
      : "confirm-artifacts",
    autoMaintainProject: typeof input.autoMaintainProject === "boolean"
      ? input.autoMaintainProject
      : DEFAULT_NOVEL_AGENT_SETTINGS.autoMaintainProject,
    maxContextCharacters: numberInRange(
      input.maxContextCharacters,
      DEFAULT_NOVEL_AGENT_SETTINGS.maxContextCharacters,
      4000,
      100000,
    ),
    defaultOptionCount: numberInRange(
      input.defaultOptionCount,
      DEFAULT_NOVEL_AGENT_SETTINGS.defaultOptionCount,
      1,
      6,
    ),
  };
}

export function isNovelAgentAutoMaintenanceEnabled(settings: NovelAgentSettings) {
  return settings.enabled &&
    settings.autoMaintainProject &&
    settings.automationMode === "auto-safe-artifacts";
}
