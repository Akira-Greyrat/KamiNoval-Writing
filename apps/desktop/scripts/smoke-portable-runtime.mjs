import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Use a relocated bundle, fresh data and a local mock model.
const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = resolve(desktopRoot, "../..");
const standaloneSource = resolve(
  process.argv[2] || join(desktopRoot, "src-tauri/binaries/r/s"),
);
mkdirSync(join(workspaceRoot, ".tmp"), { recursive: true });
const fixture = mkdtempSync(join(workspaceRoot, ".tmp/portable-runtime-"));
const assets = join(fixture, "installed resources");
const marker = "portable installation AI request succeeded";
let child;
let output = "";
let providerRequests = 0;
const mock = createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");
  if (request.url === "/v1/chat/completions") {
    for await (const _ of request) {
      /* drain the request */
    }
    providerRequests++;
    response.end(
      JSON.stringify({ choices: [{ message: { content: marker } }] }),
    );
  } else {
    response.statusCode = 404;
    response.end(JSON.stringify({ error: "unknown smoke endpoint" }));
  }
});

try {
  assert(
    !existsSync(join(standaloneSource, "data")),
    "Runtime bundle must not contain the development data directory",
  );
  assert(
    !existsSync(join(standaloneSource, ".tmp")),
    "Runtime bundle must not contain development temporary files",
  );
  cpSync(standaloneSource, join(assets, "s"), {
    recursive: true,
    dereference: true,
  });
  cpSync(
    join(desktopRoot, "sidecar/kaminoval-web-runtime.mjs"),
    join(assets, "kaminoval-web-runtime.mjs"),
  );
  for (const file of javascriptFiles(
    join(assets, "s/apps/web/.next/server/chunks"),
  )) {
    assert(
      !/file:\/\/\/[^"\n]*\/packages\/skills\/src\/markdown-skill-loader\.server\.ts/u.test(
        readFileSync(file, "utf8"),
      ),
      `Nonportable build-machine skills URL in ${file}`,
    );
  }
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  const mockUrl = `http://127.0.0.1:${mock.address().port}`;
  // Reserve/check a fresh port first: never PATCH an unrelated listener that
  // happens to already be running on a fixed smoke-test port.
  const reservation = createServer();
  reservation.listen(
    Number(process.env.KAMINOVAL_DESKTOP_SMOKE_PORT || 0),
    "127.0.0.1",
  );
  await once(reservation, "listening");
  const port = String(reservation.address().port);
  await new Promise((done) => reservation.close(done));
  const url = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [join(assets, "kaminoval-web-runtime.mjs")], {
    cwd: fixture,
    env: {
      ...process.env,
      KAMINOVAL_WEB_RUNTIME_ASSETS: assets,
      KAMINOVAL_DATA_DIR: join(fixture, "fresh data"),
      KAMINOVAL_DESKTOP_HOST: "127.0.0.1",
      KAMINOVAL_DESKTOP_PORT: port,
      NODE_ENV: "production",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const deadline = Date.now() + 30_000;
  while (true) {
    try {
      if (
        (
          await fetch(`${url}/api/runtime/health`, {
            signal: AbortSignal.timeout(2000),
          })
        ).ok
      )
        break;
    } catch {
      /* wait for the local server */
    }
    assert(Date.now() < deadline, "Portable runtime did not become healthy");
    await new Promise((done) => setTimeout(done, 250));
  }
  const headers = {
    "Content-Type": "application/json",
  };
  async function jsonRequest(path, method, body) {
    const response = await fetch(`${url}${path}`, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await response.text();
    assert(response.ok, `${path}: HTTP ${response.status}: ${text}`);
    return JSON.parse(text);
  }
  const projects = await fetch(`${url}/projects`, { redirect: "manual" });
  assert.equal(projects.status, 200);
  const projectPage = await projects.text();
  assert(!projectPage.includes("/account?"));
  assert(projectPage.includes("雾铜钟塔"));
  const initialStatus = await jsonRequest("/api/settings/ai/status", "GET");
  assert.equal(initialStatus.hasActiveApiKey, false);
  assert(Object.values(initialStatus.providers).every((provider) => !provider.configured));
  const library = await jsonRequest("/api/market", "GET");
  assert(library.data.items.length > 0);
  const first = library.data.items[0];
  const downloaded = await jsonRequest(`/api/market/${first.id}/download`, "GET");
  assert.equal(downloaded.data.entry.id, first.id);
  await jsonRequest("/api/settings/ai", "PATCH", {
    activeProvider: "openai",
    activeModel: "gpt-4o-mini",
    apiKey: "local-smoke-only",
  });
  const status = await jsonRequest("/api/settings/ai/status", "GET");
  assert.equal(status.hasActiveApiKey, true);
  assert(!JSON.stringify(status).includes("local-smoke-only"));
  await jsonRequest("/api/settings/local", "PATCH", {
    settings: {
      providerBaseUrl: `${mockUrl}/v1`,
      providerEndpointFormat: "chat_completions",
      providerProxyEnabled: false,
    },
  });
  const reply = await jsonRequest("/api/assistant", "POST", {
    prompt: "Say hello.",
  });
  assert.equal(reply.reply, marker);
  assert.equal(providerRequests, 1);
  const missing = await fetch(`${url}/__portable_smoke_missing_page__`, {
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(missing.status, 404);
  assert(!/ENOENT|MODULE_NOT_FOUND|Cannot find module/u.test(output), output);
  console.info(
    "Portable runtime smoke passed: fresh workspace, local library, AI without sign-in, and 404 rendering.",
  );
} catch (error) {
  console.error(error);
  if (output) console.error(output);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    const stopped = once(child, "exit");
    child.kill();
    await stopped;
  }
  await new Promise((done) => mock.close(done));
  rmSync(fixture, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}

function* javascriptFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* javascriptFiles(path);
    else if (entry.name.endsWith(".js")) yield path;
  }
}
