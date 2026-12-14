# KamiNoval sidecar binaries

Tauri `bundle.externalBin` expects platform-specific binaries in this directory.

For the current Windows target, `sidecar:prepare` generates:

```text
kaminoval-web-runtime-x86_64-pc-windows-msvc.exe
r/
```

Current MVP packaging flow:

```bash
pnpm --filter @kaminoval/web build
pnpm --filter @kaminoval/desktop release:prepare
pnpm --filter @kaminoval/desktop sidecar:check
pnpm --filter @kaminoval/desktop sidecar:smoke
```

`sidecar:prepare` currently copies the active Node executable as the sidecar carrier and stages the Next standalone runtime in `r/`. The short staging path prevents NSIS from exceeding Windows' path limit; Tauri installs it as `r/` at runtime.

Generated sidecar binaries/assets are ignored by git and should be recreated locally before Tauri packaging.

For `pnpm desktop:dev` and desktop type checking, the launcher automatically
creates only the platform-specific Node carrier required by Tauri's compile-time
`externalBin` validation. Development continues to use the Next.js dev server;
the full standalone assets above are prepared only for packaging and sidecar
smoke tests.
