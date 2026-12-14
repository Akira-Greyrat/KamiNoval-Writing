export type KamiRuntimeKind = "web" | "tauri";

export interface KamiDesktopInfo {
  appVersion: string;
  isDesktop: boolean;
  platform: string;
  runtimeUrl?: string;
}

export interface KamiRuntimeState {
  appVersion?: string;
  isDesktop: boolean;
  kind: KamiRuntimeKind;
  platform: string;
  runtimeUrl?: string;
}

export const KAMI_RUNTIME_EVENT = "kami:runtime-ready";

export function createWebRuntimeState(): KamiRuntimeState {
  return {
    isDesktop: false,
    kind: "web",
    platform: "web",
  };
}

export function normalizeDesktopInfo(info: KamiDesktopInfo): KamiRuntimeState {
  return {
    appVersion: info.appVersion,
    isDesktop: info.isDesktop,
    kind: info.isDesktop ? "tauri" : "web",
    platform: info.platform || "unknown",
    runtimeUrl: info.runtimeUrl,
  };
}

export function applyRuntimeState(state: KamiRuntimeState) {
  if (typeof document === "undefined") {
    return;
  }

  const root = document.documentElement;
  root.dataset.runtime = state.kind;
  root.dataset.platform = state.platform;
  root.classList.toggle("kv-runtime-tauri", state.kind === "tauri");

  document.body.dataset.runtime = state.kind;
  document.body.dataset.platform = state.platform;
  document.body.classList.toggle("kv-runtime-tauri", state.kind === "tauri");

  window.dispatchEvent(
    new CustomEvent<KamiRuntimeState>(KAMI_RUNTIME_EVENT, {
      detail: state,
    }),
  );
}
