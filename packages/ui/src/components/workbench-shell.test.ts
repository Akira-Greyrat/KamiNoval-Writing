import { describe, expect, it } from "vitest";

import {
  getWorkbenchShellClassNames,
  getWorkbenchSurfaceClassNames,
} from "./workbench-shell";

describe("workbench shell variants", () => {
  it("returns different layout classes for control, editor, and detail", () => {
    expect(getWorkbenchShellClassNames("control")).toContain("workbench-shell--control");
    expect(getWorkbenchShellClassNames("editor")).toContain("workbench-shell--editor");
    expect(getWorkbenchShellClassNames("detail")).toContain("workbench-shell--detail");
  });

  it("maps panel surfaces to glass and parchment tokens", () => {
    expect(getWorkbenchSurfaceClassNames("glass")).toContain("kv-glass-panel");
    expect(getWorkbenchSurfaceClassNames("parchment")).toContain("kv-parchment-panel");
  });
});
