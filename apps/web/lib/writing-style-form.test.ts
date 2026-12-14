import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWritingStyle } from "@kaminoval/domain";

import { deleteWritingStyle, parseWritingStyleFormData } from "./writing-style-form";

describe("writing style form helpers", () => {
  it("normalizes text lists and style fields", () => {
    const formData = new FormData();
    formData.set("name", "  冷调悬疑  ");
    formData.set("tags", "克制, 都市\n夜雨");
    formData.set("preferredPatterns", "物件动作\n留白");
    formData.set("avoidances", "感叹号, 解释情绪");
    formData.set("pointOfView", " 第三人称限知 ");

    const parsed = parseWritingStyleFormData(formData);

    expect(parsed.name).toBe("冷调悬疑");
    expect(parsed.tags).toEqual(["克制", "都市", "夜雨"]);
    expect(parsed.preferredPatterns).toEqual(["物件动作", "留白"]);
    expect(parsed.avoidances).toEqual(["感叹号", "解释情绪"]);
    expect(parsed.pointOfView).toBe("第三人称限知");
  });

  it("clears the active reference when deleting the active style", () => {
    const project = createEmptyProject();
    const active = createEmptyWritingStyle({ name: "当前" });
    const other = createEmptyWritingStyle({ name: "备用" });
    project.writingStyles = [active, other];
    project.activeWritingStyleId = active.id;

    deleteWritingStyle(project, active.id);

    expect(project.writingStyles).toEqual([other]);
    expect(project.activeWritingStyleId).toBeUndefined();
  });
});
