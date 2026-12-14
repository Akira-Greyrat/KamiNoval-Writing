import { describe, expect, it } from "vitest";

import { projectAssistantMessageSchema } from "../src/schemas/project";

describe("assistant thinking trace persistence", () => {
  it("retains a completed visible thinking summary with a stored message", () => {
    const message = projectAssistantMessageSchema.parse({
      content: "已生成章节提纲。",
      createdAt: "2026-08-31T00:00:00.000Z",
      id: "assistant-1",
      role: "assistant",
      thinking: {
        status: "done",
        steps: ["读取项目上下文。", "生成章节提纲。"],
        title: "处理过程",
      },
    });

    expect(message.thinking).toEqual({
      status: "done",
      steps: ["读取项目上下文。", "生成章节提纲。"],
      title: "处理过程",
    });
  });

  it("keeps older messages valid when no thinking summary was stored", () => {
    const message = projectAssistantMessageSchema.parse({
      content: "历史回复。",
      createdAt: "2026-08-31T00:00:00.000Z",
      id: "assistant-legacy",
      role: "assistant",
    });

    expect(message.thinking).toBeUndefined();
  });
});
