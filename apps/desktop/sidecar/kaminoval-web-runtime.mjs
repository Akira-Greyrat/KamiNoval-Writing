import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const launcherDir = dirname(fileURLToPath(import.meta.url));
const assetsRoot = process.env.KAMINOVAL_WEB_RUNTIME_ASSETS
  ? resolve(process.env.KAMINOVAL_WEB_RUNTIME_ASSETS)
  : resolve(decodeURIComponent(launcherDir));

const serverCandidates = [
  join(assetsRoot, "s", "apps", "web", "server.js"),
  join(assetsRoot, "s", "server.js"),
];

const serverPath = serverCandidates.find((candidate) => existsSync(candidate));

if (!serverPath) {
  console.error("KamiNoval web runtime assets are incomplete.");
  console.error("Expected one of:");
  for (const candidate of serverCandidates) {
    console.error(`- ${candidate}`);
  }
  process.exit(1);
}

// Next's standalone server resolves `public` and `.next` from its working
// directory. The Tauri sidecar itself starts from the assets root, so switch
// to the directory containing server.js before loading it.
process.chdir(dirname(serverPath));

// Always resolve bundled skills from this installation, never from the build
// machine's source tree or the user's data directory.
process.env.KAMINOVAL_SKILLS_DIR = join(
  assetsRoot,
  "s",
  "packages",
  "skills",
  "definitions",
);

process.env.NODE_ENV = "production";
process.env.HOSTNAME =
  process.env.KAMINOVAL_DESKTOP_HOST || process.env.HOSTNAME || "127.0.0.1";
process.env.PORT =
  process.env.KAMINOVAL_DESKTOP_PORT || process.env.PORT || "3173";

await import(pathToFileURL(serverPath).href);
