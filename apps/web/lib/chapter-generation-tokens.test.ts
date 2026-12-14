import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("chapter generation token budget", () => {
  it("reserves the full chapter budget for a reasoning model", async () => {
    const module = await import("./chapter-generation-tokens").catch(
      () => null,
    );

    expect(module?.chapterMaxTokens).toBeTypeOf("function");
    expect(module?.chapterMaxTokens(800, 3500)).toBe(32_000);
  });

  it("gives DeepSeek V4 thinking chapters enough room for reasoning before prose", async () => {
    const module = await import("./chapter-generation-tokens");

    expect(
      module.chapterMaxTokens(800, 3500, {
        model: "deepseek-v4-flash",
        provider: "anthropic",
      }),
    ).toBe(64_000);
  });

  it("gives an Anthropic-compatible thinking chapter its full initial budget instead of starting at 32k", async () => {
    const module = await import("./chapter-generation-tokens");

    expect(
      module.chapterMaxTokens(800, 3500, {
        model: "custom-anthropic-compatible-model",
        provider: "anthropic",
        reasoningProtocol: "auto",
      }),
    ).toBe(64_000);
  });

  it("does not re-escalate a DeepSeek V4 chapter after the provider recovery path", async () => {
    const module = await import("./chapter-generation-tokens");

    expect(
      module.chapterRetryMaxTokens(
        128_000,
        { code: "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT" },
        {
          model: "deepseek-v4-flash",
          provider: "anthropic",
        },
      ),
    ).toBeNull();
  });

  it("retries every chapter that exhausts before producing prose, even when the model name is custom", async () => {
    const module = await import("./chapter-generation-tokens");

    expect(
      module.chapterRetryMaxTokens(
        32_000,
        { code: "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT" },
        {
          model: "custom-anthropic-compatible-model",
          provider: "anthropic",
        },
      ),
    ).toBe(64_000);
  });

  it("uses the shared chapter retry policy from both chapter generation entry points", () => {
    const routePaths = [
      "apps/web/app/api/projects/[projectId]/novel-agent/route.ts",
      "apps/web/app/api/projects/[projectId]/plot-tree/generate-chapters/route.ts",
    ];

    for (const routePath of routePaths) {
      const source = readFileSync(resolve(process.cwd(), routePath), "utf8");
      expect(source).toContain("chapterRetryMaxTokens");
    }
  });

  it("allows a reasoning chapter enough time to return its manuscript", async () => {
    const module = await import("./chapter-generation-tokens");

    expect(module.chapterGenerationTimeoutMs).toBeTypeOf("function");
    expect(module.chapterGenerationTimeoutMs(60_000)).toBe(1_800_000);
  });
});
