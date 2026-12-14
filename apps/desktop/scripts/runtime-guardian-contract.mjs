import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = dirname(dirname(desktopRoot));
const rustSourcePath = join(desktopRoot, "src-tauri", "src", "lib.rs");
const healthRoutePath = join(
  workspaceRoot,
  "apps",
  "web",
  "app",
  "api",
  "runtime",
  "health",
  "route.ts",
);
const smokeSidecarPath = join(desktopRoot, "scripts", "smoke-sidecar.mjs");
const tauriConfigPath = join(desktopRoot, "src-tauri", "tauri.conf.json");

for (const filePath of [rustSourcePath, healthRoutePath, smokeSidecarPath, tauriConfigPath]) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing desktop runtime guardian file: ${filePath}`);
  }
}

const rustSource = readFileSync(rustSourcePath, "utf8");
const healthRoute = readFileSync(healthRoutePath, "utf8");
const smokeSidecar = readFileSync(smokeSidecarPath, "utf8");
const tauriConfig = JSON.parse(readFileSync(tauriConfigPath, "utf8"));

for (const required of [
  "const WEB_RUNTIME_HEALTH_PATH",
  "fn web_runtime_health",
  "fn is_web_runtime_ready",
  "fn terminate_stale_web_runtime",
  "fn start_web_runtime_watchdog",
  "WEB_RUNTIME_WATCHDOG_FAILURE_THRESHOLD",
  'const WEB_RUNTIME_GUARDIAN_LOG: &str = "web-runtime-guardian.log"',
  'CommandEvent::Terminated(payload)',
  '"health-check-failed"',
  '"restart-attempt"',
  '"restart-succeeded"',
  '"restart-failed"',
  '"exitCode"',
  '"restartCount"',
  '"reason"',
  '"KAMINOVAL_DESKTOP_APP_VERSION"',
  "stop_web_runtime(&app);\n    app.exit(0);",
  "match close_action(window.app_handle()).as_str()",
  '"quit" =>',
  "stop_web_runtime(window.app_handle());",
  '"ask" =>',
  "window.emit(CLOSE_REQUESTED_EVENT, ())",
  '"restart-web-runtime"',
  "show_main_window(app.handle());",
  "WebviewWindowBuilder::new",
  "WebviewUrl::External",
]) {
  if (!rustSource.includes(required)) {
    throw new Error(`Desktop runtime guardian is missing: ${required}`);
  }
}

if ((tauriConfig.app?.windows ?? []).some((window) => window.label === "main")) {
  throw new Error("Desktop main window must be created after the local runtime is healthy, not from Tauri config.");
}

if (
  rustSource.includes("RunEvent::Ready") ||
  rustSource.includes("recover_main_window(app);") ||
  rustSource.includes("recover_main_window_async(app.handle().clone());")
) {
  throw new Error("Desktop startup must not reload the initial WebView document.");
}

if (rustSource.includes("setup_desktop_tray(app)?;")) {
  throw new Error(
    "Desktop startup must not abort when the optional system tray is unavailable.",
  );
}

for (const required of [
  'runtime: "kaminoval-web-runtime"',
  "appVersion",
  '"Cache-Control": "no-store"',
]) {
  if (!healthRoute.includes(required)) {
    throw new Error(`Runtime health endpoint is missing: ${required}`);
  }
}

for (const required of [
  "/api/runtime/health",
  "KAMINOVAL_DESKTOP_APP_VERSION",
  "runtime health",
]) {
  if (!smokeSidecar.includes(required)) {
    throw new Error(`Sidecar smoke test is missing: ${required}`);
  }
}

console.info("KamiNoval desktop runtime guardian contract passed.");
