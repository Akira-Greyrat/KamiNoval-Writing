import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  expectedSidecarAssetsPath,
  expectedSidecarPath,
} from "./sidecar-targets.mjs";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const targetBinaryPath = expectedSidecarPath(desktopRoot);
const targetAssetsPath = expectedSidecarAssetsPath(desktopRoot);
const hasUsableBinary =
  existsSync(targetBinaryPath) &&
  statSync(targetBinaryPath).isFile() &&
  statSync(targetBinaryPath).size > 0;

// Tauri validates every configured resource path while compiling, including
// in development where the packaged standalone runtime is not launched.
mkdirSync(targetAssetsPath, { recursive: true });

if (hasUsableBinary) {
  console.info(`KamiNoval development sidecar carrier is ready: ${targetBinaryPath}`);
  process.exit(0);
}

if (!existsSync(process.execPath) || !statSync(process.execPath).isFile()) {
  console.error(`Cannot locate the active Node executable: ${process.execPath}`);
  process.exit(1);
}

mkdirSync(dirname(targetBinaryPath), { recursive: true });
copyFileSync(process.execPath, targetBinaryPath);

console.info(`Prepared KamiNoval development sidecar carrier: ${targetBinaryPath}`);
