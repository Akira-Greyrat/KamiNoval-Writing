import { describe, expect, it } from "vitest";

import { selectGenreCapabilityPacks } from "./genre-capability-selection";

const packs = [
  { description: "以线索和可验证因果保持悬念。", genreHints: ["悬疑", "推理"], id: "suspense", label: "悬疑与推理" },
  { description: "用规则与代价支撑架空设定。", genreHints: ["奇幻", "玄幻"], id: "speculative", label: "架空与思辨世界" },
  { description: "关注目标、挑战与能力变化。", genreHints: ["冒险", "成长"], id: "adventure-growth", label: "冒险与成长" },
  { description: "以关系变化推动人物选择。", genreHints: ["言情", "恋爱"], id: "romance", label: "关系与情感" },
] as const;

describe("selectGenreCapabilityPacks", () => {
  it("ranks exact and inclusive tag matches first, then limits the visible lenses to three", () => {
    expect(selectGenreCapabilityPacks(packs, ["奇幻", "悬疑", "言情", "冒险"]).map((pack) => pack.id)).toEqual([
      "suspense",
      "speculative",
      "adventure-growth",
    ]);
  });

  it("keeps one useful generic lens visible before the author chooses a tag", () => {
    expect(selectGenreCapabilityPacks(packs, []).map((pack) => pack.id)).toEqual(["adventure-growth"]);
  });
});
