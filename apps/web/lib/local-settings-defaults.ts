export type LocalCloseAction = "ask" | "quit" | "tray";

export const DEFAULT_LOCAL_APP_SETTINGS = {
  closeAction: "ask",
  logEnabled: true,
  turnCompleteNotification: true,
} as const satisfies {
  closeAction: LocalCloseAction;
  logEnabled: boolean;
  turnCompleteNotification: boolean;
};

type DefaultBooleanSetting = "logEnabled" | "turnCompleteNotification";

export function resolveLocalBooleanSetting(
  settings: Record<string, unknown> | null | undefined,
  key: DefaultBooleanSetting,
) {
  const value = settings?.[key];

  return typeof value === "boolean" ? value : DEFAULT_LOCAL_APP_SETTINGS[key];
}

export function resolveLocalCloseAction(
  settings: Record<string, unknown> | null | undefined,
): LocalCloseAction {
  const value = settings?.closeAction;

  return value === "ask" || value === "quit" || value === "tray"
    ? value
    : DEFAULT_LOCAL_APP_SETTINGS.closeAction;
}
