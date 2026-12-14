import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchAiProviderModelCatalog } from "../src/model-catalog";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("model catalog compatibility", () => {
  it("uses DeepSeek's root catalog and bearer authentication for its Anthropic-compatible endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: "deepseek-v4-pro" }] }), {
        headers: { "content-type": "application/json" },
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const catalog = await fetchAiProviderModelCatalog({
      apiKey: "test-key",
      baseUrl: "https://api.deepseek.com/anthropic/v1",
      provider: "anthropic",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.deepseek.com/models",
      expect.objectContaining({
        headers: { authorization: "Bearer test-key" },
      }),
    );
    expect(catalog.source).toBe("remote");
    expect(catalog.models.map((model) => model.id)).toEqual(["deepseek-v4-pro"]);
  });
});
