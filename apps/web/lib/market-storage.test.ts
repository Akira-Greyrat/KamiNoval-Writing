import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "../app/api/market/route";
import { DELETE } from "../app/api/market/[entryId]/route";
import { GET as download } from "../app/api/market/[entryId]/download/route";
import { POST as favorite } from "../app/api/market/[entryId]/favorite/route";

const url = "http://localhost/api/market";
const resource = {
  title: "雨夜",
  summary: "渡口",
  category: "location",
  tags: ["小镇"],
  payload: { name: "渡口" },
};

function upload(input: unknown) {
  return POST(
    new Request(url, { method: "POST", body: JSON.stringify(input) }),
  );
}

describe("local resource library", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "local-library-"));
    vi.stubEnv("KAMINOVAL_DATA_DIR", directory);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("Unexpected network request");
      }),
    );
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(directory, { recursive: true, force: true });
  });

  it("imports, filters, favorites, exports and removes without signing in", async () => {
    const response = await upload(resource);
    expect(response.status).toBe(201);
    const {
      data: { entry },
    } = await response.json();
    expect(entry.isMine).toBe(true);
    expect(entry).not.toHaveProperty("payload");
    const context = { params: Promise.resolve({ entryId: entry.id }) };
    const request = new Request(url);
    const [, result] = await Promise.all([
      favorite(request, context),
      download(request, context),
    ]);
    expect((await result.json()).data.entry.payload).toEqual(resource.payload);
    const items = (
      await (await GET(new Request(url + "?category=location&q=小镇"))).json()
    ).data.items;
    expect(items).toEqual([{ ...entry, downloads: 1, isFavorited: true }]);
    expect((await DELETE(request, context)).status).toBe(200);
    expect((await download(request, context)).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects invalid imports and protects built-in examples", async () => {
    expect((await upload({ ...resource, category: "other" })).status).toBe(400);
    expect(
      (await upload({ ...resource, payload: "a".repeat(1024 * 1024) })).status,
    ).toBe(400);
    const request = new Request(url);
    const [example] = (await (await GET(request)).json()).data.items;
    expect(example.isMine).toBe(false);
    const context = { params: Promise.resolve({ entryId: example.id }) };
    expect((await DELETE(request, context)).status).toBe(404);
    expect((await download(request, context)).status).toBe(200);
  });
});
