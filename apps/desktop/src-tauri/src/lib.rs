use std::{
    env, fs,
    io::{Read, Write},
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    path::BaseDirectory,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, Theme, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};

#[cfg(target_os = "windows")]
use window_vibrancy::apply_acrylic;

const WEB_RUNTIME_HOST: &str = "127.0.0.1";
const WEB_RUNTIME_PORT: u16 = 3173;
const WEB_RUNTIME_PATH: &str = "/projects";
const WEB_RUNTIME_HEALTH_PATH: &str = "/api/runtime/health";
const WEB_RUNTIME_SERVICE_NAME: &str = "kaminoval-web-runtime";
const WEB_RUNTIME_HEALTH_TIMEOUT: Duration = Duration::from_millis(750);
const WEB_RUNTIME_START_TIMEOUT: Duration = Duration::from_secs(30);
const WEB_RUNTIME_WATCHDOG_INTERVAL: Duration = Duration::from_secs(3);
const WEB_RUNTIME_WATCHDOG_FAILURE_THRESHOLD: u32 = 3;
const WEB_RUNTIME_GUARDIAN_LOG: &str = "web-runtime-guardian.log";
const LIGHT_WINDOW_ICON: &[u8] = include_bytes!("../../../web/public/kaminoval-icon-64.png");
const DARK_WINDOW_ICON: &[u8] = include_bytes!("../../../web/public/kaminoval-icon-dark-64.png");
const LIGHT_TRAY_ICON: &[u8] = include_bytes!("../../../web/public/kaminoval-icon-32.png");
const DARK_TRAY_ICON: &[u8] = include_bytes!("../../../web/public/kaminoval-icon-dark-32.png");
const WEB_RUNTIME_SIDECAR_NAME: &str = "kaminoval-web-runtime";
const WEB_RUNTIME_SIDECAR_ASSETS_DIR: &str = "kaminoval-web-runtime-assets";
const WEB_RUNTIME_SIDECAR_LAUNCHER: &str = "kaminoval-web-runtime.mjs";
const NOVEL_WRITING_TUTORIAL_PATH: &str =
    "s/apps/web/public/tutorials/novel-writing-guide/index.html";
const PROJECT_ASSETS_DIR: &str = "project-assets";
const DEFAULT_CLOSE_ACTION: &str = "ask";
const CLOSE_REQUESTED_EVENT: &str = "kaminoval://close-requested";

/// Windows is responsible for sampling pixels from windows behind the app.
/// The WebView remains transparent and only applies a light white tint in CSS.
/// Doing the blur in CSS would only blur DOM content, not other applications.
#[cfg(target_os = "windows")]
fn apply_desktop_acrylic(app: &tauri::App) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    // A softly white acrylic keeps the reference's bright, milky glass while
    // retaining the broad hue of the window underneath. On Windows 11 the
    // compositor owns the blur, so no per-frame CSS filter is involved.
    let _ = apply_acrylic(&window, Some((248, 252, 255, 42)));
}
const PROJECT_EXPORTS_DIR: &str = "exports";
const MAX_IMAGE_SIZE_BYTES: usize = 5 * 1024 * 1024;
const MAX_EXPORT_SIZE_BYTES: usize = 80 * 1024 * 1024;
const MAX_TEXT_IMPORT_SIZE_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Clone, Copy)]
enum WebRuntimeLauncher {
    Pnpm,
    ShellSidecar,
}

impl WebRuntimeLauncher {
    fn label(self) -> &'static str {
        match self {
            WebRuntimeLauncher::Pnpm => "pnpm",
            WebRuntimeLauncher::ShellSidecar => "shell-sidecar",
        }
    }
}

enum WebRuntimeChild {
    Pnpm(Child),
    ShellSidecar(CommandChild),
}

impl WebRuntimeChild {
    fn kill(self) {
        match self {
            WebRuntimeChild::Pnpm(mut child) => {
                let _ = child.kill();
                let _ = child.wait();
            }
            WebRuntimeChild::ShellSidecar(child) => {
                let _ = child.kill();
            }
        }
    }
}

struct WebRuntimeProcess {
    assets_root: Option<String>,
    child: WebRuntimeChild,
    data_dir: String,
    exit: Arc<Mutex<Option<WebRuntimeExit>>>,
    process_id: Option<u32>,
    started_at_millis: u128,
}

struct WebRuntimeState {
    launcher: WebRuntimeLauncher,
    process: Mutex<Option<WebRuntimeProcess>>,
    restart_lock: Mutex<()>,
    shutdown_requested: AtomicBool,
}

#[derive(Clone, Debug)]
struct WebRuntimeExit {
    code: Option<i32>,
    signal: Option<i32>,
}

impl WebRuntimeExit {
    fn reason(&self) -> String {
        let code = self
            .code
            .map(|value| value.to_string())
            .unwrap_or_else(|| "unknown".to_string());
        let signal = self
            .signal
            .map(|value| value.to_string())
            .unwrap_or_else(|| "none".to_string());

        format!("local runtime process exited (exit code {code}, signal {signal})")
    }
}

#[derive(Debug, PartialEq, Eq)]
enum WebRuntimeWatchdogDecision {
    Healthy,
    Wait {
        consecutive_failures: u32,
    },
    Restart {
        consecutive_failures: u32,
        reason: String,
    },
}

struct WebRuntimeWatchdog {
    consecutive_failures: u32,
    failure_threshold: u32,
    restart_count: u64,
}

impl WebRuntimeWatchdog {
    fn new(failure_threshold: u32) -> Self {
        Self {
            consecutive_failures: 0,
            failure_threshold: failure_threshold.max(1),
            restart_count: 0,
        }
    }

    fn record_health_result(&mut self, result: Result<(), String>) -> WebRuntimeWatchdogDecision {
        match result {
            Ok(()) => {
                self.consecutive_failures = 0;
                WebRuntimeWatchdogDecision::Healthy
            }
            Err(reason) => {
                self.consecutive_failures = self.consecutive_failures.saturating_add(1);
                if self.consecutive_failures >= self.failure_threshold {
                    WebRuntimeWatchdogDecision::Restart {
                        consecutive_failures: self.consecutive_failures,
                        reason,
                    }
                } else {
                    WebRuntimeWatchdogDecision::Wait {
                        consecutive_failures: self.consecutive_failures,
                    }
                }
            }
        }
    }

    fn record_restart(&mut self) -> u64 {
        self.consecutive_failures = 0;
        self.restart_count = self.restart_count.saturating_add(1);
        self.restart_count
    }

    fn consecutive_failures(&self) -> u32 {
        self.consecutive_failures
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct WebRuntimeHealth {
    runtime: String,
    app_version: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInfo {
    is_desktop: bool,
    platform: String,
    app_version: String,
    runtime_url: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct WebRuntimeStatus {
    assets_root: Option<String>,
    data_dir: String,
    launcher: &'static str,
    process_id: Option<u32>,
    ready: bool,
    started_at_millis: Option<u128>,
    supervised: bool,
    url: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectImageAssetResult {
    file_path: String,
    public_path: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectDataDirResult {
    path: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectExportFileResult {
    directory_path: String,
    file_path: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct TextFileImportResult {
    content: String,
    file_name: String,
    file_path: String,
}

#[tauri::command]
fn desktop_info() -> DesktopInfo {
    DesktopInfo {
        is_desktop: true,
        platform: std::env::consts::OS.to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        runtime_url: web_runtime_url(),
    }
}

#[tauri::command]
fn desktop_ui_ready(app: tauri::AppHandle) {
    // The transparent window must not be made visible while the WebView still
    // has its browser fallback styles. The frontend calls this only after it
    // has applied the Tauri runtime marker and glass styles.
    if !local_setting_bool(&app, "startMinimized", false) {
        show_main_window(&app);
    }
}

#[tauri::command]
fn web_runtime_status(app: tauri::AppHandle) -> WebRuntimeStatus {
    let state = app.try_state::<WebRuntimeState>();
    let process_snapshot = state
        .as_ref()
        .and_then(|state| state.process.lock().ok())
        .and_then(|guard| {
            guard.as_ref().map(|process| {
                (
                    process.assets_root.clone(),
                    process.data_dir.clone(),
                    process.process_id,
                    process.started_at_millis,
                )
            })
        });
    let data_dir = process_snapshot
        .as_ref()
        .map(|(_, data_dir, _, _)| data_dir.clone())
        .or_else(|| {
            desktop_data_dir(&app)
                .ok()
                .map(|path| path.display().to_string())
        })
        .unwrap_or_else(|| "unresolved".to_string());
    let launcher = state
        .as_ref()
        .map(|state| state.launcher)
        .unwrap_or_else(web_runtime_launcher);

    WebRuntimeStatus {
        assets_root: process_snapshot
            .as_ref()
            .and_then(|(assets_root, _, _, _)| assets_root.clone()),
        data_dir,
        launcher: launcher.label(),
        process_id: process_snapshot
            .as_ref()
            .and_then(|(_, _, process_id, _)| *process_id),
        ready: is_web_runtime_ready(),
        started_at_millis: process_snapshot
            .as_ref()
            .map(|(_, _, _, started_at_millis)| *started_at_millis),
        supervised: should_supervise_web_runtime(),
        url: web_runtime_url(),
    }
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    stop_web_runtime(&app);
    app.exit(0);
}

#[tauri::command]
fn set_open_at_login(enabled: bool) -> Result<(), String> {
    if !cfg!(target_os = "windows") {
        return Err("Open at login is currently implemented for Windows only.".to_string());
    }

    let status = if enabled {
        let exe = env::current_exe()
            .map_err(|error| format!("Failed to resolve current executable: {error}"))?;
        Command::new("reg")
            .args([
                "add",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "KamiNoval",
                "/t",
                "REG_SZ",
                "/d",
                &exe.display().to_string(),
                "/f",
            ])
            .status()
            .map_err(|error| format!("Failed to update Windows startup registry: {error}"))?
    } else {
        Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "KamiNoval",
                "/f",
            ])
            .status()
            .map_err(|error| format!("Failed to update Windows startup registry: {error}"))?
    };

    if status.success() {
        Ok(())
    } else {
        Err(format!(
            "Windows startup registry command failed with status {status}."
        ))
    }
}

#[tauri::command]
fn restart_web_runtime(app: tauri::AppHandle) -> Result<WebRuntimeStatus, String> {
    let state = app
        .try_state::<WebRuntimeState>()
        .ok_or_else(|| "KamiNoval web runtime state is not available.".to_string())?;
    state.shutdown_requested.store(false, Ordering::SeqCst);
    restart_web_runtime_process(&app, false)?;

    Ok(web_runtime_status(app))
}

#[tauri::command]
fn save_project_image_asset(
    app: tauri::AppHandle,
    project_id: String,
    scope: String,
    entity_id: String,
    file_name: String,
    mime_type: String,
    data_base64: String,
) -> Result<ProjectImageAssetResult, String> {
    let extension = image_extension(&mime_type, &file_name)
        .ok_or_else(|| "Only JPG, PNG, WEBP, and GIF images are supported.".to_string())?;
    let bytes = BASE64
        .decode(data_base64.trim())
        .map_err(|error| format!("Invalid image payload: {error}"))?;

    if bytes.len() > MAX_IMAGE_SIZE_BYTES {
        return Err("Image must be 5MB or smaller.".to_string());
    }

    if bytes.is_empty() {
        return Err("Image payload is empty.".to_string());
    }

    let safe_project_id = sanitize_asset_segment(&project_id, "project");
    let safe_entity_id = sanitize_asset_segment(&entity_id, "asset");
    let safe_scope = match scope.as_str() {
        "characters" => "characters",
        "locations" => "locations",
        "worldbuilding" => "worldbuilding",
        _ => return Err("Unsupported project asset scope.".to_string()),
    };
    let file_name = format!("{}-{}.{}", safe_entity_id, timestamp_millis(), extension);
    let file_path = desktop_data_dir(&app)?
        .join(PROJECT_ASSETS_DIR)
        .join(&safe_project_id)
        .join(safe_scope)
        .join(&file_name);

    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("Failed to create project asset directory: {error}"))?;
    }

    fs::write(&file_path, bytes)
        .map_err(|error| format!("Failed to write project image asset: {error}"))?;

    Ok(ProjectImageAssetResult {
        file_path: file_path.display().to_string(),
        public_path: format!(
            "/project-assets/{}/{}/{}",
            safe_project_id, safe_scope, file_name
        ),
    })
}

#[tauri::command]
fn project_data_dir(
    app: tauri::AppHandle,
    project_id: String,
) -> Result<ProjectDataDirResult, String> {
    let safe_project_id = sanitize_asset_segment(&project_id, "project");
    let project_dir = desktop_data_dir(&app)?
        .join("projects")
        .join(safe_project_id);

    fs::create_dir_all(&project_dir)
        .map_err(|error| format!("Failed to create project data directory: {error}"))?;

    Ok(ProjectDataDirResult {
        path: project_dir.display().to_string(),
    })
}

#[tauri::command]
fn save_project_export_file(
    app: tauri::AppHandle,
    project_id: String,
    file_name: String,
    target_path: Option<String>,
    data_base64: String,
) -> Result<ProjectExportFileResult, String> {
    let bytes = BASE64
        .decode(data_base64.trim())
        .map_err(|error| format!("Invalid export payload: {error}"))?;

    if bytes.is_empty() {
        return Err("Export payload is empty.".to_string());
    }

    if bytes.len() > MAX_EXPORT_SIZE_BYTES {
        return Err("Export file must be 80MB or smaller.".to_string());
    }

    let safe_project_id = sanitize_asset_segment(&project_id, "project");
    let file_path = if let Some(target_path) = target_path
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
    {
        ensure_export_extension(PathBuf::from(target_path), &file_name)
    } else {
        let safe_file_name = sanitize_export_file_name(&file_name);
        desktop_data_dir(&app)?
            .join(PROJECT_EXPORTS_DIR)
            .join(&safe_project_id)
            .join(safe_file_name)
    };
    let export_dir = file_path
        .parent()
        .ok_or_else(|| "Export target must have a parent directory.".to_string())?
        .to_path_buf();

    fs::create_dir_all(&export_dir)
        .map_err(|error| format!("Failed to create export directory: {error}"))?;
    fs::write(&file_path, bytes)
        .map_err(|error| format!("Failed to write project export: {error}"))?;

    Ok(ProjectExportFileResult {
        directory_path: export_dir.display().to_string(),
        file_path: file_path.display().to_string(),
    })
}

#[tauri::command]
fn read_text_file(path: String) -> Result<TextFileImportResult, String> {
    let file_path = PathBuf::from(path.trim());

    if !file_path.is_file() {
        return Err("Selected path is not a readable file.".to_string());
    }

    let extension = file_path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.to_ascii_lowercase())
        .unwrap_or_default();

    if !matches!(extension.as_str(), "txt" | "md" | "markdown") {
        return Err("Only TXT, MD, and Markdown files can be imported into Research.".to_string());
    }

    let metadata = fs::metadata(&file_path)
        .map_err(|error| format!("Failed to inspect selected text file: {error}"))?;

    if metadata.len() > MAX_TEXT_IMPORT_SIZE_BYTES {
        return Err("Research text imports must be 2MB or smaller.".to_string());
    }

    let content = fs::read_to_string(&file_path)
        .map_err(|error| format!("Failed to read selected text file as UTF-8: {error}"))?;
    let file_name = file_path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("Imported Research")
        .to_string();

    Ok(TextFileImportResult {
        content,
        file_name,
        file_path: file_path.display().to_string(),
    })
}

#[tauri::command]
fn open_path_in_file_manager(path: String) -> Result<(), String> {
    let raw_path = path.trim();

    if raw_path.is_empty() {
        return Err("Path is empty.".to_string());
    }

    let requested_path = PathBuf::from(raw_path);
    let metadata = fs::metadata(&requested_path)
        .map_err(|error| format!("Path does not exist or cannot be opened: {error}"))?;
    let target_path = requested_path
        .canonicalize()
        .map_err(|error| format!("Failed to resolve path before opening it: {error}"))?;

    #[cfg(target_os = "windows")]
    {
        let mut command = Command::new("explorer.exe");

        if metadata.is_file() {
            command.arg(format!("/select,{}", target_path.display()));
        } else {
            command.arg(&target_path);
        }

        command
            .spawn()
            .map_err(|error| format!("Failed to open Windows File Explorer: {error}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        let mut command = Command::new("open");

        if metadata.is_file() {
            command.arg("-R").arg(&target_path);
        } else {
            command.arg(&target_path);
        }

        command
            .spawn()
            .map_err(|error| format!("Failed to open Finder: {error}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let open_target = if metadata.is_file() {
            target_path
                .parent()
                .map(|value| value.to_path_buf())
                .unwrap_or(target_path)
        } else {
            target_path
        };

        Command::new("xdg-open")
            .arg(open_target)
            .spawn()
            .map_err(|error| format!("Failed to open file manager: {error}"))?;
    }

    Ok(())
}

/// The guide is intentionally opened as a bundled static file instead of a
/// local Next route. This keeps it usable offline and prevents
/// the default browser from being sent to the desktop sidecar's localhost URL.
#[tauri::command]
fn open_novel_writing_tutorial(app: tauri::AppHandle) -> Result<(), String> {
    let tutorial_path = sidecar_assets_root(&app)?.join(NOVEL_WRITING_TUTORIAL_PATH);

    if !tutorial_path.is_file() {
        return Err(format!(
            "KamiNoval tutorial is missing from the bundled runtime: {}",
            tutorial_path.display()
        ));
    }

    app.opener()
        .open_path(tutorial_path.display().to_string(), None::<&str>)
        .map_err(|error| format!("Failed to open KamiNoval tutorial: {error}"))
}

fn web_runtime_url() -> String {
    format!("http://{WEB_RUNTIME_HOST}:{WEB_RUNTIME_PORT}{WEB_RUNTIME_PATH}")
}

fn web_runtime_health_url() -> String {
    format!("http://{WEB_RUNTIME_HOST}:{WEB_RUNTIME_PORT}{WEB_RUNTIME_HEALTH_PATH}")
}

fn local_settings_file(app: &tauri::AppHandle) -> Option<PathBuf> {
    let runtime_data_dir = app.try_state::<WebRuntimeState>().and_then(|state| {
        state.process.lock().ok().and_then(|guard| {
            guard
                .as_ref()
                .map(|process| PathBuf::from(&process.data_dir))
        })
    });

    let data_dir = runtime_data_dir.or_else(|| match web_runtime_launcher() {
        WebRuntimeLauncher::Pnpm => Some(workspace_root().join("data")),
        WebRuntimeLauncher::ShellSidecar => desktop_data_dir(app).ok(),
    })?;

    Some(data_dir.join("settings").join("local-app-settings.json"))
}

fn close_action(app: &tauri::AppHandle) -> String {
    let Some(settings_file) = local_settings_file(app) else {
        return DEFAULT_CLOSE_ACTION.to_string();
    };
    let Ok(raw) = fs::read_to_string(settings_file) else {
        return DEFAULT_CLOSE_ACTION.to_string();
    };
    let Ok(settings) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return DEFAULT_CLOSE_ACTION.to_string();
    };

    close_action_from_settings(&settings)
}

fn close_action_from_settings(settings: &serde_json::Value) -> String {
    settings
        .get("closeAction")
        .and_then(|value| value.as_str())
        .filter(|value| matches!(*value, "ask" | "quit" | "tray"))
        .unwrap_or(DEFAULT_CLOSE_ACTION)
        .to_string()
}

fn local_setting_bool(app: &tauri::AppHandle, key: &str, fallback: bool) -> bool {
    let Some(settings_file) = local_settings_file(app) else {
        return fallback;
    };
    let Ok(raw) = fs::read_to_string(settings_file) else {
        return fallback;
    };
    let Ok(settings) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return fallback;
    };

    settings
        .get(key)
        .and_then(|value| value.as_bool())
        .unwrap_or(fallback)
}

fn should_supervise_web_runtime() -> bool {
    let override_value = env::var("KAMINOVAL_DESKTOP_SUPERVISE_WEB").ok();

    if cfg!(debug_assertions) {
        return override_value.as_deref() == Some("1");
    }

    override_value.as_deref() != Some("0")
}

fn web_runtime_launcher() -> WebRuntimeLauncher {
    match env::var("KAMINOVAL_DESKTOP_WEB_RUNTIME_LAUNCHER")
        .ok()
        .as_deref()
    {
        Some("pnpm") => WebRuntimeLauncher::Pnpm,
        Some("shell-sidecar") => WebRuntimeLauncher::ShellSidecar,
        // Packaged builds must use the bundled Node carrier. Falling back to
        // pnpm starts a visible console window.
        _ if cfg!(debug_assertions) => WebRuntimeLauncher::Pnpm,
        _ => WebRuntimeLauncher::ShellSidecar,
    }
}

fn workspace_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..")
}

fn desktop_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if let Ok(data_dir) = env::var("KAMINOVAL_DATA_DIR") {
        return Ok(PathBuf::from(data_dir));
    }

    if cfg!(debug_assertions) {
        return Ok(workspace_root().join("data"));
    }

    app.path()
        .app_data_dir()
        .map_err(|error| format!("Failed to resolve KamiNoval data directory: {error}"))
}

fn web_runtime_addr() -> SocketAddr {
    SocketAddr::from(([127, 0, 0, 1], WEB_RUNTIME_PORT))
}

fn decode_chunked_http_body(body: &str) -> Result<String, String> {
    let mut remaining = body.as_bytes();
    let mut decoded = Vec::new();

    loop {
        let size_line_end = remaining
            .windows(2)
            .position(|window| window == b"\r\n")
            .ok_or_else(|| "KamiNoval runtime health chunk size was incomplete.".to_string())?;
        let size_text = std::str::from_utf8(&remaining[..size_line_end])
            .map_err(|error| format!("KamiNoval runtime health chunk size was invalid: {error}"))?
            .split(';')
            .next()
            .unwrap_or_default()
            .trim();
        let size = usize::from_str_radix(size_text, 16)
            .map_err(|error| format!("KamiNoval runtime health chunk size was invalid: {error}"))?;
        remaining = &remaining[size_line_end + 2..];

        if size == 0 {
            return String::from_utf8(decoded)
                .map_err(|error| format!("KamiNoval runtime health body was not UTF-8: {error}"));
        }

        if remaining.len() < size + 2 || &remaining[size..size + 2] != b"\r\n" {
            return Err("KamiNoval runtime health chunk was incomplete.".to_string());
        }
        decoded.extend_from_slice(&remaining[..size]);
        remaining = &remaining[size + 2..];
    }
}

fn parse_web_runtime_health_response(response: &str) -> Result<WebRuntimeHealth, String> {
    let (headers, body) = response
        .split_once("\r\n\r\n")
        .ok_or_else(|| "KamiNoval runtime health response was incomplete.".to_string())?;
    let status_line = headers.lines().next().unwrap_or_default();

    if !status_line.contains(" 200 ") {
        return Err(format!(
            "KamiNoval runtime health request returned {status_line}."
        ));
    }

    let body = if headers.lines().any(|line| {
        line.split_once(':').is_some_and(|(name, value)| {
            name.trim().eq_ignore_ascii_case("transfer-encoding")
                && value
                    .split(',')
                    .any(|encoding| encoding.trim().eq_ignore_ascii_case("chunked"))
        })
    }) {
        decode_chunked_http_body(body)?
    } else {
        body.to_string()
    };

    serde_json::from_str(&body)
        .map_err(|error| format!("KamiNoval runtime health response was invalid: {error}"))
}

fn web_runtime_health() -> Result<WebRuntimeHealth, String> {
    let mut stream = TcpStream::connect_timeout(&web_runtime_addr(), WEB_RUNTIME_HEALTH_TIMEOUT)
        .map_err(|error| {
            format!(
                "Could not connect to KamiNoval runtime health endpoint {}: {error}",
                web_runtime_health_url()
            )
        })?;
    stream
        .set_read_timeout(Some(WEB_RUNTIME_HEALTH_TIMEOUT))
        .map_err(|error| {
            format!("Could not configure KamiNoval runtime health read timeout: {error}")
        })?;
    stream
        .set_write_timeout(Some(WEB_RUNTIME_HEALTH_TIMEOUT))
        .map_err(|error| {
            format!("Could not configure KamiNoval runtime health write timeout: {error}")
        })?;
    stream
        .write_all(
            format!(
                "GET {WEB_RUNTIME_HEALTH_PATH} HTTP/1.1\r\nHost: {WEB_RUNTIME_HOST}:{WEB_RUNTIME_PORT}\r\nConnection: close\r\n\r\n"
            )
            .as_bytes(),
        )
        .map_err(|error| format!("Could not request KamiNoval runtime health: {error}"))?;

    let mut response = String::new();
    stream
        .read_to_string(&mut response)
        .map_err(|error| format!("Could not read KamiNoval runtime health: {error}"))?;
    parse_web_runtime_health_response(&response)
}

fn is_expected_web_runtime(health: &WebRuntimeHealth) -> bool {
    health.runtime == WEB_RUNTIME_SERVICE_NAME && health.app_version == env!("CARGO_PKG_VERSION")
}

fn is_web_runtime_port_occupied() -> bool {
    TcpStream::connect_timeout(&web_runtime_addr(), Duration::from_millis(300)).is_ok()
}

fn is_web_runtime_ready() -> bool {
    check_web_runtime_health().is_ok()
}

fn check_web_runtime_health() -> Result<(), String> {
    let health = web_runtime_health()?;
    if is_expected_web_runtime(&health) {
        return Ok(());
    }

    Err(format!(
        "Unexpected KamiNoval runtime identity: runtime={}, appVersion={}, expectedRuntime={}, expectedAppVersion={}",
        health.runtime,
        health.app_version,
        WEB_RUNTIME_SERVICE_NAME,
        env!("CARGO_PKG_VERSION")
    ))
}

#[cfg(target_os = "windows")]
fn runtime_listener_process_id() -> Result<Option<u32>, String> {
    let output = Command::new("netstat")
        .args(["-ano", "-p", "tcp"])
        .output()
        .map_err(|error| format!("Failed to inspect the KamiNoval runtime port: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "Failed to inspect the KamiNoval runtime port: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }

    let local_port = format!(":{WEB_RUNTIME_PORT}");
    for line in String::from_utf8_lossy(&output.stdout).lines() {
        let fields = line.split_whitespace().collect::<Vec<_>>();
        if fields.len() < 5
            || !fields[0].eq_ignore_ascii_case("tcp")
            || !fields[1].ends_with(&local_port)
            || !fields[3].eq_ignore_ascii_case("listening")
        {
            continue;
        }

        if let Ok(process_id) = fields[4].parse::<u32>() {
            return Ok(Some(process_id));
        }
    }

    Ok(None)
}

#[cfg(target_os = "windows")]
fn terminate_stale_web_runtime() -> Result<(), String> {
    let Some(process_id) = runtime_listener_process_id()? else {
        return Ok(());
    };
    let process = Command::new("tasklist")
        .args(["/FI", &format!("PID eq {process_id}"), "/FO", "CSV", "/NH"])
        .output()
        .map_err(|error| {
            format!("Failed to inspect the process on the KamiNoval runtime port: {error}")
        })?;
    let process_name = String::from_utf8_lossy(&process.stdout).to_ascii_lowercase();

    if !process.status.success() || !process_name.contains(WEB_RUNTIME_SERVICE_NAME) {
        return Err(format!(
            "Port {WEB_RUNTIME_PORT} is occupied by another process. Close that process, then reopen KamiNoval."
        ));
    }

    let status = Command::new("taskkill")
        .args(["/PID", &process_id.to_string(), "/T", "/F"])
        .status()
        .map_err(|error| format!("Failed to stop stale KamiNoval runtime: {error}"))?;
    if !status.success() {
        return Err(format!(
            "Failed to stop stale KamiNoval runtime process {process_id}."
        ));
    }

    let started_at = Instant::now();
    while started_at.elapsed() < Duration::from_secs(3) {
        if !is_web_runtime_port_occupied() {
            return Ok(());
        }
        thread::sleep(Duration::from_millis(100));
    }

    Err(format!(
        "Stale KamiNoval runtime process {process_id} did not release port {WEB_RUNTIME_PORT}."
    ))
}

#[cfg(not(target_os = "windows"))]
fn terminate_stale_web_runtime() -> Result<(), String> {
    Err(format!(
        "Port {WEB_RUNTIME_PORT} is occupied by an incompatible local service. Close it, then reopen KamiNoval."
    ))
}

fn wait_for_web_runtime(child: &mut Child) -> Result<(), String> {
    let started_at = Instant::now();

    while started_at.elapsed() < WEB_RUNTIME_START_TIMEOUT {
        if is_web_runtime_ready() {
            return Ok(());
        }

        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("Failed to check web runtime process: {error}"))?
        {
            return Err(format!(
                "KamiNoval web runtime exited before becoming ready: {status}"
            ));
        }

        thread::sleep(Duration::from_millis(250));
    }

    Err(format!(
        "Timed out waiting for KamiNoval web runtime at {}",
        web_runtime_url()
    ))
}

fn start_web_runtime(app: &tauri::AppHandle) -> Result<Option<WebRuntimeProcess>, String> {
    if is_web_runtime_port_occupied() {
        match web_runtime_health() {
            Ok(health) if is_expected_web_runtime(&health) => {
                println!("Replacing an orphaned KamiNoval web runtime on port {WEB_RUNTIME_PORT}.");
            }
            Ok(health) if health.runtime == WEB_RUNTIME_SERVICE_NAME => {
                eprintln!(
                    "Replacing an incompatible KamiNoval web runtime {} on port {WEB_RUNTIME_PORT}.",
                    health.app_version
                );
            }
            Ok(_) | Err(_) => {
                eprintln!("Port {WEB_RUNTIME_PORT} did not provide a valid KamiNoval runtime health response.");
            }
        }
        terminate_stale_web_runtime()?;
    }

    match web_runtime_launcher() {
        WebRuntimeLauncher::Pnpm => start_pnpm_web_runtime(),
        WebRuntimeLauncher::ShellSidecar => start_shell_sidecar_web_runtime(app),
    }
}

fn start_pnpm_web_runtime() -> Result<Option<WebRuntimeProcess>, String> {
    let mut command = if cfg!(target_os = "windows") {
        let mut command =
            Command::new(env::var("ComSpec").unwrap_or_else(|_| "cmd.exe".to_string()));
        command.args([
            "/d",
            "/s",
            "/c",
            "pnpm",
            "--filter",
            "@kaminoval/desktop",
            "serve:web",
        ]);
        command
    } else {
        let mut command = Command::new("pnpm");
        command.args(["--filter", "@kaminoval/desktop", "serve:web"]);
        command
    };
    let data_dir = workspace_root().join("data");

    command
        .current_dir(workspace_root())
        .env("KAMINOVAL_DESKTOP_HOST", WEB_RUNTIME_HOST)
        .env("KAMINOVAL_DESKTOP_PORT", WEB_RUNTIME_PORT.to_string())
        .env("KAMINOVAL_DESKTOP_APP_VERSION", env!("CARGO_PKG_VERSION"))
        .env("KAMINOVAL_DATA_DIR", data_dir.as_os_str())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit());

    let mut child = command
        .spawn()
        .map_err(|error| format!("Failed to start KamiNoval web runtime: {error}"))?;
    let process_id = Some(child.id());
    let started_at_millis = timestamp_millis();

    wait_for_web_runtime(&mut child)?;

    Ok(Some(WebRuntimeProcess {
        assets_root: None,
        child: WebRuntimeChild::Pnpm(child),
        data_dir: data_dir.display().to_string(),
        exit: Arc::new(Mutex::new(None)),
        process_id,
        started_at_millis,
    }))
}

fn sidecar_assets_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let bundled_assets = app
        .path()
        .resolve(WEB_RUNTIME_SIDECAR_ASSETS_DIR, BaseDirectory::Resource)
        .map_err(|error| format!("Failed to resolve bundled sidecar assets: {error}"))?;

    if bundled_assets.join(WEB_RUNTIME_SIDECAR_LAUNCHER).is_file() {
        return Ok(bundled_assets);
    }

    let development_assets = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("binaries")
        .join(WEB_RUNTIME_SIDECAR_ASSETS_DIR);

    if development_assets
        .join(WEB_RUNTIME_SIDECAR_LAUNCHER)
        .is_file()
    {
        return Ok(development_assets);
    }

    Err(format!(
        "KamiNoval sidecar assets are missing. Run `pnpm --filter @kaminoval/web build` and `pnpm --filter @kaminoval/desktop sidecar:prepare`. Checked: {} and {}",
        bundled_assets.display(),
        development_assets.display()
    ))
}

fn wait_for_web_runtime_ready() -> Result<(), String> {
    let started_at = Instant::now();

    while started_at.elapsed() < WEB_RUNTIME_START_TIMEOUT {
        if is_web_runtime_ready() {
            return Ok(());
        }

        thread::sleep(Duration::from_millis(250));
    }

    Err(format!(
        "Timed out waiting for KamiNoval web runtime at {}",
        web_runtime_url()
    ))
}

fn start_shell_sidecar_web_runtime(
    app: &tauri::AppHandle,
) -> Result<Option<WebRuntimeProcess>, String> {
    let assets_root = sidecar_assets_root(app)?;
    let data_dir = desktop_data_dir(app)?;
    let started_at_millis = timestamp_millis();
    let sidecar_log_path = data_dir.join("logs").join("web-runtime.log");
    let exit = Arc::new(Mutex::new(None));

    if let Some(parent) = sidecar_log_path.parent() {
        if let Err(error) = fs::create_dir_all(parent) {
            eprintln!("Failed to create KamiNoval runtime log directory: {error}");
        }
    }

    let (mut rx, child) = app
        .shell()
        .sidecar(WEB_RUNTIME_SIDECAR_NAME)
        .map_err(|error| {
            format!("Failed to create KamiNoval web runtime sidecar command: {error}")
        })?
        // The sidecar runs with `assets_root` as its working directory. Pass
        // just the launcher file name so Windows does not split its absolute
        // drive path while constructing the Node sidecar command line.
        .arg(WEB_RUNTIME_SIDECAR_LAUNCHER)
        .current_dir(&assets_root)
        .env("KAMINOVAL_WEB_RUNTIME_ASSETS", assets_root.as_os_str())
        .env("KAMINOVAL_DESKTOP_HOST", WEB_RUNTIME_HOST)
        .env("KAMINOVAL_DESKTOP_PORT", WEB_RUNTIME_PORT.to_string())
        .env("KAMINOVAL_DESKTOP_APP_VERSION", env!("CARGO_PKG_VERSION"))
        .env("KAMINOVAL_DATA_DIR", data_dir.as_os_str())
        .env("NODE_ENV", "production")
        .spawn()
        .map_err(|error| format!("Failed to spawn KamiNoval web runtime sidecar: {error}"))?;

    let event_exit = Arc::clone(&exit);
    tauri::async_runtime::spawn(async move {
        let mut log = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&sidecar_log_path)
            .ok();
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(line) => {
                    let message = String::from_utf8_lossy(&line);
                    println!("[KamiNoval sidecar] {message}");
                    if let Some(file) = log.as_mut() {
                        let _ = writeln!(
                            file,
                            "[{}][stdout] {}",
                            timestamp_millis(),
                            message.trim_end()
                        );
                    }
                }
                CommandEvent::Stderr(line) => {
                    let message = String::from_utf8_lossy(&line);
                    eprintln!("[KamiNoval sidecar] {message}");
                    if let Some(file) = log.as_mut() {
                        let _ = writeln!(
                            file,
                            "[{}][stderr] {}",
                            timestamp_millis(),
                            message.trim_end()
                        );
                    }
                }
                CommandEvent::Terminated(payload) => {
                    let process_exit = WebRuntimeExit {
                        code: payload.code,
                        signal: payload.signal,
                    };
                    if let Ok(mut guard) = event_exit.lock() {
                        *guard = Some(process_exit.clone());
                    }
                    if let Some(file) = log.as_mut() {
                        let _ = writeln!(
                            file,
                            "[{}][terminated] {}",
                            timestamp_millis(),
                            process_exit.reason()
                        );
                    }
                }
                CommandEvent::Error(error) => {
                    if let Some(file) = log.as_mut() {
                        let _ = writeln!(file, "[{}][process-error] {error}", timestamp_millis());
                    }
                }
                _ => {}
            }
        }
    });

    let child = if let Err(error) = wait_for_web_runtime_ready() {
        let _ = child.kill();
        return Err(error);
    } else {
        child
    };
    let process_id = Some(child.pid());

    Ok(Some(WebRuntimeProcess {
        assets_root: Some(assets_root.display().to_string()),
        child: WebRuntimeChild::ShellSidecar(child),
        data_dir: data_dir.display().to_string(),
        exit,
        process_id,
        started_at_millis,
    }))
}

fn image_extension(mime_type: &str, file_name: &str) -> Option<&'static str> {
    match mime_type {
        "image/jpeg" => Some("jpg"),
        "image/png" => Some("png"),
        "image/webp" => Some("webp"),
        "image/gif" => Some("gif"),
        _ => {
            let extension = file_name.rsplit('.').next()?.to_ascii_lowercase();
            match extension.as_str() {
                "jpg" | "jpeg" => Some("jpg"),
                "png" => Some("png"),
                "webp" => Some("webp"),
                "gif" => Some("gif"),
                _ => None,
            }
        }
    }
}

fn sanitize_asset_segment(value: &str, fallback: &str) -> String {
    let mut sanitized = String::new();
    let mut previous_dash = false;

    for character in value.trim().to_ascii_lowercase().chars() {
        let next = if character.is_ascii_alphanumeric() || character == '_' {
            Some(character)
        } else if character == '-' || character.is_ascii_whitespace() {
            Some('-')
        } else {
            None
        };

        if let Some(next) = next {
            if next == '-' {
                if !previous_dash && !sanitized.is_empty() {
                    sanitized.push(next);
                }
                previous_dash = true;
            } else {
                sanitized.push(next);
                previous_dash = false;
            }
        }
    }

    while sanitized.ends_with('-') {
        sanitized.pop();
    }

    if sanitized.is_empty() {
        fallback.to_string()
    } else {
        sanitized
    }
}

fn sanitize_export_file_name(value: &str) -> String {
    let base_name = value.rsplit(['/', '\\']).next().unwrap_or(value).trim();
    let extension = export_file_extension(base_name);
    let stem = base_name
        .strip_suffix(&format!(".{extension}"))
        .or_else(|| base_name.strip_suffix(&format!(".{}", extension.to_ascii_uppercase())))
        .unwrap_or(base_name);
    let safe_stem = sanitize_asset_segment(stem, "kaminoval-project-export");

    format!("{safe_stem}.{extension}")
}

fn export_file_extension(value: &str) -> &'static str {
    match value
        .rsplit_once('.')
        .map(|(_, extension)| extension.to_ascii_lowercase())
        .as_deref()
    {
        Some("json") => "json",
        Some("md") | Some("markdown") => "md",
        Some("txt") => "txt",
        _ => "zip",
    }
}

fn ensure_export_extension(path: PathBuf, file_name: &str) -> PathBuf {
    let mut next = path;
    next.set_extension(export_file_extension(file_name));
    next
}

fn timestamp_millis() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}

fn runtime_guardian_log_line(
    timestamp_millis: u128,
    event: &str,
    restart_count: u64,
    consecutive_health_failures: u32,
    reason: &str,
    process_exit: Option<&WebRuntimeExit>,
) -> String {
    serde_json::to_string(&serde_json::json!({
        "timestampMillis": timestamp_millis,
        "event": event,
        "restartCount": restart_count,
        "consecutiveHealthFailures": consecutive_health_failures,
        "reason": reason,
        "exitCode": process_exit.and_then(|exit| exit.code),
        "signal": process_exit.and_then(|exit| exit.signal),
    }))
    .unwrap_or_else(|error| {
        format!(
            "{{\"timestampMillis\":{timestamp_millis},\"event\":\"log-serialization-failed\",\"reason\":\"{error}\"}}"
        )
    })
}

fn record_runtime_guardian_event(
    app: &tauri::AppHandle,
    event: &str,
    restart_count: u64,
    consecutive_health_failures: u32,
    reason: &str,
    process_exit: Option<&WebRuntimeExit>,
) {
    let Ok(log_dir) = app.path().app_data_dir().map(|dir| dir.join("logs")) else {
        return;
    };
    if fs::create_dir_all(&log_dir).is_err() {
        return;
    }
    let Ok(mut file) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_dir.join(WEB_RUNTIME_GUARDIAN_LOG))
    else {
        return;
    };
    let line = runtime_guardian_log_line(
        timestamp_millis(),
        event,
        restart_count,
        consecutive_health_failures,
        reason,
        process_exit,
    );
    let _ = writeln!(file, "{line}");
}

fn take_web_runtime_exit(app: &tauri::AppHandle) -> Option<WebRuntimeExit> {
    let state = app.try_state::<WebRuntimeState>()?;
    let Ok(mut guard) = state.process.lock() else {
        return None;
    };
    let process = guard.as_mut()?;

    match &mut process.child {
        WebRuntimeChild::Pnpm(child) => {
            child
                .try_wait()
                .ok()
                .flatten()
                .map(|status| WebRuntimeExit {
                    code: status.code(),
                    signal: None,
                })
        }
        WebRuntimeChild::ShellSidecar(_) => {
            process.exit.lock().ok().and_then(|mut exit| exit.take())
        }
    }
}

fn stop_web_runtime_process(app: &tauri::AppHandle) {
    let Some(state) = app.try_state::<WebRuntimeState>() else {
        return;
    };
    let Ok(mut guard) = state.process.lock() else {
        return;
    };

    if let Some(process) = guard.take() {
        process.child.kill();
    }
}

fn stop_web_runtime(app: &tauri::AppHandle) {
    let Some(state) = app.try_state::<WebRuntimeState>() else {
        return;
    };
    state.shutdown_requested.store(true, Ordering::SeqCst);
    let Ok(_restart_guard) = state.restart_lock.lock() else {
        return;
    };
    stop_web_runtime_process(app);
}

fn restart_web_runtime_process(
    app: &tauri::AppHandle,
    skip_if_healthy: bool,
) -> Result<bool, String> {
    let state = app
        .try_state::<WebRuntimeState>()
        .ok_or_else(|| "KamiNoval web runtime state is not available.".to_string())?;
    let _restart_guard = state
        .restart_lock
        .lock()
        .map_err(|_| "Failed to lock KamiNoval web runtime restart state.".to_string())?;

    if state.shutdown_requested.load(Ordering::SeqCst) {
        return Err("KamiNoval is shutting down; local runtime restart was cancelled.".to_string());
    }
    if skip_if_healthy && check_web_runtime_health().is_ok() {
        return Ok(false);
    }

    stop_web_runtime_process(app);
    thread::sleep(Duration::from_millis(300));
    let process = start_web_runtime(app)?;
    let mut guard = state
        .process
        .lock()
        .map_err(|_| "Failed to lock KamiNoval web runtime state.".to_string())?;
    *guard = process;

    Ok(true)
}

fn start_web_runtime_watchdog(app: tauri::AppHandle) {
    let thread_app = app.clone();
    let spawn_result = thread::Builder::new()
        .name("kaminoval-runtime-watchdog".to_string())
        .spawn(move || {
            let mut watchdog =
                WebRuntimeWatchdog::new(WEB_RUNTIME_WATCHDOG_FAILURE_THRESHOLD);
            record_runtime_guardian_event(
                &thread_app,
                "watchdog-started",
                0,
                0,
                "local runtime watchdog is active",
                None,
            );

            loop {
                thread::sleep(WEB_RUNTIME_WATCHDOG_INTERVAL);
                let shutdown_requested = thread_app
                    .try_state::<WebRuntimeState>()
                    .map(|state| state.shutdown_requested.load(Ordering::SeqCst));
                if shutdown_requested.is_none() || shutdown_requested == Some(true) {
                    return;
                }

                let process_exit = take_web_runtime_exit(&thread_app);
                let (failure_count, trigger_reason, restart_exit) =
                    if let Some(process_exit) = process_exit {
                        let reason = process_exit.reason();
                        record_runtime_guardian_event(
                            &thread_app,
                            "runtime-exited",
                            watchdog.restart_count,
                            watchdog.consecutive_failures(),
                            &reason,
                            Some(&process_exit),
                        );
                        (
                            watchdog.consecutive_failures(),
                            Some(reason),
                            Some(process_exit),
                        )
                    } else {
                        let previous_failures = watchdog.consecutive_failures();
                        let health_result = check_web_runtime_health();
                        let health_failure = health_result.as_ref().err().cloned();
                        match watchdog.record_health_result(health_result) {
                            WebRuntimeWatchdogDecision::Healthy => {
                                if previous_failures > 0 {
                                    record_runtime_guardian_event(
                                        &thread_app,
                                        "health-restored",
                                        watchdog.restart_count,
                                        0,
                                        "local runtime health recovered before restart",
                                        None,
                                    );
                                }
                                continue;
                            }
                            WebRuntimeWatchdogDecision::Wait {
                                consecutive_failures,
                            } => {
                                record_runtime_guardian_event(
                                    &thread_app,
                                    "health-check-failed",
                                    watchdog.restart_count,
                                    consecutive_failures,
                                    health_failure.as_deref().unwrap_or("unknown health failure"),
                                    None,
                                );
                                continue;
                            }
                            WebRuntimeWatchdogDecision::Restart {
                                consecutive_failures,
                                reason,
                            } => (consecutive_failures, Some(reason), None),
                        }
                    };

                let Some(trigger_reason) = trigger_reason else {
                    continue;
                };
                let restart_count = watchdog.record_restart();
                record_runtime_guardian_event(
                    &thread_app,
                    "restart-attempt",
                    restart_count,
                    failure_count,
                    &trigger_reason,
                    restart_exit.as_ref(),
                );

                match restart_web_runtime_process(&thread_app, true) {
                    Ok(true) => record_runtime_guardian_event(
                        &thread_app,
                        "restart-succeeded",
                        restart_count,
                        failure_count,
                        &trigger_reason,
                        restart_exit.as_ref(),
                    ),
                    Ok(false) => record_runtime_guardian_event(
                        &thread_app,
                        "restart-skipped",
                        restart_count,
                        failure_count,
                        "local runtime recovered or was manually restarted before the watchdog acquired the restart lock",
                        restart_exit.as_ref(),
                    ),
                    Err(error) => record_runtime_guardian_event(
                        &thread_app,
                        "restart-failed",
                        restart_count,
                        failure_count,
                        &format!("{trigger_reason}; restart failed: {error}"),
                        restart_exit.as_ref(),
                    ),
                }
            }
        });

    if let Err(error) = spawn_result {
        record_runtime_guardian_event(
            &app,
            "watchdog-start-failed",
            0,
            0,
            &format!("failed to start local runtime watchdog thread: {error}"),
            None,
        );
    }
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn create_main_window(app: &tauri::App) -> tauri::Result<()> {
    let runtime_url = web_runtime_url().parse().map_err(std::io::Error::other)?;

    WebviewWindowBuilder::new(app, "main", WebviewUrl::External(runtime_url))
        .title("KamiNoval")
        .inner_size(1440.0, 920.0)
        .min_inner_size(1100.0, 720.0)
        .resizable(true)
        .decorations(false)
        .visible(false)
        .fullscreen(false)
        .center()
        .transparent(true)
        .build()?;

    Ok(())
}

fn record_startup_stage(app: &tauri::AppHandle, stage: &str) {
    let Ok(log_dir) = app.path().app_data_dir().map(|dir| dir.join("logs")) else {
        return;
    };
    if fs::create_dir_all(&log_dir).is_err() {
        return;
    }
    let Ok(mut file) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_dir.join("desktop-startup.log"))
    else {
        return;
    };

    let _ = writeln!(file, "[{}] {stage}", timestamp_millis());
}

fn hide_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

fn recover_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let destination = serde_json::to_string(&web_runtime_url())
            .unwrap_or_else(|_| "\"/projects\"".to_string());
        let _ = window.eval(format!("window.location.replace({destination});"));
    }
    show_main_window(app);
}

fn icon_for_system_theme(theme: &Theme, tray: bool) -> tauri::Result<Image<'static>> {
    let bytes = match (matches!(theme, Theme::Dark), tray) {
        (true, true) => DARK_TRAY_ICON,
        (true, false) => DARK_WINDOW_ICON,
        (false, true) => LIGHT_TRAY_ICON,
        (false, false) => LIGHT_WINDOW_ICON,
    };

    Image::from_bytes(bytes)
}

fn apply_system_icon_theme(app: &tauri::AppHandle, theme: &Theme) {
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(icon) = icon_for_system_theme(theme, false) {
            let _ = window.set_icon(icon);
        }
    }

    if let Some(tray) = app.tray_by_id("main-tray") {
        if let Ok(icon) = icon_for_system_theme(theme, true) {
            let _ = tray.set_icon(Some(icon));
        }
    }
}

fn setup_desktop_tray(app: &mut tauri::App) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(
        app,
        "open-main-window",
        "打开 KamiNoval",
        true,
        None::<&str>,
    )?;
    let hide_item = MenuItem::with_id(app, "hide-main-window", "隐藏到托盘", true, None::<&str>)?;
    let restart_item = MenuItem::with_id(
        app,
        "restart-web-runtime",
        "重启本地服务并恢复页面",
        true,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit-kaminoval", "退出 KamiNoval", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open_item, &hide_item, &restart_item, &quit_item])?;
    let system_theme = app
        .get_webview_window("main")
        .and_then(|window| window.theme().ok())
        .unwrap_or(Theme::Light);
    let tray_icon = icon_for_system_theme(&system_theme, true)?;

    TrayIconBuilder::with_id("main-tray")
        .icon(tray_icon)
        .tooltip("KamiNoval")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open-main-window" => show_main_window(app),
            "hide-main-window" => hide_main_window(app),
            "restart-web-runtime" => match restart_web_runtime(app.clone()) {
                Ok(_) => recover_main_window(app),
                Err(error) => eprintln!("Failed to restart KamiNoval local runtime: {error}"),
            },
            "quit-kaminoval" => {
                stop_web_runtime(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    apply_system_icon_theme(app.handle(), &system_theme);

    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            record_startup_stage(app.handle(), "startup: begin");
            app.handle()
                .plugin(tauri_plugin_window_state::Builder::default().build())
                .map_err(|error| {
                    record_startup_stage(
                        app.handle(),
                        &format!("startup: window-state plugin failed: {error}"),
                    );
                    std::io::Error::other(error)
                })?;
            record_startup_stage(app.handle(), "startup: window-state plugin ready");

            let child = if should_supervise_web_runtime() {
                start_web_runtime(app.handle()).map_err(|error| {
                    record_startup_stage(
                        app.handle(),
                        &format!("startup: web runtime failed: {error}"),
                    );
                    std::io::Error::other(error)
                })?
            } else {
                None
            };
            record_startup_stage(app.handle(), "startup: web runtime ready");

            app.manage(WebRuntimeState {
                launcher: web_runtime_launcher(),
                process: Mutex::new(child),
                restart_lock: Mutex::new(()),
                shutdown_requested: AtomicBool::new(false),
            });
            if should_supervise_web_runtime() {
                start_web_runtime_watchdog(app.handle().clone());
            }
            create_main_window(app).map_err(|error| {
                record_startup_stage(
                    app.handle(),
                    &format!("startup: main window failed: {error}"),
                );
                error
            })?;
            record_startup_stage(app.handle(), "startup: main window created");

            #[cfg(target_os = "windows")]
            apply_desktop_acrylic(app);

            if let Err(error) = setup_desktop_tray(app) {
                // The tray is a convenience feature. Some managed Windows
                // environments disable notification-area integration; that
                // must never prevent the primary desktop window from opening.
                record_startup_stage(
                    app.handle(),
                    &format!("startup: tray unavailable (continuing): {error}"),
                );
            } else {
                record_startup_stage(app.handle(), "startup: tray ready");
            }

            // The web application also calls `desktop_ui_ready` after
            // hydration, but that must not be the only path that reveals the
            // native window. A renderer-side failure (for example while
            // loading the workspace) previously left the process and tray
            // running with the main window permanently hidden.
            if !local_setting_bool(app.handle(), "startMinimized", false) {
                show_main_window(app.handle());
            }
            record_startup_stage(app.handle(), "startup: main window shown");

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::ThemeChanged(theme) => {
                apply_system_icon_theme(window.app_handle(), theme);
            }
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                match close_action(window.app_handle()).as_str() {
                    "quit" => {
                        stop_web_runtime(window.app_handle());
                        window.app_handle().exit(0);
                    }
                    "ask" => {
                        let _ = window.emit(CLOSE_REQUESTED_EVENT, ());
                    }
                    _ => {
                        let _ = window.hide();
                    }
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            desktop_info,
            desktop_ui_ready,
            open_novel_writing_tutorial,
            open_path_in_file_manager,
            project_data_dir,
            quit_app,
            read_text_file,
            save_project_export_file,
            save_project_image_asset,
            set_open_at_login,
            restart_web_runtime,
            web_runtime_status
        ])
        .run(tauri::generate_context!())
        .expect("failed to run KamiNoval desktop app");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runtime_health_requires_the_current_kaminoval_identity() {
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n\r\n{{\"runtime\":\"{WEB_RUNTIME_SERVICE_NAME}\",\"appVersion\":\"{}\"}}",
            env!("CARGO_PKG_VERSION")
        );

        let health = parse_web_runtime_health_response(&response).expect("valid health response");

        assert_eq!(health.runtime, WEB_RUNTIME_SERVICE_NAME);
        assert_eq!(health.app_version, env!("CARGO_PKG_VERSION"));
        assert!(is_expected_web_runtime(&health));
    }

    #[test]
    fn runtime_health_rejects_non_successful_or_incomplete_responses() {
        assert!(
            parse_web_runtime_health_response("HTTP/1.1 500 Internal Server Error\r\n\r\n{}")
                .is_err()
        );
        assert!(parse_web_runtime_health_response("HTTP/1.1 200 OK\r\n\r\nnot-json").is_err());
    }

    #[test]
    fn runtime_health_accepts_nextjs_chunked_response() {
        let response = format!(
            "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n39\r\n{{\"appVersion\":\"{}\",\"runtime\":\"{WEB_RUNTIME_SERVICE_NAME}\"}}\r\n0\r\n\r\n",
            env!("CARGO_PKG_VERSION")
        );

        let health = parse_web_runtime_health_response(&response)
            .expect("chunked Next.js health response should be accepted");

        assert!(is_expected_web_runtime(&health));
    }

    #[test]
    fn close_action_defaults_to_ask_when_the_setting_is_absent_or_invalid() {
        assert_eq!(close_action_from_settings(&serde_json::json!({})), "ask");
        assert_eq!(
            close_action_from_settings(&serde_json::json!({ "closeAction": "invalid" })),
            "ask"
        );
    }

    #[test]
    fn close_action_preserves_an_explicit_user_choice() {
        assert_eq!(
            close_action_from_settings(&serde_json::json!({ "closeAction": "quit" })),
            "quit"
        );
        assert_eq!(
            close_action_from_settings(&serde_json::json!({ "closeAction": "tray" })),
            "tray"
        );
    }

    #[test]
    fn runtime_watchdog_restarts_only_after_consecutive_health_failures() {
        let mut watchdog = WebRuntimeWatchdog::new(3);

        assert_eq!(
            watchdog.record_health_result(Err("first failure".to_string())),
            WebRuntimeWatchdogDecision::Wait {
                consecutive_failures: 1,
            }
        );
        assert_eq!(
            watchdog.record_health_result(Ok(())),
            WebRuntimeWatchdogDecision::Healthy
        );
        assert_eq!(
            watchdog.record_health_result(Err("second failure".to_string())),
            WebRuntimeWatchdogDecision::Wait {
                consecutive_failures: 1,
            }
        );
        assert_eq!(
            watchdog.record_health_result(Err("third failure".to_string())),
            WebRuntimeWatchdogDecision::Wait {
                consecutive_failures: 2,
            }
        );
        assert_eq!(
            watchdog.record_health_result(Err("fourth failure".to_string())),
            WebRuntimeWatchdogDecision::Restart {
                consecutive_failures: 3,
                reason: "fourth failure".to_string(),
            }
        );
    }

    #[test]
    fn runtime_watchdog_counts_restarts_and_resets_failures() {
        let mut watchdog = WebRuntimeWatchdog::new(2);
        let _ = watchdog.record_health_result(Err("unhealthy".to_string()));
        let _ = watchdog.record_health_result(Err("still unhealthy".to_string()));

        assert_eq!(watchdog.record_restart(), 1);
        assert_eq!(watchdog.consecutive_failures(), 0);
        assert_eq!(watchdog.record_restart(), 2);
    }

    #[test]
    fn runtime_exit_reason_includes_exit_code_and_signal() {
        let process_exit = WebRuntimeExit {
            code: Some(23),
            signal: Some(9),
        };

        assert_eq!(
            process_exit.reason(),
            "local runtime process exited (exit code 23, signal 9)"
        );
    }

    #[test]
    fn runtime_guardian_log_records_restart_context_and_exit_details() {
        let process_exit = WebRuntimeExit {
            code: Some(7),
            signal: None,
        };
        let line = runtime_guardian_log_line(
            1234,
            "restart-attempt",
            2,
            3,
            "health endpoint timed out",
            Some(&process_exit),
        );
        let entry: serde_json::Value = serde_json::from_str(&line).expect("valid JSON log line");

        assert_eq!(entry["timestampMillis"], 1234);
        assert_eq!(entry["event"], "restart-attempt");
        assert_eq!(entry["restartCount"], 2);
        assert_eq!(entry["consecutiveHealthFailures"], 3);
        assert_eq!(entry["reason"], "health endpoint timed out");
        assert_eq!(entry["exitCode"], 7);
        assert!(entry["signal"].is_null());
    }
}
