export interface AppKeyboardShortcut {
  description: string;
  id:
    | "new-project"
    | "open-settings"
    | "toggle-assistant"
    | "toggle-left-sidebar"
    | "undo"
    | "redo"
    | "cut"
    | "copy"
    | "paste"
    | "select-all"
    | "reload"
    | "zoom-in"
    | "zoom-out"
    | "reset-zoom"
    | "close-window";
  label: string;
  shortcut: string;
}

export const APP_KEYBOARD_SHORTCUTS: readonly AppKeyboardShortcut[] = [
  { id: "new-project", label: "New project", description: "Create a new project.", shortcut: "Ctrl+N" },
  { id: "open-settings", label: "Open settings", description: "Open application settings.", shortcut: "Ctrl+," },
  { id: "toggle-assistant", label: "Toggle writing assistant", description: "Open or close the writing assistant.", shortcut: "Ctrl+Shift+A" },
  { id: "toggle-left-sidebar", label: "Toggle project sidebar", description: "Open or close the project sidebar.", shortcut: "Ctrl+Shift+B" },
  { id: "undo", label: "Undo", description: "Undo current edit.", shortcut: "Ctrl+Z" },
  { id: "redo", label: "Redo", description: "Redo current edit.", shortcut: "Ctrl+Y" },
  { id: "cut", label: "Cut", description: "Cut selection.", shortcut: "Ctrl+X" },
  { id: "copy", label: "Copy", description: "Copy selection.", shortcut: "Ctrl+C" },
  { id: "paste", label: "Paste", description: "Paste clipboard.", shortcut: "Ctrl+V" },
  { id: "select-all", label: "Select all", description: "Select focused content.", shortcut: "Ctrl+A" },
  { id: "reload", label: "Reload", description: "Reload window.", shortcut: "Ctrl+R" },
  { id: "zoom-in", label: "Zoom in", description: "Increase window zoom.", shortcut: "Ctrl++" },
  { id: "zoom-out", label: "Zoom out", description: "Decrease window zoom.", shortcut: "Ctrl+-" },
  { id: "reset-zoom", label: "Reset zoom", description: "Reset window zoom.", shortcut: "Ctrl+0" },
  { id: "close-window", label: "Close window", description: "Close main window.", shortcut: "Ctrl+W" },
];

export function normalizeKeyboardShortcut(event: KeyboardEvent) {
  const parts: string[] = [];

  if (event.ctrlKey || event.metaKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");

  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  if (["Control", "Alt", "Shift", "Meta"].includes(key)) {
    return "";
  }

  parts.push(key);
  return parts.join("+");
}

export function mergeKeyboardShortcuts(value: unknown): Record<AppKeyboardShortcut["id"], string> {
  const defaults = Object.fromEntries(
    APP_KEYBOARD_SHORTCUTS.map((shortcut) => [shortcut.id, shortcut.shortcut]),
  ) as Record<AppKeyboardShortcut["id"], string>;

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return defaults;
  }

  for (const shortcut of APP_KEYBOARD_SHORTCUTS) {
    const stored = (value as Record<string, unknown>)[shortcut.id];
    if (typeof stored === "string" && stored.trim()) {
      defaults[shortcut.id] = stored.trim();
    }
  }

  return defaults;
}
