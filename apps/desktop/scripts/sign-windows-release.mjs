import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const commandTemplate = process.env.KAMINOVAL_WINDOWS_SIGN_COMMAND?.trim();
const allowUnsigned = process.env.KAMINOVAL_ALLOW_UNSIGNED_WINDOWS_RELEASE === "1";
const bundleRoot = join(desktopRoot, "src-tauri", "target", "release", "bundle");
const artifacts = ["nsis"].flatMap((folder) => {
  const target = join(bundleRoot, folder);
  return existsSync(target)
    ? readdirSync(target).filter((name) => /\.(?:exe|msi)$/iu.test(name)).map((name) => join(target, name))
    : [];
});
if (!artifacts.length) {
  console.error("No Windows installer artifacts were found to sign.");
  process.exit(1);
}
if (!commandTemplate || !commandTemplate.includes("{file}")) {
  if (!allowUnsigned) {
    console.error(
      "KAMINOVAL_WINDOWS_SIGN_COMMAND must contain {file}; set KAMINOVAL_ALLOW_UNSIGNED_WINDOWS_RELEASE=1 only when an unsigned installer is explicitly approved.",
    );
    process.exit(1);
  }

  console.warn("Windows Authenticode signing skipped by explicit release approval.");
  process.exit(0);
}
for (const artifact of artifacts) {
  const quotedFile = `"${artifact.replace(/"/gu, '\\"')}"`;
  const command = commandTemplate.replaceAll("{file}", quotedFile);
  const result = spawnSync("cmd.exe", ["/d", "/s", "/c", command], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.info(`Signed ${artifact}`);
}
