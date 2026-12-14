import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const bridge = readFileSync(
  new URL("../app/desktop-runtime-bridge.tsx", import.meta.url),
  "utf8",
);

describe("desktop titlebar drag regions", () => {
  it("allows dragging the right-side blank area and its noninteractive descendants", () => {
    expect(
      bridge.match(
        /<div[^>]*className="kv-desktop-titlebar__right"[^>]*>/,
      )?.[0],
    ).toContain('data-tauri-drag-region="deep"');
  });

  it("keeps window controls out of the drag region", () => {
    expect(
      bridge.match(
        /<div[^>]*className="kv-desktop-titlebar__controls"[^>]*>/,
      )?.[0],
    ).toContain('data-tauri-drag-region="false"');
  });
});
