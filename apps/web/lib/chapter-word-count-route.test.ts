import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProject, type ProjectData } from "@kaminoval/domain";
import type { GenerateTextInput } from "@kaminoval/providers";
import { POST } from "../app/api/projects/[projectId]/novel-agent/route";

let project: ProjectData;
let saved: ProjectData | undefined;
const generateText = vi.fn();
// Resolve the workspace's source-only skills package without replacing its logic.
vi.mock(
  "@kaminoval/skills",
  () => import("../../../packages/skills/src/index"),
);
vi.mock("@kaminoval/providers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@kaminoval/providers")>();
  return {
    ...actual,
    aiRuntime: {
      ...actual.aiRuntime,
      generateText: (input: GenerateTextInput) => generateText(input),
    },
  };
});
vi.mock("./storage", () => ({
  getStorage: () => ({
    loadProject: async () => structuredClone(project),
    saveProject: async (value: ProjectData) => {
      saved = structuredClone(value);
    },
  }),
}));
vi.mock("./effective-ai-settings", () => ({
  loadEffectiveAiSettings: async () => ({
    apiKey: "test",
    provider: "openai",
    model: "test",
    maxTokens: 1600,
    chapterWordCountMinimum: 2500,
    chapterWordCountMaximum: 3000,
    chapterTargetWordCount: 2750,
    conciseResponses: true,
    tokenEconomyMode: "concise",
    temperature: 0.7,
    streamIdleTimeoutMs: 60000,
  }),
}));

function prose(length: number) {
  return JSON.stringify({
    options: [
      { title: "渡河", summary: "陆知远渡河", draftText: "文".repeat(length) },
    ],
  });
}
function response(text: string) {
  return { text, provider: "openai", model: "test" };
}
async function request() {
  return POST(
    new Request("http://localhost/api/projects/project-1/novel-agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "生成并保存本章",
        taskType: "generate-chapter",
        chapterId: "chapter-1",
        sceneId: "scene-1",
        saveGeneratedDraft: true,
      }),
    }),
    { params: Promise.resolve({ projectId: "project-1" }) },
  );
}

describe("chapter generation route length gate", () => {
  beforeEach(() => {
    generateText.mockReset();
    saved = undefined;
    project = createEmptyProject({ name: "篇幅回归" });
    project.id = "project-1";
    project.chapters = [
      {
        id: "chapter-1",
        title: "渡河",
        summary: "",
        content: "旧章节正文",
        sceneIds: ["scene-1"],
      },
    ];
    project.scenes = [
      {
        id: "scene-1",
        chapterId: "chapter-1",
        title: "渡河",
        context: "旧章节正文",
        locationId: "",
        characters: [],
        conflict: "",
        dialogueMode: "free",
        dialogueScript: "",
        granularity: "chapter",
        dialogueHistory: [],
        draftCandidates: [],
        connections: [],
      },
    ];
  });
  afterEach(() => vi.restoreAllMocks());

  it("persists the repaired full chapter, not the 1600-character initial response", async () => {
    generateText.mockImplementation(async (input: GenerateTextInput) => {
      if (input.userPrompt.includes("[chapter-quality-gate]"))
        return response("{}");
      expect(input.conciseResponses).toBeUndefined();
      expect(input.tokenEconomyMode).toBeUndefined();
      return response(
        prose(
          input.userPrompt.includes("[chapter-word-count-repair]")
            ? 2700
            : 1600,
        ),
      );
    });
    const result = await request();
    expect(result.status).toBe(200);
    expect(saved?.chapters[0]?.content?.length).toBe(2700);
    expect(saved?.scenes[0]?.context.length).toBe(2700);
  });

  it("keeps the existing chapter when every repair remains too short", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    generateText.mockResolvedValue(response(prose(1600)));
    const result = await request();
    expect(result.status).toBe(502);
    expect((await result.json()).error).toMatch(/1600.*2500.*3000/u);
    expect(saved).toBeUndefined();
    expect(project.chapters[0]?.content).toBe("旧章节正文");
    expect(generateText).toHaveBeenCalledTimes(3);
  });

  it("does not invoke additional review calls during ordinary chapter generation", async () => {
    let reviews = 0;
    generateText.mockImplementation(async (input: GenerateTextInput) => {
      if (input.userPrompt.includes("[chapter-quality-gate]")) {
        reviews += 1;
        return response(
          JSON.stringify({
            qualityReview: {
              overallSummary: "审校",
              items: [
                {
                  label: "展示与解释",
                  score: reviews === 1 ? 50 : 90,
                  evidence: ["文"],
                  criteria: [],
                  recommendations: ["减少重复"],
                },
              ],
            },
          }),
        );
      }
      return response(
        prose(
          input.userPrompt.includes("根据以下带证据的章节质量报告")
            ? 1600
            : 2700,
        ),
      );
    });
    const result = await request();
    expect(result.status).toBe(200);
    expect(reviews).toBe(0);
    expect(saved?.chapters[0]?.content?.length).toBe(2700);
    expect((await result.json()).result.options[0].draftText.length).toBe(2700);
  });
});
