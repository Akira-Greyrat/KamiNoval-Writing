export function encodeDispositionFilename(filename: string) {
  const fallback = filename
    .replace(/[^\x20-\x7e]/gu, "_")
    .replace(/["\\]/gu, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/gu,
    (value) => `%${value.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export function readDownloadFilename(
  disposition: string | null,
  fallback: string,
) {
  const encoded = disposition?.match(/filename\*=UTF-8''([^;]+)/iu)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      /* Use plain fallback for malformed headers. */
    }
  }
  return disposition?.match(/filename="([^"]+)"/u)?.[1] ?? fallback;
}
