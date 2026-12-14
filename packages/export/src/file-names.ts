const RESERVED_WINDOWS_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

function sanitizeWithFallback(value: string, fallback: string): string {
  const trimmed = value.trim();
  const base = trimmed || fallback.trim() || "item";
  const replaced = base
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/gu, "-")
    .replace(/\s+/gu, "-")
    .replace(/-+/gu, "-")
    .replace(/^[.-]+|[.-]+$/gu, "")
    .trim();
  const candidate = replaced || fallback.trim() || "item";

  if (RESERVED_WINDOWS_NAMES.has(candidate.toUpperCase())) {
    return `_${candidate}`;
  }

  return candidate;
}

export function safeArchiveSegment(value: string, fallback: string): string {
  const candidate = sanitizeWithFallback(value, fallback)
    .replace(/[.]+$/gu, "")
    .replace(/^-+/gu, "")
    .replace(/-+$/gu, "");

  if (!candidate) {
    return sanitizeWithFallback(fallback, "item");
  }

  if (RESERVED_WINDOWS_NAMES.has(candidate.toUpperCase())) {
    return `_${candidate}`;
  }

  return candidate;
}

function getEntityIdSuffix(id: string): string {
  const rawSuffix = id.includes("_") ? id.slice(id.lastIndexOf("_") + 1) : id;
  return safeArchiveSegment(rawSuffix.slice(-8), "item");
}

export function createArchiveFilename(projectName: string, projectId: string): string {
  return `${safeArchiveSegment(projectName, projectId)}-project.zip`;
}

export function createEntityMarkdownFilename(name: string, id: string): string {
  return `${safeArchiveSegment(name, id)}--${getEntityIdSuffix(id)}.md`;
}

export function allocateUniquePath(preferredPath: string, usedPaths: Set<string>): string {
  if (!usedPaths.has(preferredPath)) {
    usedPaths.add(preferredPath);
    return preferredPath;
  }

  const dotIndex = preferredPath.lastIndexOf(".");
  const hasExtension = dotIndex > preferredPath.lastIndexOf("/");
  const stem = hasExtension ? preferredPath.slice(0, dotIndex) : preferredPath;
  const extension = hasExtension ? preferredPath.slice(dotIndex) : "";

  let counter = 2;
  let candidate = `${stem}--${counter}${extension}`;

  while (usedPaths.has(candidate)) {
    counter += 1;
    candidate = `${stem}--${counter}${extension}`;
  }

  usedPaths.add(candidate);
  return candidate;
}
