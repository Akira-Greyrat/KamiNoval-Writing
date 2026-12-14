import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { applyAiRuntimeBehavior } from "../../../packages/providers/src/runtime-behavior";
import { normalizeNovelAgentCenterResult } from "./novel-agent/result-normalizer";
import {
  chapterWordCountInstruction,
  countChapterProseCharacters,
  enforceChapterWordCount,
} from "./chapter-word-count";

const range = { minimum: 2500, maximum: 3000 };
function result(length: number, evidence = "原稿证据") {
  return normalizeNovelAgentCenterResult(
    JSON.stringify({
      options: [
        { title: "第三章", summary: "渡河", draftText: "文".repeat(length) },
      ],
      storyFacts: { summary: evidence },
    }),
    "task",
  );
}

describe("chapter word count enforcement", () => {
  it("counts manuscript characters without whitespace, not JSON metadata", () => {
    expect(countChapterProseCharacters("文 字\n\t，甲")).toBe(4);
  });

  it("makes the explicit range binding without encouraging padding", () => {
    const prompt = chapterWordCountInstruction(2500, 3000);
    expect(prompt).toContain("2500");
    expect(prompt).toContain("3000");
    expect(prompt).toContain("硬性");
    expect(prompt).toContain("不得");
  });

  it("repairs a 1600-character chapter before accepting it and replaces stale facts", async () => {
    const prompts: string[] = [];
    const corrected = await enforceChapterWordCount({
      result: result(1600),
      ...range,
      revise: async (draft, prompt) => {
        expect(countChapterProseCharacters(draft)).toBe(1600);
        prompts.push(prompt);
        return result(2700, "修订正文证据");
      },
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("1600");
    expect(prompts[0]).toContain("900");
    expect(countChapterProseCharacters(corrected.options[0]!.draftText!)).toBe(
      2700,
    );
    expect(corrected.storyFacts?.summary).toBe("修订正文证据");
  });

  it.each([2500, 2750, 3000])(
    "accepts %i characters without another model call",
    async (length) => {
      const original = result(length);
      expect(
        await enforceChapterWordCount({
          result: original,
          ...range,
          revise: async () => {
            throw new Error("unexpected repair");
          },
        }),
      ).toBe(original);
    },
  );

  it("checks the maximum as well, without slicing off the chapter ending", async () => {
    const corrected = await enforceChapterWordCount({
      result: result(3400),
      ...range,
      revise: async (_draft, prompt) => {
        expect(prompt).toContain("400");
        return result(2900);
      },
    });
    expect(countChapterProseCharacters(corrected.options[0]!.draftText!)).toBe(
      2900,
    );
  });

  it("stops after two unsuccessful repairs and reports the actual count and range", async () => {
    let attempts = 0;
    await expect(
      enforceChapterWordCount({
        result: result(1600),
        ...range,
        revise: async () => {
          attempts += 1;
          return result(1700);
        },
      }),
    ).rejects.toThrow(/1700.*2500.*3000/u);
    expect(attempts).toBe(2);
  });

  it("uses the latest draft's measured deficit for the second repair", async () => {
    let attempts = 0;
    const corrected = await enforceChapterWordCount({
      result: result(1600),
      ...range,
      revise: async (draft, prompt) => {
        attempts += 1;
        if (attempts === 2) {
          expect(countChapterProseCharacters(draft)).toBe(2200);
          expect(prompt).toContain("300");
        }
        return result(attempts === 1 ? 2200 : 2750);
      },
    });
    expect(countChapterProseCharacters(corrected.options[0]!.draftText!)).toBe(
      2750,
    );
  });

  it("cannot hide a short extra option behind a valid first chapter", async () => {
    const original = result(2700);
    original.options.push(result(1600).options[0]!);
    const corrected = await enforceChapterWordCount({
      result: original,
      ...range,
      revise: async (draft) => {
        expect(countChapterProseCharacters(draft)).toBe(1600);
        return result(2800);
      },
    });
    expect(
      corrected.options.every(
        (option) => countChapterProseCharacters(option.draftText!) >= 2500,
      ),
    ).toBe(true);
  });

  it("reports the measured shortfall when the repair provider fails", async () => {
    let attempts = 0;
    await expect(
      enforceChapterWordCount({
        result: result(1600),
        ...range,
        revise: async () => {
          attempts += 1;
          throw new Error("network unavailable");
        },
      }),
    ).rejects.toThrow(/1600.*2500.*3000.*修订请求失败/u);
    expect(attempts).toBe(1);
  });

  it("does not treat a repair containing only a summary as a full manuscript", async () => {
    await expect(
      enforceChapterWordCount({
        result: result(1600),
        ...range,
        revise: async () =>
          normalizeNovelAgentCenterResult(
            '{"options":[{"summary":"概述"}]}',
            "task",
          ),
      }),
    ).rejects.toThrow(/1600/u);
  });

  it("ignores retired response preferences even when an old caller supplies them", () => {
    const generated = applyAiRuntimeBehavior({
      apiKey: "test",
      provider: "openai",
      model: "test",
      systemPrompt: "写完整章节",
      userPrompt: "渡河",
      conciseResponses: true,
      tokenEconomyMode: "concise",
    });
    expect(generated.systemPrompt).not.toContain("Prefer concise");
  });

  it.each(["novel-agent", "plot-tree/generate-chapters", "writing-assistant"])(
    "wires the range gate into %s before quality work",
    async (route) => {
      const source = await readFile(
        `apps/web/app/api/projects/[projectId]/${route}/route.ts`,
        "utf8",
      );
      expect(source).toContain("enforceChapterWordCount");
      expect(source.indexOf("await enforceChapterWordCount")).toBeLessThan(
        source.indexOf("const reviewChapterQuality"),
      );
      expect(source).not.toContain("conciseResponses");
      expect(source).not.toContain("tokenEconomyMode");
      expect(source).toContain(
        route === "writing-assistant"
          ? "draftText: revisedPayload.body"
          : "draftText: revisedDraftText",
      );
      expect(source).toContain("minimum: aiSettings.chapterWordCountMinimum");
    },
  );
});
