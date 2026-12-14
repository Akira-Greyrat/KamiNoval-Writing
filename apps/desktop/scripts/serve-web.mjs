import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

import { findStandaloneServer, hydrateStandaloneRuntime } from "./standalone-runtime.mjs";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = resolve(desktopRoot, "../..");
const webRoot = resolve(workspaceRoot, "apps/web");
const webNextRoot = join(webRoot, ".next");
const webBuildId = join(webNextRoot, "BUILD_ID");
const standaloneRoot = join(webNextRoot, "standalone");
const { candidates: standaloneServerCandidates, serverPath: standaloneServer } = findStandaloneServer(standaloneRoot);

const port = process.env.KAMINOVAL_DESKTOP_PORT || process.env.PORT || "3173";
const configuredHostname = process.env.KAMINOVAL_DESKTOP_HOST?.trim();

if (configuredHostname && configuredHostname !== "127.0.0.1" && configuredHostname !== "localhost") {
  console.error("KamiNoval desktop runtime must bind to the loopback interface.");
  process.exit(1);
}

// Project APIs intentionally do not use a remote multi-tenant authentication
// layer. Never permit an environment override to expose this local sidecar to
// the network.
const hostname = "127.0.0.1";

if (!existsSync(webBuildId)) {
  console.error(
    [
      "KamiNoval web build is missing.",
      "Run `pnpm --filter @kaminoval/web build` before starting the desktop web runtime.",
    ].join("\n"),
  );
  process.exit(1);
}

if (!standaloneServer) {
  console.error("KamiNoval standalone web runtime is missing.");
  console.error("Expected one of:");
  for (const candidate of standaloneServerCandidates) {
    console.error(`- ${candidate}`);
  }
  console.error("");
  console.error("Run `pnpm --filter @kaminoval/web build` after enabling Next standalone output.");
  process.exit(1);
}

const standaloneWebRoot = dirname(standaloneServer);
const webPublic = join(webRoot, "public");

hydrateStandaloneRuntime({ standaloneWebRoot, webNextRoot, webPublic, webRoot, workspaceRoot });

const child = spawn(
  process.execPath,
  [standaloneServer],
  {
    cwd: standaloneWebRoot,
    env: {
      ...process.env,
      HOSTNAME: hostname,
      PORT: port,
    },
    stdio: "inherit",
  },
);

child.on("exit", (code, signal) => {
  if (signal) {
    console.error(`KamiNoval web sidecar stopped by signal ${signal}.`);
    process.exit(1);
  }

  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error(`Failed to start KamiNoval web sidecar: ${error.message}`);
  process.exit(1);
});
