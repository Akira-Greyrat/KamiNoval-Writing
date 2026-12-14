import { describe, expect, it } from "vitest";

import { choosePostActionNavigation } from "./post-action-navigation";

describe("post-action navigation", () => {
  it("uses a document navigation in the desktop runtime", () => {
    expect(choosePostActionNavigation("tauri")).toBe("document");
  });

  it("keeps client-side navigation in the browser", () => {
    expect(choosePostActionNavigation("web")).toBe("router");
  });
});
