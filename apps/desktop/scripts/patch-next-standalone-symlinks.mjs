import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const workspaceRoot = resolve(desktopRoot, "../..");
const nextBuildUtilsPath = join(workspaceRoot, "apps/web/node_modules/next/dist/build/utils.js");

const original = `const symlink = await _fs.promises.readlink(tracedFilePath).catch(()=>null);
                if (symlink) {
                    try {
                        await _fs.promises.symlink(symlink, fileOutputPath);
                    } catch (e) {
                        if (e.code !== 'EEXIST') {
                            throw e;
                        }
                    }
                } else {
                    await _fs.promises.copyFile(tracedFilePath, fileOutputPath);
                }`;

const patched = `const symlink = await _fs.promises.readlink(tracedFilePath).catch(()=>null);
                if (symlink) {
                    const symlinkTargetPath = _path.default.resolve(_path.default.dirname(tracedFilePath), symlink);
                    const symlinkTargetStat = await _fs.promises.stat(symlinkTargetPath);
                    if (symlinkTargetStat.isDirectory()) {
                        await _fs.promises.cp(symlinkTargetPath, fileOutputPath, {
                            recursive: true,
                            force: true
                        });
                    } else {
                        await _fs.promises.copyFile(symlinkTargetPath, fileOutputPath);
                    }
                } else {
                    await _fs.promises.copyFile(tracedFilePath, fileOutputPath);
                }`;

const alreadyPatchedMarker = "symlinkTargetPath";
const source = readFileSync(nextBuildUtilsPath, "utf8");

if (source.includes(alreadyPatchedMarker)) {
  console.info("Next standalone symlink patch already applied.");
  process.exit(0);
}

if (!source.includes(original)) {
  console.error("Could not find the expected Next standalone symlink copy block.");
  console.error(`File: ${nextBuildUtilsPath}`);
  process.exit(1);
}

writeFileSync(nextBuildUtilsPath, source.replace(original, patched));
console.info("Applied Next standalone symlink copy patch for Windows desktop builds.");
