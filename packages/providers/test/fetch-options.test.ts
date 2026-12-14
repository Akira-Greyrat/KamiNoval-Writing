import { describe, expect, it } from "vitest";

describe("AI fetch timeout policy", () => {
  it("uses the shared 30-minute timeout even when a caller requests less", async () => {
    const module = await import("../src/fetch-options");

    expect(module.normalizeAiTimeoutMs).toBeTypeOf("function");
    expect(module.normalizeAiTimeoutMs(180_000)).toBe(1_800_000);
    expect(module.normalizeAiTimeoutMs(undefined)).toBe(1_800_000);
  });
});
