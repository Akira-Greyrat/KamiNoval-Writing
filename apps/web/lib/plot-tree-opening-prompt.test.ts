import { describe, expect, it } from "vitest";

import { buildOpeningSuggestionPrompt } from "./plot-tree-opening-prompt";

describe("buildOpeningSuggestionPrompt", () => {
  it("treats the author's custom opening as a binding input for every recommendation", () => {
    const prompt = buildOpeningSuggestionPrompt({
      projectName: "青云宗",
      genreTags: ["修仙", "东方玄幻"],
      openingStyle: "危机开场",
      opening: "主角是现代社畜，加班睡着后醒来成了青云宗宗主。",
      storyContract: {},
    });

    expect(prompt).toContain("主角是现代社畜，加班睡着后醒来成了青云宗宗主。");
    expect(prompt).toContain("三个方向都必须保留其中的人物、事件与前提");
    expect(prompt).toContain("本次只生成大纲，可用“主角”作为临时规划角色");
    expect(prompt).toContain("不得创建人物档案或返回人物创建补丁");
    expect(prompt).toContain("生成正文前必须先创建或确认主角档案");
    expect(prompt).toContain(
      "不得为其返回 create-record、create-character、protagonistArtifactUpdate",
    );
  });

  it("does not invent a custom opening instruction when the field is blank", () => {
    const prompt = buildOpeningSuggestionPrompt({
      projectName: "青云宗",
      genreTags: [],
      openingStyle: "",
      opening: "   ",
      storyContract: {},
    });

    expect(prompt).toContain("作者未填写自定义第一幕构想");
  });
});
