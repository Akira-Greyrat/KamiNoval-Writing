import { describe, expect, it } from "vitest";

import { recommendedGenreCapabilityPackIds } from "../src/genre-capability-packs";

describe("recommendedGenreCapabilityPackIds", () => {
  it("treats 后宫 and 多女主 as relationship dynamics rather than court intrigue", () => {
    const recommendations =
      recommendedGenreCapabilityPackIds("修仙、后宫、多女主");

    expect(recommendations).toContain("relationship-romance");
    expect(recommendations).not.toContain("court-intrigue");
  });

  it("keeps court intrigue tied to explicit political-power tags", () => {
    expect(recommendedGenreCapabilityPackIds("宫廷、权谋、夺嫡")).toContain(
      "court-intrigue",
    );
  });
});
