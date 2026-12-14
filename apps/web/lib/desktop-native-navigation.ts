import type { MouseEvent as ReactMouseEvent } from "react";

interface DesktopDocumentNavigationInput {
  altKey: boolean;
  button: number;
  ctrlKey: boolean;
  defaultPrevented: boolean;
  metaKey: boolean;
  runtime?: string;
  shiftKey: boolean;
}

export function shouldUseDesktopDocumentNavigation({
  altKey,
  button,
  ctrlKey,
  defaultPrevented,
  metaKey,
  runtime,
  shiftKey,
}: DesktopDocumentNavigationInput) {
  // A full document reload throws away the hydrated workbench and forces all
  // project/settings data to be rebuilt. Keep App Router navigation for every
  // ordinary link, including inside the desktop WebView.
  void altKey;
  void button;
  void ctrlKey;
  void defaultPrevented;
  void metaKey;
  void runtime;
  void shiftKey;
  return false;
}

/**
 * Sidebar links deliberately keep Next's client navigation: forcing a document
 * reload discards the active workbench and makes every tab switch rehydrate.
 */
export function navigateDesktopDocumentLink(
  event: ReactMouseEvent<HTMLElement>,
) {
  // Keep this handler so existing sidebars retain a single navigation policy;
  // deliberately do not prevent the Link event. Next preserves the app shell
  // and browser-native modified-click behavior remains unchanged.
  void event;
}
