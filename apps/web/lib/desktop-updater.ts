import { KAMI_RUNTIME_EVENT } from "./desktop-runtime";

function desktopBridgeVersion() {
  if (typeof window === "undefined") return undefined;
  const runtime = window.kamiDesktop?.runtime;
  return runtime?.isDesktop
    ? runtime.appVersion?.trim() || undefined
    : undefined;
}

export function isDesktopRuntime() {
  return (
    desktopBridgeVersion() !== undefined ||
    (typeof document !== "undefined" &&
      document.documentElement.dataset.runtime === "tauri")
  );
}

/**
 * The desktop bridge establishes its runtime marker asynchronously after the
 * initial React render. Settings pages must therefore observe the marker
 * instead of treating their first browser fallback render as final.
 */
export function subscribeDesktopRuntime(
  listener: (isDesktop: boolean) => void,
) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const onRuntimeReady = () => listener(isDesktopRuntime());
  window.addEventListener(KAMI_RUNTIME_EVENT, onRuntimeReady);
  return () => window.removeEventListener(KAMI_RUNTIME_EVENT, onRuntimeReady);
}

export async function currentDesktopVersion() {
  const bridgeVersion = desktopBridgeVersion();
  if (bridgeVersion) return bridgeVersion;
  if (!isDesktopRuntime()) return null;
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}
