import { describe, expect, it } from "vitest";

import {
  STYLE_EXTRACTION_INTENT_TTL_MS,
  isActiveWritingStyleExtractionIntent,
  parseWritingStyleExtractionIntent,
} from "./writing-style-extraction-state";

describe("writing style extraction intent", () => {
  it("restores only a recent extraction intent after the extractor remounts", () => {
    const now = 1_800_000_000_000;
    const intent = parseWritingStyleExtractionIntent(
      JSON.stringify({ startedAt: now - 1_000 }),
    );

    expect(isActiveWritingStyleExtractionIntent(intent, now)).toBe(true);
  });

  it("does not leave a stale extraction intent permanently blocking uploads", () => {
    const now = 1_800_000_000_000;
    const intent = parseWritingStyleExtractionIntent(
      JSON.stringify({ startedAt: now - STYLE_EXTRACTION_INTENT_TTL_MS - 1 }),
    );

    expect(isActiveWritingStyleExtractionIntent(intent, now)).toBe(false);
  });
});
