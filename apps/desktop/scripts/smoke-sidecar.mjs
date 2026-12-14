import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expectedSidecarAssetsPath, expectedSidecarPath } from "./sidecar-targets.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const binaryPath = expectedSidecarPath(root);
const assetsPath = expectedSidecarAssetsPath(root);
const launcherPath = join(assetsPath, "kaminoval-web-runtime.mjs");
const port = process.env.KAMINOVAL_DESKTOP_SMOKE_PORT || "3174";
const url = `http://127.0.0.1:${port}/projects`;
const runtimeHealthUrl = `http://127.0.0.1:${port}/api/runtime/health`;
const workspaceRoot = join(root, "..", "..");
const dataDir = join(workspaceRoot, "data");
const desktopPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
// Release preparation deliberately removes sample project assets. Smoke-test
// an actual resource from the bundled standalone tree instead of inspecting
// the source fixture, which otherwise produces a false 404.
const bundledAssetPath = join(
  assetsPath,
  "s",
  "apps",
  "web",
  "public",
  "kaminoval-icon-64.png",
);
const bundledAssetUrl = `http://127.0.0.1:${port}/kaminoval-icon-64.png`;

assertFile(binaryPath, "sidecar binary");
assertFile(launcherPath, "sidecar launcher");
assertFile(bundledAssetPath, "bundled static asset");

const child = spawn(binaryPath, [launcherPath], {
  cwd: root,
  env: {
    ...process.env,
    KAMINOVAL_WEB_RUNTIME_ASSETS: assetsPath,
    KAMINOVAL_DESKTOP_HOST: "127.0.0.1",
    KAMINOVAL_DESKTOP_PORT: port,
    KAMINOVAL_DESKTOP_APP_VERSION: desktopPackage.version,
    KAMINOVAL_DATA_DIR: dataDir,
    NODE_ENV: "production",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});

let output = "";
child.stdout.on("data", (chunk) => {
  output += chunk.toString();
});
child.stderr.on("data", (chunk) => {
  output += chunk.toString();
});

let exited = false;
child.on("exit", (code, signal) => {
  exited = true;
  output += `\n[sidecar exited code=${code} signal=${signal}]`;
});

try {
  const status = await waitForHttp(url, 30_000);
  console.info(`KamiNoval sidecar smoke passed: ${url} -> ${status}`);

  const runtimeHealthStatus = await waitForHttp(runtimeHealthUrl, 10_000);
  if (runtimeHealthStatus !== 200) {
    throw new Error(`runtime health returned HTTP ${runtimeHealthStatus}`);
  }
  const runtimeHealth = await fetch(runtimeHealthUrl, { cache: "no-store" }).then(
    (response) => response.json(),
  );
  if (
    runtimeHealth.runtime !== "kaminoval-web-runtime" ||
    runtimeHealth.appVersion !== desktopPackage.version
  ) {
    throw new Error("runtime health did not identify the current KamiNoval release");
  }
  console.info(`KamiNoval runtime health smoke passed: ${runtimeHealthUrl}`);

  const assetStatus = await waitForHttp(bundledAssetUrl, 10_000);
  if (assetStatus !== 200) {
    throw new Error(`bundled static asset returned HTTP ${assetStatus}`);
  }
  console.info(`KamiNoval sidecar asset smoke passed: ${bundledAssetUrl} -> ${assetStatus}`);
} catch (error) {
  console.error(`KamiNoval sidecar smoke failed: ${error.message}`);
  if (output.trim()) {
    console.error("");
    console.error(output.trim());
  }
  process.exitCode = 1;
} finally {
  if (!exited) {
    child.kill();
  }
}

function assertFile(filePath, label) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    console.error(`Missing ${label}: ${filePath}`);
    console.error("Run `pnpm --filter @kaminoval/web build` and `pnpm --filter @kaminoval/desktop sidecar:prepare` first.");
    process.exit(1);
  }
}

async function waitForHttp(targetUrl, timeoutMs) {
  const startedAt = Date.now();
  let lastError;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(targetUrl, {
        redirect: "manual",
      });

      if (response.status >= 200 && response.status < 500) {
        return response.status;
      }

      lastError = new Error(`unexpected HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw lastError ?? new Error("timed out waiting for sidecar");
}
