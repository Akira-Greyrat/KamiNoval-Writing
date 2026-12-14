import { describe, expect, it } from "vitest";

import { characterSchema } from "../src";

const baseCharacter = {
  id: "character_1",
  name: "林岚",
  appearance: "深蓝雨衣。",
  personality: "冷静而执拗。",
  backstory: "从雾港归来。",
  motivation: "寻找失踪的姐姐。",
  behaviorPatterns: [],
  flavorTags: [],
  capabilities: [],
  periods: [],
  relationships: [],
};

describe("character tags", () => {
  it("keeps older character records readable and defaults their user tags", () => {
    expect(characterSchema.parse(baseCharacter).tags).toEqual([]);
  });

  it("persists user-defined role tags separately from radar flavor tags", () => {
    expect(
      characterSchema.parse({
        ...baseCharacter,
        tags: ["主角", "调查者"],
      }).tags,
    ).toEqual(["主角", "调查者"]);
  });
});
