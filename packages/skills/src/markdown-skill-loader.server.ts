import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export interface MarkdownSkillDocument {
  body: string;
  metadata: Record<string, string>;
}

const cache = new Map<string, MarkdownSkillDocument>();

function skillsDirectory(): string {
  const configured = process.env.KAMINOVAL_SKILLS_DIR?.trim();
  if (configured) {
    const directory = resolve(configured);
    if (!existsSync(directory)) {
      throw new Error(`KAMINOVAL_SKILLS_DIR does not exist: ${directory}`);
    }
    return directory;
  }

  // Next rewrites import.meta.url to the build machine's source URL. Locate
  // resources from the running server instead, for both monorepo development
  // and a relocated standalone installation.
  // Keep the fallback locations finite. Walking arbitrary parents causes
  // Next's file tracer to include the entire development workspace.
  const candidates = [
    resolve(process.cwd(), "packages/skills/definitions"),
    resolve(process.cwd(), "../../packages/skills/definitions"),
  ];
  const installed = candidates.find((candidate) => existsSync(candidate));
  if (installed) return installed;
  throw new Error(
    "Markdown skill resources are missing. Set KAMINOVAL_SKILLS_DIR to the installed definitions directory.",
  );
}

function parseFrontmatter(source: string): MarkdownSkillDocument {
  const normalized = source.replace(/^\uFEFF/, "");
  const match = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);

  if (!match) return { body: normalized.trim(), metadata: {} };

  const metadata: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (key && value) metadata[key] = value;
  }

  return { body: match[2].trim(), metadata };
}

/** Server-only disk reader for packaged Markdown skills. */
export function loadMarkdownSkill(relativePath: string): MarkdownSkillDocument {
  const filePath = join(skillsDirectory(), relativePath);
  const cached = cache.get(filePath);
  if (cached) return cached;

  const source = readFileSync(filePath, "utf8");
  const document = parseFrontmatter(source);
  cache.set(filePath, document);
  return document;
}
