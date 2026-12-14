import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Character } from "@kaminoval/domain";

import { getDataDir } from "./data-dir";
import { assertSafeRemoteAssetUrl } from "./remote-asset-security";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_REMOTE_IMAGE_REDIRECTS = 3;

const imageMimeExtensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

const allowedImageExtensions = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

export type ProjectAssetScope =
  | "canvas"
  | "characters"
  | "locations"
  | "worldbuilding";

export function sanitizeAssetSegment(value: string, fallback: string) {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || fallback;
}

export function getProjectAssetRoot() {
  return path.join(getDataDir(), "project-assets");
}

export function getProjectAssetPublicPath({
  fileName,
  projectId,
  scope,
}: {
  fileName: string;
  projectId: string;
  scope: ProjectAssetScope;
}) {
  const safeProjectId = sanitizeAssetSegment(projectId, "project");
  return `/project-assets/${safeProjectId}/${scope}/${fileName}`;
}

export function getProjectAssetFilePath({
  fileName,
  projectId,
  scope,
}: {
  fileName: string;
  projectId: string;
  scope: ProjectAssetScope;
}) {
  const safeProjectId = sanitizeAssetSegment(projectId, "project");
  return path.join(getProjectAssetRoot(), safeProjectId, scope, fileName);
}

export function parseDesktopImagePath(value: FormDataEntryValue | null) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.startsWith("/project-assets/") ? normalized : null;
}

function getImageExtension(file: File) {
  const fromMime = imageMimeExtensions.get(file.type);

  if (fromMime) {
    return fromMime;
  }

  const fromName = file.name.split(".").pop()?.toLowerCase();

  if (fromName && allowedImageExtensions.has(fromName)) {
    return fromName === "jpeg" ? "jpg" : fromName;
  }

  return null;
}

function getImageExtensionFromMime(mimeType: string) {
  return imageMimeExtensions.get(mimeType.split(";")[0]?.trim().toLowerCase() ?? "") ?? null;
}

function getImageExtensionFromUrl(url: URL) {
  const extension = url.pathname.split(".").pop()?.toLowerCase();

  if (!extension || !allowedImageExtensions.has(extension)) {
    return null;
  }

  return extension === "jpeg" ? "jpg" : extension;
}

function createAssetFileName(entityId: string, extension: string) {
  const safeEntityId = sanitizeAssetSegment(entityId, "asset");
  return `${safeEntityId}-${Date.now()}.${extension}`;
}

function escapeSvgText(value: string) {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;");
}

function hashText(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function createCharacterAvatarSvg(character: Character) {
  const name = character.name.trim() || "角色";
  const initial = escapeSvgText(name.slice(0, 1));
  const hash = hashText(`${character.id}:${name}:${character.personality}:${character.motivation}`);
  const hue = hash % 360;
  const accentHue = (hue + 54 + (hash % 62)) % 360;
  const deep = `hsl(${hue} 52% 24%)`;
  const mid = `hsl(${hue} 58% 42%)`;
  const light = `hsl(${accentHue} 84% 70%)`;
  const glow = `hsl(${accentHue} 92% 62%)`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="${escapeSvgText(name)}">`,
    "<defs>",
    `<radialGradient id="a" cx="34%" cy="24%" r="78%"><stop offset="0" stop-color="${light}"/><stop offset=".42" stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></radialGradient>`,
    `<linearGradient id="b" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.9)"/><stop offset=".48" stop-color="rgba(255,255,255,.2)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/></linearGradient>`,
    `<filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    "</defs>",
    '<rect width="512" height="512" rx="112" fill="url(#a)"/>',
    '<path d="M73 398c63-113 132-170 207-170 70 0 122 49 159 148 14 37-12 77-52 77H121c-42 0-69-19-48-55Z" fill="rgba(8,18,32,.36)"/>',
    '<circle cx="256" cy="196" r="92" fill="rgba(255,255,255,.24)"/>',
    '<circle cx="256" cy="188" r="74" fill="rgba(10,18,30,.2)"/>',
    `<path d="M91 128c74-70 181-91 281-54 34 13 54 31 61 58-85-35-171-33-258 6-39 17-67 20-84-10Z" fill="${glow}" opacity=".42" filter="url(#g)"/>`,
    '<path d="M63 74c140 47 261 47 386 0v364c-132-47-259-48-386 0V74Z" fill="url(#b)" opacity=".2"/>',
    `<text x="256" y="305" text-anchor="middle" fill="white" font-family="Inter, 'Noto Sans SC', sans-serif" font-size="138" font-weight="900" opacity=".92">${initial}</text>`,
    '<path d="M112 430c92 33 192 33 288 0" fill="none" stroke="rgba(255,255,255,.36)" stroke-width="10" stroke-linecap="round"/>',
    "</svg>",
  ].join("");
}

export async function createGeneratedCharacterAvatarAsset({
  character,
  projectId,
}: {
  character: Character;
  projectId: string;
}) {
  const fileName = `${sanitizeAssetSegment(character.id, "character")}-avatar.svg`;
  const filePath = getProjectAssetFilePath({
    fileName,
    projectId,
    scope: "characters",
  });

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, createCharacterAvatarSvg(character), "utf8");

  return getProjectAssetPublicPath({
    fileName,
    projectId,
    scope: "characters",
  });
}

export async function storeProjectImageAsset({
  entityId,
  file,
  projectId,
  scope,
}: {
  entityId: string;
  file: FormDataEntryValue | null;
  projectId: string;
  scope: ProjectAssetScope;
}) {
  if (!(file instanceof File) || file.size === 0) {
    return null;
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("图片不能超过 5MB。");
  }

  const extension = getImageExtension(file);

  if (!extension) {
    throw new Error("仅支持 JPG、PNG、WEBP、GIF 图片。");
  }

  const fileName = createAssetFileName(entityId, extension);
  const filePath = getProjectAssetFilePath({ fileName, projectId, scope });

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, Buffer.from(await file.arrayBuffer()));

  return getProjectAssetPublicPath({ fileName, projectId, scope });
}

export async function downloadRemoteProjectImageAsset({
  entityId,
  projectId,
  scope,
  signal,
  url,
}: {
  entityId: string;
  projectId: string;
  scope: ProjectAssetScope;
  signal?: AbortSignal;
  url: string;
}) {
  const trimmedUrl = url.trim();

  if (!trimmedUrl || trimmedUrl.startsWith("/project-assets/")) {
    return trimmedUrl || null;
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(trimmedUrl);
  } catch {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);
  const forwardAbort = () => controller.abort();

  signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    let requestUrl = parsedUrl;
    let response: Response | null = null;

    for (let redirects = 0; redirects <= MAX_REMOTE_IMAGE_REDIRECTS; redirects += 1) {
      await assertSafeRemoteAssetUrl(requestUrl);
      response = await fetch(requestUrl, {
        headers: {
          Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.4",
          "User-Agent": "KamiNoval/1.0 image asset fetcher",
        },
        redirect: "manual",
        signal: controller.signal,
      });

      if (![301, 302, 303, 307, 308].includes(response.status)) break;

      const location = response.headers.get("location");
      if (!location || redirects === MAX_REMOTE_IMAGE_REDIRECTS) return null;
      requestUrl = new URL(location, requestUrl);
    }

    if (!response) return null;

    if (!response.ok) {
      return null;
    }

    const contentLength = Number(response.headers.get("content-length"));

    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_SIZE_BYTES) {
      return null;
    }

    const contentType = response.headers.get("content-type") ?? "";
    const extension = getImageExtensionFromMime(contentType) ?? getImageExtensionFromUrl(requestUrl);

    if (!extension) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_SIZE_BYTES) {
      return null;
    }

    const fileName = createAssetFileName(entityId, extension);
    const filePath = getProjectAssetFilePath({ fileName, projectId, scope });

    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, buffer);

    return getProjectAssetPublicPath({ fileName, projectId, scope });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
