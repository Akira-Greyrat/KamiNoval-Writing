import { describe, expect, it } from "vitest";

import { WRITING_ALIGNMENT_LABELS } from "./writing-toolbar-labels";

describe("WRITING_ALIGNMENT_LABELS", () => {
  it("uses readable Chinese labels for every text alignment action", () => {
    expect(WRITING_ALIGNMENT_LABELS).toEqual({
      center: "居中",
      left: "左对齐",
      right: "右对齐",
    });
  });
});
