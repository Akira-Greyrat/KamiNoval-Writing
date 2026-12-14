import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = join(root, "../..");

const requiredFiles = [
  "README.md",
  "src-tauri/Cargo.toml",
  "src-tauri/build.rs",
  "src-tauri/tauri.conf.json",
  "src-tauri/nsis-hooks.nsh",
  "src-tauri/capabilities/default.json",
  "src-tauri/src/lib.rs",
  "src-tauri/src/main.rs",
  "src-tauri/binaries/README.md",
  "scripts/check-sidecar-assets.mjs",
  "scripts/doctor.mjs",
  "scripts/dev-web.mjs",
  "scripts/prepare-sidecar.mjs",
  "scripts/patch-next-standalone-symlinks.mjs",
  "scripts/smoke-sidecar.mjs",
  "scripts/sidecar-targets.mjs",
  "scripts/standalone-runtime.mjs",
  "sidecar/kaminoval-web-runtime.mjs",
  "../web/app/api/projects/[projectId]/workspace-items/route.ts",
  "../web/app/api/settings/ai/models/route.ts",
  "../web/app/api/settings/ai/probe/route.ts",
  "../web/app/api/settings/ai/status/route.ts",
  "../web/app/desktop-runtime-panel.tsx",
  "../web/app/desktop-runtime-bridge.tsx",
  "../web/app/settings/ai/ai-model-settings-client.tsx",
  "../web/app/settings/ai/project-import-export-client.tsx",
  "../web/app/project-assets/[...assetPath]/route.ts",
  "../web/app/projects/[projectId]/desktop-project-data-button.tsx",
  "../web/app/projects/[projectId]/desktop-research-import-button.tsx",
  "../web/app/projects/[projectId]/image-upload-button.tsx",
  "../web/app/projects/[projectId]/kun-project-sidebar.tsx",
  "../web/app/projects/[projectId]/notes/page.tsx",
  "../web/app/projects/[projectId]/project-shelf-page.tsx",
  "../web/app/projects/[projectId]/research/page.tsx",
  "../web/app/projects/[projectId]/scenes/kun-writing-sidebar.tsx",
  "../web/app/projects/[projectId]/scenes/use-writing-assistant.ts",
  "../web/app/projects/[projectId]/scenes/writing-assistant-panel.tsx",
  "../web/app/api/projects/[projectId]/writing-assistant/route.ts",
  "../web/app/api/projects/[projectId]/writing-assistant/session/route.ts",
  "../web/app/projects/[projectId]/trash/page.tsx",
  "../web/app/workspace-sidebar.tsx",
  "../web/lib/data-dir.ts",
  "../web/lib/project-trash.ts",
  "../web/lib/ai/stream-text.ts",
  "../web/lib/ai/model-catalog.ts",
  "../web/next.config.ts"
];

for (const file of requiredFiles) {
  const fullPath = join(root, file);
  if (!existsSync(fullPath)) {
    throw new Error(`Missing Tauri desktop file: ${file}`);
  }
}

const config = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
const desktopPackage = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const webPackage = JSON.parse(readFileSync(join(workspaceRoot, "apps/web/package.json"), "utf8"));
const readmeSource = readFileSync(join(root, "README.md"), "utf8");
const mainSource = readFileSync(join(root, "src-tauri/src/lib.rs"), "utf8");
const projectSchemaSource = readFileSync(join(workspaceRoot, "packages/domain/src/schemas/project.ts"), "utf8");
const projectModelSource = readFileSync(join(workspaceRoot, "packages/domain/src/models/project.ts"), "utf8");
const workspaceItemSchemaSource = readFileSync(
  join(workspaceRoot, "packages/domain/src/schemas/workspace-item.ts"),
  "utf8"
);
const workspaceItemModelSource = readFileSync(
  join(workspaceRoot, "packages/domain/src/models/workspace-item.ts"),
  "utf8"
);
const cargoManifest = readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8");
const nsisHooksSource = readFileSync(join(root, "src-tauri/nsis-hooks.nsh"), "utf8");
const serveWebSource = readFileSync(join(root, "scripts/serve-web.mjs"), "utf8");
const prepareSidecarSource = readFileSync(join(root, "scripts/prepare-sidecar.mjs"), "utf8");
const smokeSidecarSource = readFileSync(join(root, "scripts/smoke-sidecar.mjs"), "utf8");
const nextConfigSource = readFileSync(join(workspaceRoot, "apps/web/next.config.ts"), "utf8");
const desktopHostSource = readFileSync(join(workspaceRoot, "apps/web/lib/desktop-host.ts"), "utf8");
const desktopRuntimeBridgeSource = readFileSync(
  join(workspaceRoot, "apps/web/app/desktop-runtime-bridge.tsx"),
  "utf8"
);
const desktopRuntimePanelSource = readFileSync(
  join(workspaceRoot, "apps/web/app/desktop-runtime-panel.tsx"),
  "utf8"
);
const aiModelSettingsClientSource = readFileSync(
  join(workspaceRoot, "apps/web/app/settings/ai/ai-model-settings-client.tsx"),
  "utf8"
);
const desktopProjectDataButtonSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/desktop-project-data-button.tsx"),
  "utf8"
);
const projectImportExportClientSource = readFileSync(
  join(workspaceRoot, "apps/web/app/settings/ai/project-import-export-client.tsx"),
  "utf8"
);
const desktopResearchImportButtonSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/desktop-research-import-button.tsx"),
  "utf8"
);
const imageUploadButtonSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/image-upload-button.tsx"),
  "utf8"
);
const projectShelfPageSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/project-shelf-page.tsx"),
  "utf8"
);
const characterPageSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/characters/page.tsx"),
  "utf8"
);
const locationPageSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/locations/page.tsx"),
  "utf8"
);
const projectTrashSource = readFileSync(join(workspaceRoot, "apps/web/lib/project-trash.ts"), "utf8");
const workbenchThemeSource = readFileSync(join(workspaceRoot, "apps/web/lib/workbench-theme.ts"), "utf8");
const kunProjectSidebarSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/kun-project-sidebar.tsx"),
  "utf8"
);
const kunWritingSidebarSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/scenes/kun-writing-sidebar.tsx"),
  "utf8"
);
const workspaceSidebarSource = readFileSync(
  join(workspaceRoot, "apps/web/app/workspace-sidebar.tsx"),
  "utf8"
);
const workbenchShellClientSource = readFileSync(
  join(workspaceRoot, "packages/ui/src/components/workbench-shell-client.tsx"),
  "utf8"
);
const projectAssetUploadSource = readFileSync(join(workspaceRoot, "apps/web/lib/project-asset-upload.ts"), "utf8");
const workspaceItemsApiSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/projects/[projectId]/workspace-items/route.ts"),
  "utf8"
);
const aiProviderProbeApiSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/settings/ai/probe/route.ts"),
  "utf8"
);
const aiModelsApiSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/settings/ai/models/route.ts"),
  "utf8"
);
const aiRuntimeStatusApiSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/settings/ai/status/route.ts"),
  "utf8"
);
const immersiveWritingFormSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/scenes/immersive-writing-form.tsx"),
  "utf8"
);
const writingAssistantHookSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/scenes/use-writing-assistant.ts"),
  "utf8"
);
const writingAssistantPanelSource = readFileSync(
  join(workspaceRoot, "apps/web/app/projects/[projectId]/scenes/writing-assistant-panel.tsx"),
  "utf8"
);
const writingAssistantRouteSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/projects/[projectId]/writing-assistant/route.ts"),
  "utf8"
);
const writingAssistantSessionRouteSource = readFileSync(
  join(workspaceRoot, "apps/web/app/api/projects/[projectId]/writing-assistant/session/route.ts"),
  "utf8"
);
const streamTextSource = readFileSync(join(workspaceRoot, "packages/providers/src/stream-text.ts"), "utf8");
const modelCatalogSource = readFileSync(join(workspaceRoot, "packages/providers/src/model-catalog.ts"), "utf8");
const anthropicProviderSource = readFileSync(join(workspaceRoot, "packages/providers/src/providers/anthropic.ts"), "utf8");
const deepseekProviderSource = readFileSync(join(workspaceRoot, "packages/providers/src/providers/deepseek.ts"), "utf8");
const globalCssSource = readFileSync(join(workspaceRoot, "apps/web/app/globals.css"), "utf8");

if (config.identifier !== "com.kaminoval.desktop") {
  throw new Error("Unexpected Tauri identifier.");
}

if (config.build?.devUrl !== "http://127.0.0.1:3000/projects") {
  throw new Error("Tauri devUrl must point to the local KamiNoval web workspace.");
}

if (config.build?.beforeDevCommand !== "pnpm --filter @kaminoval/desktop run dev:web") {
  throw new Error("Tauri beforeDevCommand must use the desktop web dev launcher.");
}

if (config.build?.frontendDist !== "http://127.0.0.1:3173/projects") {
  throw new Error("Tauri production frontend must point to the desktop sidecar web server.");
}

if ((config.app?.windows ?? []).some((window) => window.label === "main")) {
  throw new Error(
    "The main Tauri window must be created in Rust after the local runtime is healthy.",
  );
}

for (const required of [
  'WebviewWindowBuilder::new(app, "main"',
  ".decorations(false)",
  ".visible(false)",
]) {
  if (!mainSource.includes(required)) {
    throw new Error(`Desktop Rust entry must configure the dynamic main window: ${required}`);
  }
}

const desktopCsp = config.app?.security?.csp;
if (
  typeof desktopCsp !== "string" ||
  !desktopCsp.includes("default-src 'self'") ||
  !desktopCsp.includes("object-src 'none'") ||
  !desktopCsp.includes("frame-ancestors 'none'") ||
  desktopCsp.includes("img-src 'self' data: blob: http:")
) {
  throw new Error("Desktop CSP must restrict executable content and remote HTTP access.");
}

if (!config.bundle?.externalBin?.includes("binaries/kaminoval-web-runtime")) {
  throw new Error("Tauri bundle must reserve the KamiNoval web runtime external binary.");
}

// This guard checks the desktop bridge's public API wiring and its safety
// boundaries. UI field markup, localized labels, and model-catalog internals
// intentionally remain outside the desktop configuration contract.
if (config.bundle?.resources?.["binaries/r"] !== "kaminoval-web-runtime-assets") {
  throw new Error(
    "Tauri bundle must copy the web runtime directory as a resource, preserving its internal Node module paths."
  );
}

if (Object.hasOwn(config.bundle?.resources ?? {}, "binaries/r/**/*")) {
  throw new Error("Tauri runtime resources must not use a flattening glob pattern.");
}

if (config.bundle?.windows?.nsis?.installerHooks !== "nsis-hooks.nsh") {
  throw new Error("NSIS must recreate the desktop shortcut with the KamiNoval application icon.");
}

if (
  !nsisHooksSource.includes("!macro NSIS_HOOK_PREINSTALL") ||
  !nsisHooksSource.includes('"kaminoval_desktop.exe"') ||
  !nsisHooksSource.includes('"kaminoval-web-runtime.exe"') ||
  nsisHooksSource.includes('"node.exe"')
) {
  throw new Error(
    "NSIS must close only the KamiNoval desktop and sidecar process trees before replacing bundled native modules.",
  );
}

if (desktopPackage.scripts?.["serve:web"] !== "node scripts/serve-web.mjs") {
  throw new Error("Desktop package must expose the local web sidecar entry through `serve:web`.");
}

if (desktopPackage.scripts?.doctor !== "node scripts/doctor.mjs") {
  throw new Error("Desktop package must expose the Tauri prerequisite checker through `doctor`.");
}

if (desktopPackage.scripts?.["sidecar:check"] !== "node scripts/check-sidecar-assets.mjs") {
  throw new Error("Desktop package must expose sidecar asset validation through `sidecar:check`.");
}

if (desktopPackage.scripts?.["sidecar:prepare"] !== "node scripts/prepare-sidecar.mjs") {
  throw new Error("Desktop package must expose sidecar asset preparation through `sidecar:prepare`.");
}

if (desktopPackage.scripts?.["sidecar:smoke"] !== "node scripts/smoke-sidecar.mjs && node scripts/smoke-portable-runtime.mjs") {
  throw new Error("Desktop package must expose sidecar smoke validation through `sidecar:smoke`.");
}

if (webPackage.scripts?.start !== "next start --hostname 127.0.0.1" ||
    webPackage.scripts?.dev !== "next dev --hostname 127.0.0.1") {
  throw new Error("Web development and production servers must bind to loopback.");
}

if (webPackage.scripts?.prebuild !== "node ../desktop/scripts/patch-next-standalone-symlinks.mjs") {
  throw new Error("Web build must patch Next standalone symlink copying on Windows.");
}

if (!nextConfigSource.includes('output: "standalone"')) {
  throw new Error("Web package must build a standalone Next runtime for desktop sidecar packaging.");
}

if (!nextConfigSource.includes("outputFileTracingRoot")) {
  throw new Error("Web Next config must set outputFileTracingRoot for monorepo standalone tracing.");
}

if (!serveWebSource.includes(".next") || !serveWebSource.includes("standalone")) {
  throw new Error("Desktop web runtime launcher must start the Next standalone server.");
}

if (!serveWebSource.includes("hydrateStandaloneRuntime")) {
  throw new Error("Desktop web runtime launcher must hydrate the standalone runtime before launch.");
}

if (
  !serveWebSource.includes('const hostname = "127.0.0.1"') ||
  !serveWebSource.includes("must bind to the loopback interface")
) {
  throw new Error("Desktop web runtime must never bind project APIs to a network interface.");
}

if (serveWebSource.includes("@kaminoval/web\", \"start")) {
  throw new Error("Desktop web runtime launcher must not depend on `pnpm next start`.");
}

if (!prepareSidecarSource.includes("hydrateStandaloneRuntime")) {
  throw new Error("Desktop sidecar preparation must hydrate the standalone runtime before copying assets.");
}

if (!prepareSidecarSource.includes("process.execPath")) {
  throw new Error("Desktop sidecar preparation must copy a Node runtime carrier into the Tauri externalBin path.");
}

if (!smokeSidecarSource.includes("expectedSidecarPath") || !smokeSidecarSource.includes("waitForHttp")) {
  throw new Error("Desktop sidecar smoke test must execute the prepared sidecar and verify HTTP readiness.");
}

if (!mainSource.includes("web_runtime_status")) {
  throw new Error("Desktop Rust entry must expose the web runtime status command.");
}

if (
  !mainSource.includes("struct WebRuntimeProcess") ||
  !mainSource.includes("started_at_millis") ||
  !mainSource.includes("process_id") ||
  !mainSource.includes("assets_root") ||
  !mainSource.includes("data_dir")
) {
  throw new Error("Desktop Rust entry must track web runtime diagnostics for the desktop status panel.");
}

if (!desktopRuntimeBridgeSource.includes("revealDesktopWindow")) {
  throw new Error("Desktop bridge must reveal the window after local settings are ready.");
}

if (
  !desktopRuntimeBridgeSource.includes("DESKTOP_MENU_SECTIONS") ||
  !desktopRuntimeBridgeSource.includes("文件") ||
  !desktopRuntimeBridgeSource.includes("编辑") ||
  !desktopRuntimeBridgeSource.includes("查看") ||
  !desktopRuntimeBridgeSource.includes("窗口") ||
  !desktopRuntimeBridgeSource.includes("帮助") ||
  !globalCssSource.includes(".kv-desktop-titlebar__menu-popover")
) {
  throw new Error("Desktop titlebar must expose the Kun-style app menu bar.");
}

if (
  !desktopHostSource.includes("assetsRoot") ||
  !desktopHostSource.includes("startedAtMillis") ||
  !desktopHostSource.includes("processId") ||
  !desktopHostSource.includes("dataDir")
) {
  throw new Error("Web desktop host types must include extended runtime diagnostics.");
}

if (
  !desktopHostSource.includes("KamiAiRuntimeStatus") ||
  !desktopHostSource.includes("KamiAiModelCatalogResult") ||
  !desktopHostSource.includes("KamiAiProviderProbeResult") ||
  !desktopHostSource.includes("allowedRuntimeRequests") ||
  !desktopHostSource.includes("assertAllowedRuntimeRequest") ||
  !desktopHostSource.includes("safeExternalUrlProtocols") ||
  !desktopHostSource.includes("assertSafeExternalUrl") ||
  !desktopHostSource.includes("trustedDesktopPaths") ||
  !desktopHostSource.includes("trustDesktopPath") ||
  !desktopHostSource.includes("assertTrustedDesktopPath") ||
  !desktopHostSource.includes("fetchAiModels") ||
  !desktopHostSource.includes("getAiRuntimeStatus") ||
  !desktopHostSource.includes("probeAiProvider") ||
  !desktopHostSource.includes("restartRuntime") ||
  !desktopHostSource.includes("/api/settings/ai/models") ||
  !desktopHostSource.includes("/api/settings/ai/status") ||
  !desktopHostSource.includes("/api/settings/ai/probe") ||
  !aiModelsApiSource.includes("MODELS_TIMEOUT_MS") ||
  (!aiModelsApiSource.includes("fetchAiProviderModelCatalog") &&
    !aiModelsApiSource.includes("fetchModelCatalog")) ||
  !aiProviderProbeApiSource.includes("PROBE_TIMEOUT_MS") ||
  !aiProviderProbeApiSource.includes("generateText") ||
  !aiProviderProbeApiSource.includes("maxTokens: 12") ||
  !aiProviderProbeApiSource.includes("resolveWorkspaceAiApiKey") ||
  !aiRuntimeStatusApiSource.includes("hasActiveApiKey") ||
  !aiRuntimeStatusApiSource.includes("runtimeBoundary") ||
  !aiRuntimeStatusApiSource.includes("supportedProviders") ||
  !aiRuntimeStatusApiSource.includes("loadWorkspaceAiSettings") ||
  aiRuntimeStatusApiSource.includes("apiKey:")
) {
  throw new Error("Desktop AI runtime diagnostics must expose safe provider/model readiness without leaking API keys.");
}

if (
  !mainSource.includes("fn restart_web_runtime") ||
  !mainSource.includes("fn restart_web_runtime_process") ||
  !mainSource.includes("restart_web_runtime_process(&app, false)") ||
  !mainSource.includes("stop_web_runtime_process(app)") ||
  !mainSource.includes("start_web_runtime(app)?") ||
  !mainSource.includes("restart_web_runtime,")
) {
  throw new Error("Desktop Rust entry must expose a restartable local Web runtime command.");
}

if (
  !immersiveWritingFormSource.includes("useWritingAssistant") ||
  !immersiveWritingFormSource.includes("WritingAssistantPanel") ||
  !immersiveWritingFormSource.includes("kaminoval:writing-assistant-open") ||
  !immersiveWritingFormSource.includes("data-writing-layout")
) {
  throw new Error("Desktop writing form must keep the Kun-style assistant as a separate hook and panel.");
}

if (
  !globalCssSource.includes(".kv-writing-stack--assistant-open") ||
  !globalCssSource.includes(".kv-writing-stack--assistant-closed") ||
  !globalCssSource.includes("height: 100%;") ||
  globalCssSource.includes(".kv-writing-page .kv-writing-editor-surface {\n    height: auto;")
) {
  throw new Error("Desktop writing surface must keep a fixed manuscript viewport and a persistent assistant layout.");
}

if (
  !workbenchShellClientSource.includes("kun.layout.leftSidebarWidth") ||
  !workbenchShellClientSource.includes("kun.layout.leftSidebarCollapsed") ||
  !workbenchShellClientSource.includes("beginLeftResize") ||
  !workbenchShellClientSource.includes("LEFT_MIN") ||
  !workbenchShellClientSource.includes("LEFT_MAX") ||
  !workbenchShellClientSource.includes("workbench-shell__divider--left") ||
  !kunProjectSidebarSource.includes("kv-kun-project-sidebar") ||
  !kunWritingSidebarSource.includes("kv-kun-writing-sidebar") ||
  !workspaceSidebarSource.includes("KunWorkspaceSidebar")
) {
  throw new Error("Desktop project tree sidebar must use the Kun shell-managed persisted resize/collapse workbench.");
}

if (
  !workbenchThemeSource.includes("ProjectShelfRoute") ||
  !workbenchThemeSource.includes("/notes") ||
  !workbenchThemeSource.includes("/research") ||
  !workbenchThemeSource.includes("/trash") ||
  !projectSchemaSource.includes("workspaceItems") ||
  !projectModelSource.includes("workspaceItems") ||
  !projectShelfPageSource.includes("ProjectShelfPage") ||
  !projectShelfPageSource.includes("restoreWorkspaceItemsAction") ||
  !projectShelfPageSource.includes("deleteWorkspaceItemsAction") ||
  !projectShelfPageSource.includes("InspirationCardBoard") ||
  !projectShelfPageSource.includes("ResearchWorkspace") ||
  !projectShelfPageSource.includes("KunProjectSidebar") ||
  !globalCssSource.includes(".kv-shelf-workspace") ||
  !globalCssSource.includes(".kv-shelf-card") ||
  !globalCssSource.includes(".kv-shelf-form")
) {
  throw new Error("Desktop project sidebar must expose Kun-like Notes, Research, and Trash shelf workspaces.");
}

if (
  !projectTrashSource.includes("createCharacterTrashItem") ||
  !projectTrashSource.includes("createLocationTrashItem") ||
  !projectTrashSource.includes("restoreData") ||
  !projectTrashSource.includes('kind: "trash"') ||
  !projectTrashSource.includes('sourceType: "character"') ||
  !projectTrashSource.includes('sourceType: "location"') ||
  !characterPageSource.includes("createCharacterTrashItem") ||
  !locationPageSource.includes("createLocationTrashItem") ||
  !characterPageSource.includes("project.workspaceItems.unshift") ||
  !locationPageSource.includes("project.workspaceItems.unshift")
) {
  throw new Error("Deleting characters or locations must preserve a desktop Trash snapshot.");
}

if (
  !workspaceItemSchemaSource.includes("restoreData") ||
  !workspaceItemSchemaSource.includes("archivedFromKind") ||
  !workspaceItemModelSource.includes("ProjectWorkspaceRestoreData") ||
  !projectShelfPageSource.includes("restoreWorkspaceItemsAction") ||
  !projectShelfPageSource.includes("item.restoreData?.type === \"character\"") ||
  !projectShelfPageSource.includes("item.restoreData?.type === \"location\"") ||
  !projectShelfPageSource.includes("archivedFromKind") ||
  !globalCssSource.includes(".kv-shelf-card__actions form")
) {
  throw new Error("Desktop Trash must support restoring archived notes plus deleted character/location snapshots.");
}

if (
  !writingAssistantHookSource.includes("AbortController") ||
  !writingAssistantHookSource.includes("assistantSessionEndpoint") ||
  !writingAssistantHookSource.includes("persistAssistantMessages") ||
  !writingAssistantHookSource.includes("buildRequestBody") ||
  !writingAssistantHookSource.includes("text/event-stream") ||
  !writingAssistantHookSource.includes("getReader()") ||
  !writingAssistantHookSource.includes("appendAssistantDelta") ||
  !writingAssistantHookSource.includes("finalizeAssistantMessage")
) {
  throw new Error("Writing assistant hook must own cancellable streaming AI requests and receive document context from the editor.");
}

if (
  !projectSchemaSource.includes("assistantSessions") ||
  !projectModelSource.includes("ProjectAssistantSession") ||
  !immersiveWritingFormSource.includes("assistantSessionEndpoint") ||
  !writingAssistantSessionRouteSource.includes("MAX_ASSISTANT_MESSAGES") ||
  !writingAssistantSessionRouteSource.includes("sanitizeAssistantMessages") ||
  !writingAssistantSessionRouteSource.includes("project.assistantSessions") ||
  !writingAssistantSessionRouteSource.includes("safeProjectSessionsDir") ||
  !writingAssistantSessionRouteSource.includes("writeProjectSessionStore")
) {
  throw new Error("Desktop writing assistant sessions must persist to local project session storage for desktop continuity.");
}

if (!writingAssistantPanelSource.includes("kv-writing-assistant-pane") || !writingAssistantPanelSource.includes("onSubmitPrompt")) {
  throw new Error("Writing assistant panel must keep the desktop assistant UI isolated from the manuscript editor.");
}

if (
  !writingAssistantRouteSource.includes("text/event-stream") ||
  !writingAssistantRouteSource.includes("wantsEventStream") ||
  !writingAssistantRouteSource.includes("streamAssistantGeneration") ||
  (!writingAssistantRouteSource.includes("streamText(input)") &&
    !writingAssistantRouteSource.includes("aiRuntime.streamText(input)")) ||
  !writingAssistantRouteSource.includes("request.signal") ||
  writingAssistantRouteSource.includes("STREAM_CHUNK_SIZE") ||
  !writingAssistantRouteSource.includes("streamAssistantReply")
) {
  throw new Error("Writing assistant API must expose a provider-native SSE response and pass cancellation to providers.");
}

if (
  !streamTextSource.includes("streamWithAnthropic") ||
  !streamTextSource.includes("streamWithDeepSeek") ||
  !anthropicProviderSource.includes("streamWithAnthropic") ||
  !anthropicProviderSource.includes("stream: true") ||
  !anthropicProviderSource.includes("content_block_delta") ||
  !anthropicProviderSource.includes("getReader()") ||
  !deepseekProviderSource.includes("streamWithDeepSeek") ||
  !deepseekProviderSource.includes("stream_options") ||
  !deepseekProviderSource.includes("readDeepSeekStreamEvents") ||
  !deepseekProviderSource.includes("getReader()")
) {
  throw new Error("Anthropic and DeepSeek providers must expose native streaming adapters for the desktop assistant.");
}

if (!mainSource.includes("save_project_image_asset")) {
  throw new Error("Desktop Rust entry must expose a native project image asset command.");
}

if (!mainSource.includes("KAMINOVAL_DATA_DIR")) {
  throw new Error("Desktop Rust entry must pass the shared KamiNoval data directory to the local runtime.");
}

if (!mainSource.includes("PROJECT_ASSETS_DIR")) {
  throw new Error("Desktop Rust entry must manage project asset storage through a dedicated directory.");
}

if (!mainSource.includes("stop_web_runtime")) {
  throw new Error("Desktop Rust entry must stop the local web runtime on window close.");
}

if (!mainSource.includes("KAMINOVAL_DESKTOP_SUPERVISE_WEB")) {
  throw new Error("Desktop Rust entry must provide a supervision override for the local web runtime.");
}

if (!mainSource.includes("KAMINOVAL_DESKTOP_WEB_RUNTIME_LAUNCHER")) {
  throw new Error("Desktop Rust entry must provide a launcher override for the local web runtime.");
}

if (!mainSource.includes("shell-sidecar")) {
  throw new Error("Desktop Rust entry must reserve the Tauri shell sidecar launcher path.");
}

if (!mainSource.includes("start_shell_sidecar_web_runtime")) {
  throw new Error("Desktop Rust entry must wire the Tauri shell sidecar launcher.");
}

if (!mainSource.includes("sidecar(WEB_RUNTIME_SIDECAR_NAME)")) {
  throw new Error("Desktop Rust entry must spawn the configured Tauri sidecar binary.");
}

if (!mainSource.includes("sidecar_assets_root")) {
  throw new Error("Desktop Rust entry must resolve packaged/development sidecar assets.");
}

if (mainSource.includes("sidecar binary is not wired yet")) {
  throw new Error("Desktop Rust sidecar launcher must not keep the old not-wired placeholder.");
}

if (!mainSource.includes("tauri_plugin_shell::init()")) {
  throw new Error("Desktop Rust entry must initialize tauri-plugin-shell for sidecars.");
}

if (!mainSource.includes("tauri_plugin_dialog::init()")) {
  throw new Error("Desktop Rust entry must initialize tauri-plugin-dialog for native save dialogs.");
}

if (!mainSource.includes("tauri_plugin_window_state::Builder::default().build()")) {
  throw new Error("Desktop Rust entry must initialize tauri-plugin-window-state for window persistence.");
}

if (
  !cargoManifest.includes('"tray-icon"') ||
  !cargoManifest.includes('"image-png"') ||
  !mainSource.includes("TrayIconBuilder::with_id") ||
  !mainSource.includes("setup_desktop_tray") ||
  !mainSource.includes("apply_system_icon_theme") ||
  !mainSource.includes("WindowEvent::ThemeChanged") ||
  !mainSource.includes("tray.set_icon(Some(icon))") ||
  !mainSource.includes("window.set_icon(icon)") ||
  !mainSource.includes("open-main-window") ||
  !mainSource.includes("hide-main-window") ||
  !mainSource.includes("quit-kaminoval") ||
  !mainSource.includes("api.prevent_close()") ||
  (!mainSource.includes("show_main_window(app.handle())") &&
    !mainSource.includes("recover_main_window(app.handle())"))
) {
  throw new Error("Desktop Rust entry must provide a system-theme-aware Tauri 2 tray and window icon with hide/show/quit behavior.");
}

if (
  !readmeSource.includes("Tauri 2 tray") ||
  !readmeSource.includes("close hides to tray") ||
  !readmeSource.includes("stops the local Web runtime") ||
  !readmeSource.includes("pnpm desktop:doctor") ||
  !readmeSource.includes("text/event-stream") ||
  !readmeSource.includes("provider-native streaming") ||
  !readmeSource.includes("persisted assistant sessions") ||
  !readmeSource.includes("provider probing") ||
  !readmeSource.includes("AbortController")
) {
  throw new Error("Desktop README must document tray behavior, close-to-tray, runtime shutdown, doctor checks, and assistant streaming.");
}

if (!cargoManifest.includes("tauri-plugin-shell")) {
  throw new Error("Desktop Cargo manifest must depend on tauri-plugin-shell.");
}

if (!cargoManifest.includes("tauri-plugin-dialog")) {
  throw new Error("Desktop Cargo manifest must depend on tauri-plugin-dialog.");
}

if (!cargoManifest.includes("tauri-plugin-window-state")) {
  throw new Error("Desktop Cargo manifest must depend on tauri-plugin-window-state.");
}

if (!cargoManifest.includes("base64")) {
  throw new Error("Desktop Cargo manifest must include base64 for project image bridge payloads.");
}

if (!webPackage.dependencies?.["@tauri-apps/plugin-dialog"]) {
  throw new Error("Web package must depend on @tauri-apps/plugin-dialog for desktop save dialogs.");
}

if (!desktopHostSource.includes("pickDirectory") || !desktopHostSource.includes("directory: true")) {
  throw new Error("Web desktop bridge must expose a native directory picker.");
}

if (!desktopHostSource.includes("saveProjectImageAsset")) {
  throw new Error("Web desktop bridge must expose saveProjectImageAsset.");
}

if (
  !mainSource.includes("read_text_file") ||
  !mainSource.includes("MAX_TEXT_IMPORT_SIZE_BYTES") ||
  !desktopHostSource.includes("importTextFile") ||
  !desktopHostSource.includes("extensions: [\"txt\", \"md\", \"markdown\"]") ||
  !desktopResearchImportButtonSource.includes("window.kamiDesktop") ||
  !desktopResearchImportButtonSource.includes("/workspace-items") ||
  !desktopResearchImportButtonSource.includes("importTextFile") ||
  !workspaceItemsApiSource.includes("createId(kind)") ||
  !workspaceItemsApiSource.includes("kind !== \"note\" && kind !== \"research\"") ||
  !globalCssSource.includes(".kv-shelf-import-card")
) {
  throw new Error("Desktop Research pages must support importing local TXT/Markdown files through the Tauri bridge.");
}

if (
  !readmeSource.includes("window.kamiDesktop.importTextFile") ||
  !readmeSource.includes("read_text_file") ||
  !readmeSource.includes("Research can import local `.txt`, `.md`, and `.markdown`") ||
  !readmeSource.includes("Trash stores restore snapshots") ||
  !readmeSource.includes("restore archived notes or research items") ||
  !readmeSource.includes("rustc") ||
  !readmeSource.includes("cargo")
) {
  throw new Error("Desktop README must document Research import, Trash restore, and Rust/Cargo validation limits.");
}

if (
  !mainSource.includes("project_data_dir") ||
  !desktopHostSource.includes("openProjectDataDir") ||
  !desktopProjectDataButtonSource.includes("openProjectDataDir")
) {
  throw new Error("Desktop project data directory opening must be wired through Tauri host and Web bridge.");
}

if (
  !mainSource.includes("save_project_export_file") ||
  !desktopHostSource.includes("saveProjectExportFile") ||
  !desktopHostSource.includes("pickProjectExportTarget") ||
  !projectImportExportClientSource.includes("saveProjectExportFile") ||
  !projectImportExportClientSource.includes("createDownload") ||
  !desktopHostSource.includes("targetPath") ||
  projectImportExportClientSource.includes("@tauri-apps/plugin-dialog")
) {
  throw new Error("Desktop project export saving must be wired through the desktop host facade and settings import/export UI.");
}

if (
  !imageUploadButtonSource.includes("saveProjectImageAsset") ||
  !imageUploadButtonSource.includes("desktopImagePath")
) {
  throw new Error("Image upload button must use the desktop bridge before falling back to web form upload.");
}

if (!projectAssetUploadSource.includes("getProjectAssetRoot") || !projectAssetUploadSource.includes("getDataDir")) {
  throw new Error("Web project asset upload must store files under the shared KamiNoval data directory.");
}

const capability = JSON.parse(
  readFileSync(join(root, "src-tauri/capabilities/default.json"), "utf8")
);

if (!capability.windows?.includes("main")) {
  throw new Error("Default capability must target the main window.");
}

const permissions = capability.permissions ?? [];
if (!permissions.includes("dialog:default")) {
  throw new Error("Default capability must allow Tauri dialog APIs for native export saving.");
}

if (!permissions.includes("window-state:default")) {
  throw new Error("Default capability must allow Tauri window-state APIs for window persistence.");
}

if (!permissions.includes("core:window:allow-start-dragging")) {
  throw new Error("Default capability must allow custom titlebar drag regions.");
}

for (const permission of [
  "core:window:allow-close",
  "core:window:allow-minimize",
  "core:window:allow-toggle-maximize"
]) {
  if (!permissions.includes(permission)) {
    throw new Error(`Default capability must allow ${permission} for custom window controls.`);
  }
}

if (
  !desktopRuntimeBridgeSource.includes('className="kv-desktop-titlebar__controls"') ||
  !desktopRuntimeBridgeSource.includes('data-tauri-drag-region="false"')
) {
  throw new Error("Desktop titlebar window controls must opt out of the drag region.");
}

const hasShellSpawn = permissions.some(
  (permission) =>
    permission?.identifier === "shell:allow-spawn" &&
    permission.allow?.some(
      (entry) => entry.name === "binaries/kaminoval-web-runtime" && entry.sidecar === true
    )
);
const hasShellExecute = permissions.some(
  (permission) =>
    permission?.identifier === "shell:allow-execute" &&
    permission.allow?.some(
      (entry) => entry.name === "binaries/kaminoval-web-runtime" && entry.sidecar === true
    )
);

if (!hasShellSpawn || !hasShellExecute) {
  throw new Error("Default capability must allow only the KamiNoval web runtime sidecar.");
}

console.info("Tauri desktop config looks good.");
