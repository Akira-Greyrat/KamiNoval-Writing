import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";

it("hydrates React server rendering peers into an isolated standalone runtime", async () => {
  const workspaceRoot = resolve(import.meta.dirname, "../../..");
  mkdirSync(join(workspaceRoot, ".tmp"), { recursive: true });
  const fixture = mkdtempSync(join(workspaceRoot, ".tmp/standalone-peers-"));
  try {
    const moduleUrl = pathToFileURL(
      join(workspaceRoot, "apps/desktop/scripts/standalone-runtime.mjs"),
    ).href;
    const { hydrateStandaloneRuntime } = await import(
      /* @vite-ignore */ moduleUrl
    );
    const standaloneWebRoot = join(fixture, "apps/web");
    hydrateStandaloneRuntime({
      standaloneWebRoot,
      webNextRoot: join(fixture, "next"),
      webPublic: join(fixture, "public"),
      webRoot: join(workspaceRoot, "apps/web"),
      workspaceRoot,
    });
    const runtimeRequire = createRequire(join(standaloneWebRoot, "server.js"));
    expect(runtimeRequire.resolve("react-dom/server.browser")).toContain(
      fixture,
    );
    expect(
      typeof runtimeRequire("react-dom/server.browser").renderToReadableStream,
    ).toBe("function");
    expect(runtimeRequire.resolve("react")).toContain(fixture);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}, 30_000);
