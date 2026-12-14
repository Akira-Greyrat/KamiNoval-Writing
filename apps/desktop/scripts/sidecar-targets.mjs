import { join } from "node:path";

export const SIDECAR_NAME = "kaminoval-web-runtime";
// Keep the staging directory deliberately short. NSIS expands every nested
// standalone dependency path while creating the installer; the descriptive
// former name pushed some valid files past Windows' 260-character limit.
// The installed resource keeps its descriptive name through tauri.conf.json.
export const SIDECAR_ASSETS_DIR = "r";

export const SIDECAR_TARGETS = [
  {
    binaryName: `${SIDECAR_NAME}-x86_64-pc-windows-msvc.exe`,
    label: "Windows x64 MSVC",
    triple: "x86_64-pc-windows-msvc",
  },
];

export function expectedSidecarPath(root, target = SIDECAR_TARGETS[0]) {
  return join(root, "src-tauri", "binaries", target.binaryName);
}

export function expectedSidecarAssetsPath(root) {
  return join(root, "src-tauri", "binaries", SIDECAR_ASSETS_DIR);
}
