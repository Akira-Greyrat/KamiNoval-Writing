import { describe, expect, it } from "vitest";

import {
  describeNovelAgentChapterResponse,
  normalizeNovelAgentCenterResult,
  recoverRawChapterDraft,
  visibleNovelAgentResponse,
} from "./result-normalizer";

describe("normalizeNovelAgentCenterResult", () => {
  it("assigns stable UI ids and default option labels", () => {
    const result = normalizeNovelAgentCenterResult(
      JSON.stringify({
        options: [
          {
            summary: "A continuation option.",
            artifactUpdates: [
              {
                kind: "writing-style",
                risk: "low",
                summary: "Remember a stylistic cue.",
                operations: [
                  { op: "append-note", note: "Use spare sensory details." },
                ],
              },
            ],
          },
        ],
      }),
      "task-1",
    );

    expect(result.options).toHaveLength(1);
    expect(result.options[0]?.title).toBe("Option 1");
    expect(result.options[0]?.label).toBe("Option 1");
    expect(result.options[0]?.uiId).toBe(
      `novel-agent-option-${result.options[0]?.id}`,
    );
    expect(result.artifactPatches).toHaveLength(1);
    expect(result.artifactPatches[0]?.uiId).toBe(
      `novel-agent-patch-${result.artifactPatches[0]?.id}`,
    );
  });

  it("falls back to review markdown when model output is malformed", () => {
    const result = normalizeNovelAgentCenterResult("not-json", "task-1");

    expect(result.options).toEqual([]);
    expect(result.artifactPatches).toEqual([]);
    expect(result.reviewMarkdown).toContain(
      "Unable to parse model output as JSON",
    );
  });

  it("accepts a complete chapter returned as a top-level option object", () => {
    const result = normalizeNovelAgentCenterResult(
      JSON.stringify({
        title: "听雨夜",
        summary: "陆知远在井口听见了不该出现的敲击。",
        content: "夜风擦过井沿。陆知远按住石壁，井底随即传来第二次敲击。",
      }),
      "task-top-level-option",
    );

    expect(result.options).toHaveLength(1);
    expect(result.options[0]).toMatchObject({
      title: "听雨夜",
      draftText: "夜风擦过井沿。陆知远按住石壁，井底随即传来第二次敲击。",
    });
  });

  it("accepts a complete chapter returned as a top-level option array", () => {
    const result = normalizeNovelAgentCenterResult(
      JSON.stringify([
        {
          title: "听雨夜",
          draftText: "井水在月光下泛起冷光，陆知远没有后退。",
        },
      ]),
      "task-top-level-options",
    );

    expect(result.options).toHaveLength(1);
    expect(result.options[0]?.draftText).toBe(
      "井水在月光下泛起冷光，陆知远没有后退。",
    );
  });

  it("recovers a complete raw manuscript from compatible models that omit the JSON wrapper", () => {
    const draft = recoverRawChapterDraft(
      "第 1 章：井口\n\n夜风擦过井沿。陆知远伸手按住石壁，听见底下传来第二次敲击。",
      {
        fallbackSummary: "陆知远在井口发现异响。",
        fallbackTitle: "井口",
        minimumCharacters: 20,
        taskId: "task-raw-prose",
      },
    );

    expect(draft).toMatchObject({
      summary: "陆知远在井口发现异响。",
      title: "井口",
    });
    expect(draft?.draftText).toBe(
      "夜风擦过井沿。陆知远伸手按住石壁，听见底下传来第二次敲击。",
    );
  });

  it("recovers a complete raw manuscript wrapped in a Markdown text fence", () => {
    const draft = recoverRawChapterDraft(
      "```markdown\n第 12 章：火不过河\n\n河风卷着灰烬，陆知远没有立刻过桥。他蹲在湿泥里摸到一截尚温的骨钉，才知道火并未越过河面。\n```",
      {
        fallbackSummary: "陆知远在河前察觉火势异常。",
        fallbackTitle: "火不过河",
        minimumCharacters: 20,
        taskId: "task-fenced-raw-prose",
      },
    );

    expect(draft?.draftText).toBe(
      "河风卷着灰烬，陆知远没有立刻过桥。他蹲在湿泥里摸到一截尚温的骨钉，才知道火并未越过河面。",
    );
  });

  it("drops provider reasoning wrappers before saving a raw manuscript", () => {
    const draft = recoverRawChapterDraft(
      "<think>先检查世界观与人物关系，再组织本章。</think>\n```text\n第 12 章：火不过河\n\n河风卷着灰烬，陆知远没有立刻过桥。他蹲在湿泥里摸到一截尚温的骨钉，才知道火并未越过河面。秦归晚在堤后按住短刀，提醒他河水正在倒流。\n```",
      {
        fallbackSummary: "陆知远在河前察觉火势异常。",
        fallbackTitle: "火不过河",
        minimumCharacters: 20,
        taskId: "task-reasoning-wrapped-prose",
      },
    );

    expect(draft?.draftText).toBe(
      "河风卷着灰烬，陆知远没有立刻过桥。他蹲在湿泥里摸到一截尚温的骨钉，才知道火并未越过河面。秦归晚在堤后按住短刀，提醒他河水正在倒流。",
    );
  });

  it("keeps only the final visible response for a failed-generation record", () => {
    expect(
      visibleNovelAgentResponse(
        "<analysis>先列出人物关系与章节节奏。</analysis>\n模型最终回复。",
      ),
    ).toBe("模型最终回复。");
    expect(visibleNovelAgentResponse("<think>尚未完成的推理")).toBe("");
  });

  it("does not mistake incomplete structured output for a saveable manuscript", () => {
    expect(
      recoverRawChapterDraft('{"options":[{"draftText":"只写了一半', {
        fallbackSummary: "",
        fallbackTitle: "",
        minimumCharacters: 20,
        taskId: "task-incomplete-json",
      }),
    ).toBeNull();
    expect(
      recoverRawChapterDraft(
        '```json\n{"options":[{"draftText":"只写了一半"\n```',
        {
          fallbackSummary: "",
          fallbackTitle: "",
          minimumCharacters: 20,
          taskId: "task-fenced-json",
        },
      ),
    ).toBeNull();
    expect(
      recoverRawChapterDraft('```json\n{"options":[{"draftText":"只写了一半"', {
        fallbackSummary: "",
        fallbackTitle: "",
        minimumCharacters: 20,
        taskId: "task-unclosed-json",
      }),
    ).toBeNull();
  });

  it("describes an unrecognized response shape without retaining model text", () => {
    expect(
      describeNovelAgentChapterResponse(
        JSON.stringify({
          choices: [{ message: "provider-specific envelope" }],
        }),
      ),
    ).toBe("模型返回 JSON 对象（字段：choices；约 54 字符）。");
  });
});
