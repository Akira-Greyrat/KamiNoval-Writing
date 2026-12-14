import { describe, expect, it } from "vitest";

import { AiResponseError } from "./errors";
import { normalizeSuggestionText } from "./normalize-suggestions";

describe("normalizeSuggestionText", () => {
  it("extracts numbered suggestions into value objects", () => {
    const result = normalizeSuggestionText(
      "1. First idea\n2. Second idea\n3. Third idea",
    );

    expect(result).toEqual([
      { value: "First idea" },
      { value: "Second idea" },
      { value: "Third idea" },
    ]);
  });

  it("trims bullet formatting and limits to three suggestions", () => {
    const result = normalizeSuggestionText(
      "- First idea\n- Second idea\n- Third idea\n- Fourth idea",
    );

    expect(result).toEqual([
      { value: "First idea" },
      { value: "Second idea" },
      { value: "Third idea" },
    ]);
  });

  it("deduplicates repeated values", () => {
    const result = normalizeSuggestionText(
      "1. Shared idea\n2. Shared idea\n3. Distinct idea",
    );

    expect(result).toEqual([
      { value: "Shared idea" },
      { value: "Distinct idea" },
    ]);
  });

  it("throws when no usable suggestions are found", () => {
    expect(() => normalizeSuggestionText("   ")).toThrowError(
      new AiResponseError("Generated response was empty."),
    );
  });
});
