import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalCwd = process.cwd();
let fixtureRoot: string;

beforeEach(() => {
  mkdirSync(resolve(originalCwd, ".tmp"), { recursive: true });
  fixtureRoot = mkdtempSync(resolve(originalCwd, ".tmp/skills-runtime-"));
  vi.resetModules();
  vi.stubEnv("KAMINOVAL_SKILLS_DIR", "");
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  rmSync(fixtureRoot, { recursive: true, force: true });
});

function writeSkill(root: string) {
  mkdirSync(join(root, "assistant"), { recursive: true });
  writeFileSync(
    join(root, "assistant/web-access.md"),
    "---\nid: packaged\n---\nInstalled skill content",
    "utf8",
  );
}

describe("installed Markdown skill loading", () => {
  it("loads from the installed standalone tree, not the build machine source", async () => {
    writeSkill(join(fixtureRoot, "packages/skills/definitions"));
    const serverDirectory = join(fixtureRoot, "apps/web");
    mkdirSync(serverDirectory, { recursive: true });
    process.chdir(serverDirectory);
    const { loadMarkdownSkill } =
      await import("../src/markdown-skill-loader.server");
    expect(loadMarkdownSkill("assistant/web-access.md").body).toBe(
      "Installed skill content",
    );
  });

  it("honors an explicit installed skills directory from an unrelated working directory", async () => {
    const definitions = join(fixtureRoot, "installed resources/definitions");
    writeSkill(definitions);
    vi.stubEnv("KAMINOVAL_SKILLS_DIR", definitions);
    process.chdir(fixtureRoot);
    const { loadMarkdownSkill } =
      await import("../src/markdown-skill-loader.server");
    expect(loadMarkdownSkill("assistant/web-access.md").metadata.id).toBe(
      "packaged",
    );
  });

  it("reports a missing configured directory rather than silently using development files", async () => {
    vi.stubEnv("KAMINOVAL_SKILLS_DIR", join(fixtureRoot, "missing"));
    const { loadMarkdownSkill } =
      await import("../src/markdown-skill-loader.server");
    expect(() => loadMarkdownSkill("assistant/web-access.md")).toThrow(
      /KAMINOVAL_SKILLS_DIR/,
    );
  });
});
