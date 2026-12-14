import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { extendPathWithRustToolchain } from "./rust-env.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = dirname(scriptDir);
const workspaceRoot = resolve(desktopRoot, "../..");

function extendPathWithLocalBins(env = process.env) {
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
  const currentPath = env[pathKey] ?? "";
  const currentEntries = new Set(currentPath.split(delimiter).filter(Boolean).map((entry) => resolve(entry).toLowerCase()));
  const additions = [join(desktopRoot, "node_modules", ".bin"), join(workspaceRoot, "node_modules", ".bin")].filter(
    (entry) => existsSync(entry) && !currentEntries.has(resolve(entry).toLowerCase()),
  );

  if (additions.length > 0) {
    env[pathKey] = [...additions, currentPath].filter(Boolean).join(delimiter);
  }
}

extendPathWithLocalBins();
extendPathWithRustToolchain();

const prepareDevSidecar = spawnSync(
  process.execPath,
  ["scripts/prepare-dev-sidecar.mjs"],
  {
    env: process.env,
    stdio: "inherit",
  },
);

if (prepareDevSidecar.status !== 0) {
  process.exit(prepareDevSidecar.status ?? 1);
}

const doctor = spawnSync(process.execPath, ["scripts/doctor.mjs", "--preflight"], {
  env: process.env,
  stdio: "inherit",
});

if (doctor.status !== 0) {
  process.exit(doctor.status ?? 1);
}

const tauriArgs = ["dev", ...process.argv.slice(2)];
const tauri =
  process.platform === "win32"
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", ["tauri", ...tauriArgs].join(" ")], {
        env: process.env,
        stdio: "inherit",
      })
    : spawnSync("tauri", tauriArgs, {
        env: process.env,
        stdio: "inherit",
      });

if (tauri.error) {
  console.error(tauri.error.message);
  process.exit(1);
}

process.exit(tauri.status ?? 1);
