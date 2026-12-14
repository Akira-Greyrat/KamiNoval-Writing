import { describe, expect, it } from "vitest";

import { assertSafeZipArchive } from "./archive-safety";

function zipCentralDirectory({ encrypted = false, size = 0 } = {}) {
  const bytes = new Uint8Array(46 + 22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x02014b50, true);
  view.setUint16(8, encrypted ? 1 : 0, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint32(46, 0x06054b50, true);
  view.setUint16(54, 1, true);
  view.setUint16(56, 1, true);
  view.setUint32(58, 46, true);
  view.setUint32(62, 0, true);
  return bytes;
}

describe("asset archive safety", () => {
  it("accepts a bounded, unencrypted ZIP directory", () => {
    expect(() => assertSafeZipArchive(zipCentralDirectory({ size: 1024 }))).not.toThrow();
  });

  it("rejects encrypted and oversized ZIP entries before extraction", () => {
    expect(() => assertSafeZipArchive(zipCentralDirectory({ encrypted: true }))).toThrow();
    expect(() => assertSafeZipArchive(zipCentralDirectory({ size: 11 * 1024 * 1024 }))).toThrow(
      "过大",
    );
  });
});
