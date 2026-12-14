import { describe, expect, it } from "vitest";

import {
  WRITING_SELECTION_AI_ACTIONS,
  type WritingSelectionAiAction,
} from "./writing-revision-guidance";

describe("WRITING_SELECTION_AI_ACTIONS", () => {
  const transformActions: WritingSelectionAiAction[] = [
    "expand-action",
    "expand-detail",
    "expand-psychology",
    "polish",
    "rewrite",
  ];

  it("keeps every selection operation under the same anti-template quality rules", () => {
    for (const action of transformActions) {
      const instruction = WRITING_SELECTION_AI_ACTIONS[action].instruction;

      expect(instruction).toContain("不新增或改写既有事实");
      expect(instruction).toContain("重复");
      expect(instruction).toContain("比喻");
      expect(instruction).toContain("不是……而是……");
      expect(instruction).toContain("只修选段中能指认的问题");
      expect(instruction).toContain("反转、异象、结论或章末钩子");
    }
  });

  it("keeps the operation-specific writing objective", () => {
    expect(WRITING_SELECTION_AI_ACTIONS.polish.instruction).toContain("润色");
    expect(WRITING_SELECTION_AI_ACTIONS.rewrite.instruction).toContain("重写");
    expect(WRITING_SELECTION_AI_ACTIONS["expand-action"].instruction).toContain("动作");
  });
});
