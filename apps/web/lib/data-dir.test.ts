import { afterEach, describe, expect, it } from "vitest";

import { defaultDataDir, getDataDir } from "./data-dir";

const environmentKey = ["KAMINOVAL", "DATA", "DIR"].join("_");
const originalDataDir = process.env[environmentKey];

afterEach(() => {
  if (originalDataDir === undefined) {
    delete process.env[environmentKey];
  } else {
    process.env[environmentKey] = originalDataDir;
  }
});

describe("getDataDir", () => {
  it("reads the Tauri-provided data directory at runtime", () => {
    process.env[environmentKey] = "D:/temporary/kaminoval-desktop-data";

    expect(getDataDir()).toBe("D:/temporary/kaminoval-desktop-data");
  });

  it("uses the default when the runtime value is absent or blank", () => {
    delete process.env[environmentKey];
    expect(getDataDir()).toBe(defaultDataDir);

    process.env[environmentKey] = "   ";
    expect(getDataDir()).toBe(defaultDataDir);
  });
});
