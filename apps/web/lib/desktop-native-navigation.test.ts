import { describe, expect, it } from "vitest";

import { shouldUseDesktopDocumentNavigation } from "./desktop-native-navigation";

describe("desktop document navigation", () => {
  it("keeps an unmodified primary click in Tauri inside the App Router", () => {
    expect(
      shouldUseDesktopDocumentNavigation({
        altKey: false,
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: false,
        runtime: "tauri",
        shiftKey: false,
      }),
    ).toBe(false);
  });

  it.each([
    { defaultPrevented: true },
    { button: 1 },
    { ctrlKey: true },
    { metaKey: true },
    { runtime: "web" },
  ])("keeps normal link behavior when %o", (override) => {
    expect(
      shouldUseDesktopDocumentNavigation({
        altKey: false,
        button: 0,
        ctrlKey: false,
        defaultPrevented: false,
        metaKey: false,
        runtime: "tauri",
        shiftKey: false,
        ...override,
      }),
    ).toBe(false);
  });
});
