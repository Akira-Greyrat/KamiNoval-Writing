import { describe, expect, it } from "vitest";

import {
  getProjectCollectionHeadline,
  getProjectEmptyStateMessage,
  getProjectProgressLabel,
  summarizeProjectCounts,
} from "./project-summary";

describe("project summary helpers", () => {
  it("returns a readable progress label from current Snowflake stage", () => {
    expect(getProjectProgressLabel(4)).toBe("第 4 阶段 · 扩写段落");
  });

  it("builds count cards for characters, scenes, and locations", () => {
    expect(
      summarizeProjectCounts({ characters: 3, scenes: 7, locations: 2 }),
    ).toEqual([
      { label: "角色", value: "3" },
      { label: "场景", value: "7" },
      { label: "场地", value: "2" },
    ]);
  });

  it("returns intentional empty-state copy for an empty library", () => {
    expect(getProjectCollectionHeadline(0)).toBe("还没有进行中的作品");
    expect(getProjectEmptyStateMessage()).toContain("故事控制台");
  });
});
