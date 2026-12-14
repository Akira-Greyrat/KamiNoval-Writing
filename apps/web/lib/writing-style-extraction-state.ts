export const STYLE_EXTRACTION_INTENT_TTL_MS = 15 * 60 * 1_000;

const EVENT_NAME = "kaminoval:writing-style-extraction-change";
const STORAGE_PREFIX = "kaminoval:writing-style-extraction:";

export type WritingStyleExtractionIntent = {
  startedAt: number;
};

function keyFor(projectId: string) {
  return `${STORAGE_PREFIX}${projectId}`;
}

function notify(projectId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ projectId: string }>(EVENT_NAME, {
      detail: { projectId },
    }),
  );
}

export function parseWritingStyleExtractionIntent(
  raw: string | null,
): WritingStyleExtractionIntent | null {
  if (!raw) return null;

  try {
    const value = JSON.parse(raw) as { startedAt?: unknown };
    return typeof value.startedAt === "number" &&
      Number.isFinite(value.startedAt)
      ? { startedAt: value.startedAt }
      : null;
  } catch {
    return null;
  }
}

export function isActiveWritingStyleExtractionIntent(
  intent: WritingStyleExtractionIntent | null,
  now = Date.now(),
) {
  return (
    intent !== null &&
    intent.startedAt <= now &&
    now - intent.startedAt < STYLE_EXTRACTION_INTENT_TTL_MS
  );
}

export function readWritingStyleExtractionIntent(projectId: string) {
  if (typeof window === "undefined") return null;

  const key = keyFor(projectId);
  const intent = parseWritingStyleExtractionIntent(
    window.sessionStorage.getItem(key),
  );
  if (isActiveWritingStyleExtractionIntent(intent)) return intent;

  if (intent) window.sessionStorage.removeItem(key);
  return null;
}

export function beginWritingStyleExtraction(projectId: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    keyFor(projectId),
    JSON.stringify({
      startedAt: Date.now(),
    } satisfies WritingStyleExtractionIntent),
  );
  notify(projectId);
}

export function finishWritingStyleExtraction(projectId: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(keyFor(projectId));
  notify(projectId);
}

export function subscribeToWritingStyleExtraction(
  projectId: string,
  onChange: () => void,
) {
  if (typeof window === "undefined") return () => undefined;

  const listener = (event: Event) => {
    const changedProjectId = (event as CustomEvent<{ projectId?: string }>)
      .detail?.projectId;
    if (changedProjectId === projectId) onChange();
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
