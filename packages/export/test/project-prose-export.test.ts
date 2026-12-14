import { createEmptyProject } from "@kaminoval/domain";
import { describe, expect, it } from "vitest";

import { exportProjectProseText } from "../src";

describe("project prose TXT artifact", () => {
  it("exports saved chapter bodies in project order without chapter summaries", () => {
    const project = createEmptyProject({ name: "雨巷记" });
    project.chapters = [
      {
        id: "chapter-one",
        title: "第 1 章：听雨夜",
        summary: "这一章的摘要不应出现在正文 TXT 中。",
        content: "雨落在屋檐上。\n少年推门而入。",
        sceneIds: [],
      },
      {
        id: "chapter-two",
        title: "第 2 章：井畔",
        summary: "第二章摘要也不应被导出。",
        content: "井水映出一张陌生的脸。",
        sceneIds: [],
      },
      {
        id: "chapter-three",
        title: "第 3 章：尚未写作",
        summary: "没有正文时不应留下空章节标题。",
        sceneIds: [],
      },
    ];

    const artifact = exportProjectProseText(project);

    expect(artifact.filename).toBe("雨巷记-正文.txt");
    expect(artifact.text).toBe(
      "\uFEFF第 1 章：听雨夜\r\n\r\n雨落在屋檐上。\r\n少年推门而入。\r\n\r\n\r\n第 2 章：井畔\r\n\r\n井水映出一张陌生的脸。\r\n",
    );
    expect(artifact.text).not.toContain("摘要不应");
    expect(artifact.text).not.toContain("尚未写作");
  });

  it("adds the chapter number when a saved chapter title only contains its name", () => {
    const project = createEmptyProject({ name: "雨巷记" });
    project.chapters = [
      {
        id: "chapter-one",
        title: "听雨夜，长街深处一盏灯",
        summary: "",
        content: "正文内容。",
        sceneIds: [],
      },
    ];

    expect(exportProjectProseText(project).text).toBe(
      "\uFEFF第 1 章：听雨夜，长街深处一盏灯\r\n\r\n正文内容。\r\n",
    );
  });
});
