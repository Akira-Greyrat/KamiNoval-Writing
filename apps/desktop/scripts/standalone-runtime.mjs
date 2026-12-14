import { cpSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function findStandaloneServer(standaloneRoot) {
  const candidates = [
    join(standaloneRoot, "apps", "web", "server.js"),
    join(standaloneRoot, "server.js"),
  ];

  return {
    candidates,
    serverPath: candidates.find((candidate) => existsSync(candidate)),
  };
}

export function hydrateStandaloneRuntime({
  standaloneWebRoot,
  webNextRoot,
  webPublic,
  webRoot,
  workspaceRoot,
}) {
  const standaloneNextStatic = join(standaloneWebRoot, ".next", "static");
  const webNextStatic = join(webNextRoot, "static");
  const standalonePublic = join(standaloneWebRoot, "public");
  const standaloneWorkspaceRoot =
    basename(standaloneWebRoot) === "web" &&
    basename(dirname(standaloneWebRoot)) === "apps"
      ? resolve(standaloneWebRoot, "../..")
      : standaloneWebRoot;
  cpSync(
    join(workspaceRoot, "packages", "skills", "definitions"),
    join(standaloneWorkspaceRoot, "packages", "skills", "definitions"),
    { force: true, recursive: true },
  );

  if (!existsSync(standaloneNextStatic) && existsSync(webNextStatic)) {
    cpSync(webNextStatic, standaloneNextStatic, { recursive: true });
  }

  if (existsSync(webPublic)) {
    // Next's standalone output may already create `public` for traced project
    // assets. Merge the source directory instead of treating that incomplete
    // directory as a fully hydrated public bundle; otherwise app icons and
    // other static UI assets are missing in the packaged desktop runtime.
    cpSync(webPublic, standalonePublic, { force: true, recursive: true });
  }

  const nextPackageJsonPath = require.resolve("next/package.json", {
    paths: [webRoot, workspaceRoot],
  });
  const nextPackageJson = JSON.parse(readFileSync(nextPackageJsonPath, "utf8"));
  const runtimePackages = new Set(
    Object.keys(nextPackageJson.dependencies ?? {}),
  );
  // React is a Next peer, not a dependency, and error-page rendering needs
  // server.browser even when the app's normal routes use the App Router.
  const completePackages = new Set(["react", "react-dom"]);
  for (const packageName of ["react", "react-dom"]) {
    const metadata = JSON.parse(
      readFileSync(
        resolveRuntimePackage(packageName, { webRoot, workspaceRoot }),
        "utf8",
      ),
    );
    for (const dependency of Object.keys(metadata.dependencies ?? {}))
      completePackages.add(dependency);
  }
  for (const packageName of completePackages) runtimePackages.add(packageName);

  for (const packageName of runtimePackages) {
    const packageJsonPath = resolveRuntimePackage(packageName, {
      webRoot,
      workspaceRoot,
    });
    const sourceDir = realpathSync(dirname(packageJsonPath));
    const targetDir = join(standaloneWebRoot, "node_modules", packageName);

    if (
      completePackages.has(packageName) ||
      !existsSync(join(targetDir, "package.json"))
    ) {
      cpSync(sourceDir, targetDir, {
        dereference: true,
        force: true,
        recursive: true,
      });
    }
  }
}

function resolveRuntimePackage(packageName, { webRoot, workspaceRoot }) {
  try {
    return require.resolve(`${packageName}/package.json`, {
      paths: [webRoot, workspaceRoot],
    });
  } catch {
    const pnpmHoistedPath = join(
      workspaceRoot,
      "node_modules",
      ".pnpm",
      "node_modules",
      packageName,
      "package.json",
    );

    if (existsSync(pnpmHoistedPath)) {
      return pnpmHoistedPath;
    }

    throw new Error(`Cannot resolve required runtime package: ${packageName}`);
  }
}
