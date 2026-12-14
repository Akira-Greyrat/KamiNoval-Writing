import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { extendPathWithRustToolchain } from "./rust-env.mjs";

extendPathWithRustToolchain();

const root = new URL("..", import.meta.url);
const rootPath = decodeURIComponent(root.pathname).replace(/^\/([A-Za-z]:)/, "$1");

const checks = [];

function run(command, args = []) {
  const useCmdShim = process.platform === "win32" && command === "pnpm";
  const result = useCmdShim
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", [command, ...args].join(" ")], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
    : spawnSync(command, args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });

  return {
    ok: !result.error && result.status === 0,
    output: (result.stdout || result.stderr || result.error?.message || "").trim().split(/\r?\n/)[0] ?? "",
  };
}

function addCheck(name, check, hint) {
  checks.push({ name, ...check, hint });
}

addCheck("Node.js", run("node", ["--version"]), "Install Node.js 22 LTS or newer.");
addCheck("pnpm", run("pnpm", ["--version"]), "Run `corepack enable` or install pnpm.");
addCheck(
  "Rust compiler",
  run("rustc", ["--version"]),
  "Install Rust from https://rustup.rs, then restart the terminal.",
);
addCheck(
  "Cargo",
  run("cargo", ["--version"]),
  "Cargo is installed with Rust. If Rust is installed, restart the terminal so PATH is refreshed.",
);

const packageJsonPath = join(rootPath, "package.json");
const tauriConfigPath = join(rootPath, "src-tauri", "tauri.conf.json");
const cargoTomlPath = join(rootPath, "src-tauri", "Cargo.toml");

addCheck("Desktop package manifest", {
  ok: existsSync(packageJsonPath),
  output: packageJsonPath,
});
addCheck("Tauri 2 config", {
  ok: existsSync(tauriConfigPath),
  output: tauriConfigPath,
});
addCheck("Rust Cargo manifest", {
  ok: existsSync(cargoTomlPath),
  output: cargoTomlPath,
});

if (existsSync(tauriConfigPath)) {
  const config = JSON.parse(readFileSync(tauriConfigPath, "utf8"));
  addCheck("Tauri dev URL", {
    ok: config.build?.devUrl === "http://127.0.0.1:3000/projects",
    output: config.build?.devUrl ?? "missing",
  });
  addCheck("Tauri dev web launcher", {
    ok: config.build?.beforeDevCommand === "pnpm --filter @kaminoval/desktop run dev:web",
    output: config.build?.beforeDevCommand ?? "missing",
  });
  addCheck("Tauri sidecar URL", {
    ok: config.build?.frontendDist === "http://127.0.0.1:3173/projects",
    output: config.build?.frontendDist ?? "missing",
  });
  addCheck("Tauri external binary", {
    ok: config.bundle?.externalBin?.includes("binaries/kaminoval-web-runtime"),
    output: JSON.stringify(config.bundle?.externalBin ?? []),
  });
}

const failed = checks.filter((check) => !check.ok);

console.log("KamiNoval Desktop doctor\n");

for (const check of checks) {
  const marker = check.ok ? "[OK]" : "[FAIL]";
  const detail = check.output ? ` - ${check.output}` : "";
  console.log(`${marker} ${check.name}${detail}`);
  if (!check.ok && check.hint) {
    console.log(`  ${check.hint}`);
  }
}

if (failed.length > 0) {
  console.log("\nDesktop environment is not ready yet.");
  console.log("On Windows, install Rust with:");
  console.log("  winget install Rustlang.Rustup");
  console.log("Then restart PowerShell and run:");
  console.log("  pnpm desktop:doctor");
  console.log("  pnpm desktop:dev");
  process.exit(1);
}

console.log("\nDesktop environment looks ready for `pnpm desktop:dev`.");
