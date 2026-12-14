# KamiNoval Desktop

KamiNoval Desktop uses Tauri 2 to host the existing `@kaminoval/web` writing workspace. The first desktop phase keeps the product UI in the renderer and moves native capabilities into the Tauri host through commands, plugins, and capability allowlists.

This mirrors the useful part of the Kun-master desktop pattern:

- the native host owns windows, files, system integrations, runtime processes, and external links;
- the renderer only calls explicitly exposed APIs;
- API keys and provider calls stay behind the local server/runtime boundary.

## Development launch

Check the desktop toolchain first:

```bash
pnpm desktop:doctor
```

On Windows, if Rust is missing:

```bash
winget install Rustlang.Rustup
```

Restart PowerShell after installing Rust so `rustc` and `cargo` are available on `PATH`. The desktop scripts also auto-detect the default Rustup bin directory for the current user, which helps immediately after a fresh install.

```bash
pnpm desktop:dev
```

Tauri runs this before opening the window:

```bash
pnpm --filter @kaminoval/web dev
```

The development window loads:

```text
http://127.0.0.1:3000/projects
```

## Current desktop capabilities

- Tauri 2 application skeleton.
- Borderless main window configured for a Web custom titlebar.
- Desktop runtime bridge in the Web renderer:
  - `data-runtime="tauri"`
  - `window.kamiDesktop`
  - allowlisted local runtime requests for desktop diagnostics and AI readiness checks
  - safe external URL opening limited to `http:`, `https:`, and `mailto:`
  - local path opening limited to paths returned by KamiNoval desktop commands
  - native directory picker through `window.kamiDesktop.pickDirectory`
  - native project export save dialog through `window.kamiDesktop.pickProjectExportTarget`
  - native TXT / Markdown import through `window.kamiDesktop.importTextFile`
  - custom titlebar with local Web runtime status
- Tauri commands:
  - `desktop_info`
  - `project_data_dir`
  - `read_text_file`
  - `save_project_export_file`
  - `save_project_image_asset`
  - `web_runtime_status`
- Tauri 2 tray behavior:
  - startup shows the restored main window after window-state hydration;
  - the window close hides to tray;
  - the tray can open the main window, hide it again, or quit KamiNoval;
  - quitting from the tray stops the local Web runtime before exiting.
- Tauri plugins:
  - `tauri-plugin-dialog`
  - `tauri-plugin-opener`
  - `tauri-plugin-shell`
  - `tauri-plugin-window-state`
- Tauri capability allowlist:
  - `core:default`
  - `dialog:default`
  - `opener:default`
  - `shell:allow-spawn`
  - `shell:allow-execute`
  - `window-state:default`
- Tauri external binary:
  - `binaries/kaminoval-web-runtime`
- Packaged runtime resources:
  - `kaminoval-web-runtime-assets/`
- Desktop project shelf:
  - Notes, Research, and Trash are first-class project routes in the shared workbench sidebar;
  - Research can import local `.txt`, `.md`, and `.markdown` files through the Tauri dialog, with a browser file-input fallback for Web;
  - Trash stores restore snapshots for deleted characters and locations, and can restore archived notes or research items.
- Desktop writing assistant:
  - the manuscript editor owns document state while the assistant lives in a separate desktop panel;
  - the assistant API supports `text/event-stream` responses;
  - Anthropic and DeepSeek use provider-native streaming adapters;
  - renderer requests use `AbortController` and update one live assistant bubble as deltas arrive;
  - persisted assistant sessions are saved back into the project data per scene;
  - desktop runtime diagnostics expose safe AI provider/model readiness without leaking API keys;
  - the desktop runtime panel can actively probe the saved provider/model through the local runtime without exposing API keys;
  - the desktop runtime panel supports provider probing, can fetch upstream model lists with preset fallback and restart the local Web runtime;
  - the AI settings screen reuses the local model catalog for provider/model selection while still allowing manual model IDs;
  - provider calls receive the same cancellation signal so stopped requests can unwind through the local runtime boundary.

## Why this is not a static export

The current Web app uses server routes, server actions, local JSON storage, project resource folders, and AI provider proxy calls. A pure static export would remove those capabilities.

The desktop production shape is therefore:

```text
Tauri window -> http://127.0.0.1:3173/projects -> local Next standalone runtime
```

The local Next runtime runs as a Tauri-managed sidecar and continues to host Anthropic / DeepSeek routes, project JSON storage, and resource access.

## Local access

The workspace opens directly on the loopback interface. No registration, device identifier or remote update service is required. The local library stores resource imports and favorites under the workspace data directory.

Project images use the same URL shape in Web and Desktop:

```text
/project-assets/<projectId>/<characters|locations>/<file>
```

New uploads are stored under `KAMINOVAL_DATA_DIR/project-assets`. The Next runtime serves this shared data directory first and falls back to legacy `apps/web/public/project-assets` files for existing demo assets.

Desktop exports use the same host-owned file pattern: the renderer fetches the ZIP from `/projects/<projectId>/export`, opens a native Tauri save dialog, then calls `window.kamiDesktop.saveProjectExportFile`. The Rust host writes the archive to the selected `.zip` path. If the native dialog is unavailable, it falls back to:

```text
KAMINOVAL_DATA_DIR/exports/<projectId>/
```

and the renderer can open that directory through the Tauri opener plugin.

Research import follows the same host-owned pattern. In the desktop shell, the renderer opens a native file dialog through `window.kamiDesktop.importTextFile`, Rust validates that the selected file is UTF-8 text or Markdown and smaller than the import limit, then returns the text to the local Web runtime. The runtime persists it as a Research shelf item. On plain Web, the same button falls back to a local file input.

Trash restore is intentionally data-rich for desktop-style workflows. Deleting a character or location moves a snapshot into the Trash shelf, including enough relationship and scene-link metadata to restore it back into the project graph. Archiving a note or research item records its original shelf kind and restores it to the correct route.

## Local Web runtime

Build the Web app:

```bash
pnpm --filter @kaminoval/web build
```

Start the local runtime:

```bash
pnpm --filter @kaminoval/desktop serve:web
```

It launches:

```text
apps/web/.next/standalone/apps/web/server.js
```

and listens on:

```text
http://127.0.0.1:3173/projects
```

`serve:web` hydrates the standalone output with `.next/static`, `public`, and required Next runtime dependencies before launch.

## Windows build

Run these commands at the repository root with Rust, MSVC Build Tools, Windows SDK and WebView2 installed.

```powershell
pnpm --filter @kaminoval/desktop typecheck
pnpm --filter @kaminoval/desktop config:check
pnpm --filter @kaminoval/desktop build
pnpm --filter @kaminoval/desktop sidecar:smoke
```

The build produces a local NSIS installer in `apps/desktop/src-tauri/target/release/bundle/nsis/`. It does not require an updater key. To sign an installer with your own Windows certificate, configure `KAMINOVAL_WINDOWS_SIGN_COMMAND` locally with a `{file}` placeholder and run `pnpm --filter @kaminoval/desktop release:sign`.

Use a clean checkout for releases. The generated sidecar and its `binaries/r/` assets are build outputs. Keep them out of source control along with the workspace, local settings, and signing material.
