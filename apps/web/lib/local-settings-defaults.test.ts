import { describe, expect, it } from "vitest";

import {
  DEFAULT_LOCAL_APP_SETTINGS,
  resolveLocalBooleanSetting,
  resolveLocalCloseAction,
} from "./local-settings-defaults";

describe("local settings defaults", () => {
  it("asks before closing when closeAction has not been persisted", () => {
    expect(DEFAULT_LOCAL_APP_SETTINGS.closeAction).toBe("ask");
    expect(resolveLocalCloseAction({})).toBe("ask");
  });

  it("enables turn completion notifications when the setting is absent", () => {
    expect(DEFAULT_LOCAL_APP_SETTINGS.turnCompleteNotification).toBe(true);
    expect(resolveLocalBooleanSetting({}, "turnCompleteNotification")).toBe(true);
  });

  it("enables runtime logs when the setting is absent", () => {
    expect(DEFAULT_LOCAL_APP_SETTINGS.logEnabled).toBe(true);
    expect(resolveLocalBooleanSetting({}, "logEnabled")).toBe(true);
  });

  it("preserves explicit user choices", () => {
    expect(resolveLocalCloseAction({ closeAction: "quit" })).toBe("quit");
    expect(resolveLocalCloseAction({ closeAction: "tray" })).toBe("tray");
    expect(resolveLocalBooleanSetting({ logEnabled: false }, "logEnabled")).toBe(false);
    expect(
      resolveLocalBooleanSetting(
        { turnCompleteNotification: false },
        "turnCompleteNotification",
      ),
    ).toBe(false);
  });

  it("falls back safely for invalid persisted values", () => {
    expect(resolveLocalCloseAction({ closeAction: "invalid" })).toBe("ask");
    expect(resolveLocalBooleanSetting({ logEnabled: "yes" }, "logEnabled")).toBe(true);
  });
});
