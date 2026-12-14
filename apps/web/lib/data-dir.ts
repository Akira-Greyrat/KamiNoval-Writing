import path from "node:path";

export const defaultDataDir = path.resolve(process.cwd(), "../../data");

// Keep this lookup dynamic: Next inlines statically-addressed `process.env.*`
// reads while producing the standalone bundle. The Tauri sidecar receives this
// value only when it starts, so it must be resolved from its runtime process.
const dataDirEnvironmentKey = ["KAMINOVAL", "DATA", "DIR"].join("_");

export function getDataDir() {
  return process.env[dataDirEnvironmentKey]?.trim() || defaultDataDir;
}
