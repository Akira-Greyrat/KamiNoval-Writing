import { describe, expect, it } from "vitest";

import { nextActiveWritingStyleId } from "./writing-style-activation";

describe("writing style activation", () => {
  it("activates the selected writing style immediately", () => {
    expect(nextActiveWritingStyleId("style-muted", "style-epic")).toBe(
      "style-epic",
    );
  });

  it("clears the active writing style when its own toggle is used", () => {
    expect(nextActiveWritingStyleId("style-epic", "style-epic")).toBeUndefined();
  });
});
