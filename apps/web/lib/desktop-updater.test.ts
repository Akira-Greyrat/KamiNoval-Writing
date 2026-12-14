import { afterEach, describe, expect, it } from "vitest";

import {
  currentDesktopVersion,
  isDesktopRuntime,
  subscribeDesktopRuntime,
} from "./desktop-updater";
import { KAMI_RUNTIME_EVENT } from "./desktop-runtime";

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: originalDocument,
    writable: true,
  });
});

describe("subscribeDesktopRuntime", () => {
  it("notifies settings when the desktop bridge becomes ready after first render", () => {
    const listeners = new Map<string, EventListener>();
    const root = { dataset: { runtime: "web" } };
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { documentElement: root },
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        addEventListener: (type: string, listener: EventListener) =>
          listeners.set(type, listener),
        removeEventListener: (type: string) => listeners.delete(type),
      },
      writable: true,
    });

    const observed: boolean[] = [];
    const unsubscribe = subscribeDesktopRuntime((isDesktop) =>
      observed.push(isDesktop),
    );

    root.dataset.runtime = "tauri";
    listeners.get(KAMI_RUNTIME_EVENT)?.(new Event(KAMI_RUNTIME_EVENT));
    unsubscribe();

    expect(observed).toEqual([true]);
    expect(listeners.has(KAMI_RUNTIME_EVENT)).toBe(false);
  });

  it("uses the installed desktop bridge version while the DOM marker is still catching up", async () => {
    const root = { dataset: { runtime: "web" } };
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { documentElement: root },
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        kamiDesktop: {
          runtime: {
            appVersion: "1.0.31",
            isDesktop: true,
            kind: "tauri",
            platform: "windows",
          },
        },
      },
      writable: true,
    });

    expect(isDesktopRuntime()).toBe(true);
    await expect(currentDesktopVersion()).resolves.toBe("1.0.31");
  });
});
