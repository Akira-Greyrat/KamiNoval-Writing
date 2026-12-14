import { appendFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

import { getDataDir } from "./data-dir";
import { loadLocalAppSettings } from "./local-app-settings";
import { resolveLocalBooleanSetting } from "./local-settings-defaults";

const LOG_DIRECTORY = path.join(getDataDir(), "logs");
const MAX_LOG_MESSAGE_LENGTH = 2_000;

function getRetentionDays(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return 14;
  }

  return Math.min(90, Math.max(1, Math.round(parsed)));
}

async function pruneRuntimeLogs(retentionDays: number) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1_000;

  try {
    const entries = await readdir(LOG_DIRECTORY, { withFileTypes: true });
    await Promise.all(
      entries
        .filter((entry) => entry.isFile() && /^runtime-\d{4}-\d{2}-\d{2}\.log$/.test(entry.name))
        .map(async (entry) => {
          const timestamp = Date.parse(`${entry.name.slice(8, 18)}T00:00:00.000Z`);

          if (Number.isFinite(timestamp) && timestamp < cutoff) {
            await rm(path.join(LOG_DIRECTORY, entry.name), { force: true });
          }
        }),
    );
  } catch {
    // Logging must never interrupt normal app operations.
  }
}

export async function appendRuntimeLog(input: { event: string; message?: string }) {
  const settings = await loadLocalAppSettings();

  if (!resolveLocalBooleanSetting(settings, "logEnabled")) {
    return { enabled: false };
  }

  const event = input.event.trim().slice(0, 120) || "runtime-event";
  const message = typeof input.message === "string"
    ? input.message.trim().slice(0, MAX_LOG_MESSAGE_LENGTH)
    : undefined;
  const now = new Date();

  await mkdir(LOG_DIRECTORY, { recursive: true });
  await pruneRuntimeLogs(getRetentionDays(settings.logRetentionDays));
  await appendFile(
    path.join(LOG_DIRECTORY, `runtime-${now.toISOString().slice(0, 10)}.log`),
    `${JSON.stringify({ event, message, timestamp: now.toISOString() })}\n`,
    "utf8",
  );

  return { enabled: true };
}
