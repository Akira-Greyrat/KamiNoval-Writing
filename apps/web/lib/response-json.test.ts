import { describe, expect, it } from "vitest";

import { readJsonResponse } from "./response-json";

describe("readJsonResponse", () => {
  it("reads a JSON error payload", async () => {
    const response = new Response(JSON.stringify({ error: "权限不足" }), {
      headers: { "content-type": "application/json" },
      status: 403,
    });

    await expect(
      readJsonResponse<{ error?: string }>(response, "请求失败。"),
    ).resolves.toEqual({ error: "权限不足" });
  });

  it("hides the raw JSON parse error when a proxy returns HTML", async () => {
    const response = new Response("<!doctype html><title>Not Found</title>", {
      headers: { "content-type": "text/html" },
      status: 404,
    });

    await expect(readJsonResponse(response, "文风提取失败。")).rejects.toThrow(
      "服务返回了 HTML 错误页，HTTP 404",
    );
  });
});
