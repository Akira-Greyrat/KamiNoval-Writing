"use client";

import { useEffect } from "react";

function writeRuntimeLog(event: string, message?: string) {
  void fetch("/api/runtime/logs", {
    body: JSON.stringify({ event, message }),
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    method: "POST",
  }).catch(() => undefined);
}

export function RuntimeLogBridge() {
  useEffect(() => {
    writeRuntimeLog("app-started");

    const onError = (event: ErrorEvent) => {
      writeRuntimeLog("window-error", event.message || "Unknown client error");
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error ? event.reason.message : String(event.reason ?? "Unknown rejection");
      writeRuntimeLog("unhandled-rejection", reason);
    };
    const onSettingsChanged = () => {
      writeRuntimeLog("settings-updated");
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("kaminoval:settings-changed", onSettingsChanged);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("kaminoval:settings-changed", onSettingsChanged);
    };
  }, []);

  return null;
}
