import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { getDataDir } from "./data-dir";

export type LocalAppSettingValue = boolean | number | string;
export type LocalAppSettings = Record<string, LocalAppSettingValue>;

const LOCAL_SETTINGS_FILE = path.join(
  getDataDir(),
  "settings",
  "local-app-settings.json",
);

function sanitizeSettings(input: unknown): LocalAppSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(input).filter((entry): entry is [string, LocalAppSettingValue] => {
      // Retired response-density settings must not reappear from old files or clients.
      if (entry[0] === "conciseResponses" || entry[0] === "tokenEconomyMode") return false;
      const value = entry[1];

      return (
        typeof value === "boolean" ||
        typeof value === "string" ||
        (typeof value === "number" && Number.isFinite(value))
      );
    }),
  );
}

export async function loadLocalAppSettings(): Promise<LocalAppSettings> {
  try {
    const raw = await readFile(LOCAL_SETTINGS_FILE, "utf8");

    return sanitizeSettings(JSON.parse(raw));
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return {};
    }

    throw error;
  }
}

export async function saveLocalAppSettings(
  patch: unknown,
): Promise<LocalAppSettings> {
  const current = await loadLocalAppSettings();
  const next = {
    ...current,
    ...sanitizeSettings(patch),
  };

  await mkdir(path.dirname(LOCAL_SETTINGS_FILE), { recursive: true });
  await writeFile(LOCAL_SETTINGS_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");

  return next;
}
