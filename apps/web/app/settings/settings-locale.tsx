"use client";

import { useEffect, useState } from "react";

import { LOCAL_SETTINGS_CHANGED_EVENT } from "../app-settings-effects";

export type SettingsLocale = "en" | "zh";

function normalizeLocale(value: unknown): SettingsLocale {
  return typeof value === "string" && value.toLowerCase().startsWith("en") ? "en" : "zh";
}

function readDocumentLocale(): SettingsLocale {
  return normalizeLocale(document.documentElement.lang);
}

export function useSettingsLocale() {
  // Client components can still be pre-rendered by Next.js. Start with the
  // Chinese product default and inspect `document` only after hydration.
  const [locale, setLocale] = useState<SettingsLocale>("zh");

  useEffect(() => {
    let cancelled = false;

    setLocale(readDocumentLocale());

    void fetch("/api/settings/local", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as { settings?: { locale?: unknown } };
        if (!cancelled) {
          setLocale(normalizeLocale(payload.settings?.locale));
        }
      })
      .catch(() => undefined);

    const onSettingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ locale?: unknown }>).detail;

      if (detail && typeof detail === "object" && "locale" in detail) {
        setLocale(normalizeLocale(detail.locale));
      }
    };

    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    };
  }, []);

  return locale;
}

export function SettingsLocaleText({ en, zh }: { en: string; zh: string }) {
  return <>{useSettingsLocale() === "en" ? en : zh}</>;
}
