import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { getDataDir } from "./data-dir";

const USER_FONT_EXTENSIONS = new Set([".otf", ".ttf", ".woff", ".woff2"]);

export interface EditorFontDefinition {
  family: string;
  id: string;
  kind: "builtin" | "system" | "user";
  label: string;
  url?: string;
}

export const SYSTEM_EDITOR_FONT: EditorFontDefinition = {
  family: "",
  id: "system",
  kind: "system",
  label: "默认字体",
};

export function getUserEditorFontsDirectory() {
  return path.join(getDataDir(), "fonts");
}

export function isSupportedEditorFontFile(fileName: string) {
  return USER_FONT_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function userFontId(fileName: string) {
  return Buffer.from(fileName, "utf8").toString("base64url");
}

function displayName(fileName: string) {
  return path.basename(fileName, path.extname(fileName)).replace(/[._-]+/gu, " ").trim() || "未命名字体";
}

export async function listEditorFonts(): Promise<EditorFontDefinition[]> {
  const directory = getUserEditorFontsDirectory();
  await mkdir(directory, { recursive: true });
  const entries = await readdir(directory, { withFileTypes: true });
  const userFonts = entries
    .filter((entry) => entry.isFile() && isSupportedEditorFontFile(entry.name))
    .sort((left, right) => left.name.localeCompare(right.name, "zh-CN"))
    .map((entry) => {
      const id = userFontId(entry.name);
      return {
        family: `Kami User ${id}`,
        id: `user-${id}`,
        kind: "user" as const,
        label: displayName(entry.name),
        url: `/api/editor-fonts/files/${encodeURIComponent(id)}`,
      };
    });

  return [SYSTEM_EDITOR_FONT, ...userFonts];
}

export async function readUserEditorFont(encodedId: string) {
  let fileName = "";
  try {
    fileName = Buffer.from(encodedId, "base64url").toString("utf8");
  } catch {
    return null;
  }

  if (!fileName || path.basename(fileName) !== fileName || !isSupportedEditorFontFile(fileName)) {
    return null;
  }

  try {
    return {
      data: await readFile(path.join(getUserEditorFontsDirectory(), fileName)),
      extension: path.extname(fileName).toLowerCase(),
    };
  } catch {
    return null;
  }
}
