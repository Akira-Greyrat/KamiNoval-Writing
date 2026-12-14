import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { expectedSidecarAssetsPath } from "./sidecar-targets.mjs";
import { findStandaloneServer } from "./standalone-runtime.mjs";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assetsRoot = expectedSidecarAssetsPath(desktopRoot);
const { serverPath } = findStandaloneServer(join(assetsRoot, "s"));

if (!serverPath) {
  console.error("Cannot strip release fixtures because the sidecar standalone server is missing.");
  process.exit(1);
}

// Next can copy local env files into the standalone output even when they
// aren't imported. Only strip generated copies inside the staging tree.
const standalone = join(assetsRoot, "s");
const web = dirname(serverPath);
for (const directory of new Set([standalone, web])) {
  if (!resolve(directory).startsWith(`${resolve(assetsRoot)}${sep}`)) {
    throw new Error("Unexpected standalone directory");
  }
  for (const file of readdirSync(directory, { withFileTypes: true })) {
    if (file.isFile() && /^\.env(?:\.|$)/u.test(file.name)) {
      rmSync(join(directory, file.name));
    }
  }
}

for (const directory of [
  join(standalone, "data"),
  join(standalone, ".local-private"),
  join(standalone, "deploy"),
  join(web, "data"),
  join(web, "public", "project-assets"),
  join(web, "public", "fonts"),
]) {
  const target = resolve(directory);
  if (!target.startsWith(`${resolve(assetsRoot)}${sep}`)) {
    throw new Error(`Refusing to strip data outside release staging: ${target}`);
  }
  if (existsSync(target)) rmSync(target, { force: true, recursive: true });
}

console.info("Removed local configuration, private assets and data from release staging.");
