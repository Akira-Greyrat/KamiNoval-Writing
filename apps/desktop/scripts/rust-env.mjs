import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";

function normalizePath(path) {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

export function extendPathWithRustToolchain(env = process.env) {
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
  const currentPath = env[pathKey] ?? "";
  const existing = new Set(currentPath.split(delimiter).filter(Boolean).map((entry) => normalizePath(resolve(entry))));
  const candidates = [
    env.CARGO_HOME ? join(env.CARGO_HOME, "bin") : undefined,
    join(homedir(), ".cargo", "bin"),
    join(process.cwd(), ".cargo", "bin"),
  ].filter(Boolean);
  const additions = [];

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (existsSync(resolved) && !existing.has(normalizePath(resolved))) {
      additions.push(resolved);
      existing.add(normalizePath(resolved));
    }
  }

  if (additions.length > 0) {
    env[pathKey] = [...additions, currentPath].filter(Boolean).join(delimiter);
  }

  return additions;
}
