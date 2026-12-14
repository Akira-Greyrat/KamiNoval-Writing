import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  expectedSidecarAssetsPath,
  expectedSidecarPath,
  SIDECAR_TARGETS,
} from "./sidecar-targets.mjs";
import { findStandaloneServer, hydrateStandaloneRuntime } from "./standalone-runtime.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = resolve(root, "../..");
const webRoot = join(workspaceRoot, "apps", "web");
const webNextRoot = join(webRoot, ".next");
const webPublic = join(webRoot, "public");
const standaloneRoot = join(webRoot, ".next", "standalone");
const launcherSourcePath = join(root, "sidecar", "kaminoval-web-runtime.mjs");
const targetBinaryPath = expectedSidecarPath(root);
const targetAssetsPath = expectedSidecarAssetsPath(root);
// See sidecar-targets.mjs: keep the packaged staging tree short enough for
// NSIS to open every nested Node dependency on Windows.
const targetStandalonePath = join(targetAssetsPath, "s");
const targetLauncherPath = join(targetAssetsPath, "kaminoval-web-runtime.mjs");
const nodeExecutablePath = process.execPath;

function waitForFilesystemRelease(delayMs) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
}

function clearSidecarAssets() {
  try {
    rmSync(targetAssetsPath, {
      force: true,
      maxRetries: 12,
      recursive: true,
      retryDelay: 150,
    });
  } catch (error) {
    // During a Windows Tauri bundle, the freshly compiled executable can keep a
    // transient handle on the prior resource directory. Rename is atomic and
    // lets this release build create a fresh staging tree without touching
    // user data or completed installers.
    if (!(error instanceof Error) || !/EPERM|EBUSY/u.test(error.message)) {
      throw error;
    }

    const staleAssetsPath = `${targetAssetsPath}.stale-${process.pid}`;
    let renameError = error;

    // The Tauri compiler and Windows Defender can both hold a short-lived
    // handle after the initial recursive removal has exhausted its retries.
    // Retrying the atomic rename keeps completed installers and user data
    // untouched while allowing the bundle hook to stage fresh assets.
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      try {
        rmSync(staleAssetsPath, { force: true, maxRetries: 3, recursive: true });
        renameSync(targetAssetsPath, staleAssetsPath);
        console.warn(`Moved locked sidecar staging tree aside: ${staleAssetsPath}`);
        return;
      } catch (nextError) {
        if (!(nextError instanceof Error) || !/EPERM|EBUSY/u.test(nextError.message)) {
          throw nextError;
        }
        renameError = nextError;
        waitForFilesystemRelease(250);
      }
    }

    throw renameError;
  }
}

const { candidates: standaloneServerCandidates, serverPath: standaloneServer } =
  findStandaloneServer(standaloneRoot);

if (!standaloneServer) {
  console.error("Missing Next standalone runtime.");
  console.error("Run `pnpm --filter @kaminoval/web build` before preparing the sidecar.");
  console.error("Expected one of:");
  for (const candidate of standaloneServerCandidates) {
    console.error(`- ${candidate}`);
  }
  process.exit(1);
}

hydrateStandaloneRuntime({
  standaloneWebRoot: dirname(standaloneServer),
  webNextRoot,
  webPublic,
  webRoot,
  workspaceRoot,
});

if (!existsSync(launcherSourcePath) || !statSync(launcherSourcePath).isFile()) {
  console.error(`Missing sidecar launcher: ${launcherSourcePath}`);
  process.exit(1);
}

if (!existsSync(nodeExecutablePath) || !statSync(nodeExecutablePath).isFile()) {
  console.error(`Cannot locate current Node executable: ${nodeExecutablePath}`);
  process.exit(1);
}

mkdirSync(dirname(targetBinaryPath), { recursive: true });
copyFileSync(nodeExecutablePath, targetBinaryPath);

// Windows Defender and Explorer may briefly keep a handle on the previous
// staging tree just after a build.  Node only retries this class of recursive
// removal when maxRetries/retryDelay are supplied explicitly.
clearSidecarAssets();
mkdirSync(targetAssetsPath, { recursive: true });
cpSync(standaloneRoot, targetStandalonePath, { dereference: true, recursive: true });
copyFileSync(launcherSourcePath, targetLauncherPath);

console.info(`Prepared KamiNoval sidecar binary: ${targetBinaryPath}`);
console.info(`Prepared KamiNoval sidecar assets: ${targetAssetsPath}`);
console.info(`Target: ${SIDECAR_TARGETS[0].label}`);
