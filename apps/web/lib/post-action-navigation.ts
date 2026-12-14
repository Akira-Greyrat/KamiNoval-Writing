export function choosePostActionNavigation(runtime: string | undefined) {
  return runtime === "tauri" ? "document" : "router";
}
