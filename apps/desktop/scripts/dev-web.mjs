import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = resolve(desktopRoot, "../..");
const webNextRoot = resolve(workspaceRoot, "apps/web/.next");
const devPort = process.env.PORT || "3000";

function releaseWindowsPort(port) {
  if (process.platform !== "win32") {
    return;
  }

  const script = [
    `$deadline = (Get-Date).AddSeconds(10);`,
    "do {",
    `  $owners = @(netstat.exe -ano -p tcp | ForEach-Object { if ($_ -match '^\\s*TCP\\s+\\S*:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)\\s*$') { $Matches[1] } } |`,
    "    Sort-Object -Unique | Where-Object { $_ -and $_ -ne '0' });",
    "  foreach ($owner in $owners) {",
    "    Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue",
    "  }",
    "  if ($owners.Count -eq 0) { exit 0 }",
    "  Start-Sleep -Milliseconds 250",
    "} while ((Get-Date) -lt $deadline);",
    ` $remaining = @(netstat.exe -ano -p tcp | ForEach-Object { if ($_ -match '^\\s*TCP\\s+\\S*:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)\\s*$') { $Matches[1] } } |`,
    "  Sort-Object -Unique | Where-Object { $_ -and $_ -ne '0' });",
    "Write-Error (\"Port is still occupied by process IDs: \" + ($remaining -join ', '));",
    "exit 1;",
  ].join(" ");

  const result = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || `Unable to release port ${port}.`);
  }
}

if (existsSync(webNextRoot)) {
  rmSync(webNextRoot, { force: true, recursive: true });
  console.log("Cleaned stale Next dev cache: apps/web/.next");
}

releaseWindowsPort(devPort);

const child =
  process.platform === "win32"
    ? spawn("cmd.exe", ["/d", "/s", "/c", "pnpm --filter @kaminoval/web exec next dev --hostname 127.0.0.1"], {
        cwd: workspaceRoot,
        env: {
          ...process.env,
          HOSTNAME: "127.0.0.1",
          PORT: devPort,
        },
        stdio: "inherit",
      })
    : spawn("pnpm", ["--filter", "@kaminoval/web", "exec", "next", "dev", "--hostname", "127.0.0.1"], {
        cwd: workspaceRoot,
        env: {
          ...process.env,
          HOSTNAME: "127.0.0.1",
          PORT: devPort,
        },
        stdio: "inherit",
      });

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error(`Failed to start KamiNoval web dev server: ${error.message}`);
  process.exit(1);
});
