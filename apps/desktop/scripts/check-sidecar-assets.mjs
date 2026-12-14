import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  expectedSidecarAssetsPath,
  expectedSidecarPath,
  SIDECAR_TARGETS,
} from "./sidecar-targets.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const missing = [];

for (const target of SIDECAR_TARGETS) {
  const filePath = expectedSidecarPath(root, target);

  if (!existsSync(filePath)) {
    missing.push(`${target.label}: ${filePath}`);
    continue;
  }

  const stat = statSync(filePath);
  if (!stat.isFile() || stat.size === 0) {
    missing.push(`${target.label}: ${filePath} exists but is empty or not a file`);
  }
}

const assetsPath = expectedSidecarAssetsPath(root);
const launcherPath = join(assetsPath, "kaminoval-web-runtime.mjs");
const standaloneServerCandidates = [
  join(assetsPath, "s", "apps", "web", "server.js"),
  join(assetsPath, "s", "server.js"),
];
const requiredPublicAssets = [
  "kaminoval-icon-64.png",
  "kaminoval-icon-dark-64.png",
];

if (!existsSync(launcherPath) || !statSync(launcherPath).isFile()) {
  missing.push(`Launcher asset: ${launcherPath}`);
}

if (!standaloneServerCandidates.some((candidate) => existsSync(candidate) && statSync(candidate).isFile())) {
  missing.push(`Next standalone server asset: ${standaloneServerCandidates.join(" OR ")}`);
}

const standaloneWebRoot = dirname(
  standaloneServerCandidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile()) ?? standaloneServerCandidates[0],
);

for (const root of new Set([join(assetsPath, "s"), standaloneWebRoot])) {
  if (!existsSync(root)) continue;
  const forbidden = readdirSync(root).filter((name) =>
    /^\.env(?:\.|$)/u.test(name) || ["data", ".local-private", "deploy"].includes(name)
  );
  if (forbidden.length) missing.push(`Private files in release staging: ${forbidden.join(", ")}`);
}
for (const folder of ["project-assets", "fonts"]) {
  if (existsSync(join(standaloneWebRoot, "public", folder))) {
    missing.push(`Private assets in public/${folder}`);
  }
}

for (const fileName of requiredPublicAssets) {
  const assetPath = join(standaloneWebRoot, "public", fileName);
  if (!existsSync(assetPath) || !statSync(assetPath).isFile() || statSync(assetPath).size === 0) {
    missing.push(`Public asset: ${assetPath}`);
  }
}

if (missing.length > 0) {
  console.error("KamiNoval desktop sidecar assets are not ready:");
  for (const item of missing) {
    console.error(`- ${item}`);
  }
  console.error("");
  console.error("Run `pnpm --filter @kaminoval/web build` and then `pnpm --filter @kaminoval/desktop sidecar:prepare`.");
  process.exit(1);
}

console.info("KamiNoval desktop sidecar assets look good.");
