"use client";

import { useEffect } from "react";

import { normalizeAppTheme } from "../lib/app-theme";

export type LocalAppSettingValue = boolean | number | string;
export type LocalAppSettings = Record<string, LocalAppSettingValue>;

export const LOCAL_SETTINGS_CHANGED_EVENT = "kaminoval:settings-changed";
export const APP_SETTINGS_READY_EVENT = "kaminoval:settings-ready";
export const SETTINGS_RETURN_ORIGIN_STORAGE_KEY = "kaminoval:settings-return-origin";

const DEFAULT_EFFECT_SETTINGS = {
  backgroundImage: "/account/auth-watercolor-story.png",
  backgroundPreset: "mist",
  cursorSpotlight: true,
  cursorSpotlightColor: "#3d84d8",
  leftRailWidth: 304,
  locale: "zh",
  rightRailWidth: 420,
  theme: "light",
  uiDensity: "compact",
  uiFontScale: "small",
  terminalColorMode: "native",
  writeFontPreset: "system",
  writeFontSizePx: 16,
  writeLineHeight: 1.8,
} as const;

let currentSettings: LocalAppSettings = {};

function isRecord(value: unknown): value is LocalAppSettings {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

function settingString(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function settingBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function lightweightMotionEnabled(settings: LocalAppSettings) {
  if (typeof settings.lightweightMotion === "boolean") {
    return settings.lightweightMotion;
  }

  // Preserve the intent of settings saved by earlier builds, where the
  // inverse preference was named "reduceMotion".
  if (typeof settings.reduceMotion === "boolean") {
    return !settings.reduceMotion;
  }

  return true;
}

function fontScaleFactor(scale: string) {
  if (scale === "large") {
    return "1";
  }

  if (scale === "medium") {
    return "0.88";
  }

  return "0.82";
}

function writeFontStack(settings: LocalAppSettings) {
  const preset = settingString(settings.writeFontPreset, DEFAULT_EFFECT_SETTINGS.writeFontPreset);
  const custom = settingString(settings.writeCustomFontFamily, "");

  if (preset === "serif") {
    return 'var(--font-kv-display), "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
  }

  if (preset === "mono") {
    return 'var(--font-kv-mono), "JetBrains Mono", Consolas, monospace';
  }

  if (preset === "custom" && custom) {
    return `${custom}, var(--font-kv-body), "Microsoft YaHei", sans-serif`;
  }

  return 'var(--font-kv-body), "Microsoft YaHei", "PingFang SC", sans-serif';
}

function normalizeHexColor(value: unknown) {
  const color = typeof value === "string" ? value.trim().toLowerCase() : "";

  return /^#[0-9a-f]{6}$/.test(color)
    ? color
    : DEFAULT_EFFECT_SETTINGS.cursorSpotlightColor;
}

function parseHexColor(color: string) {
  return {
    b: Number.parseInt(color.slice(5, 7), 16),
    g: Number.parseInt(color.slice(3, 5), 16),
    r: Number.parseInt(color.slice(1, 3), 16),
  };
}

function rgbString({ b, g, r }: { b: number; g: number; r: number }) {
  return `${r} ${g} ${b}`;
}

function applyThemePreference(theme: string) {
  const root = document.documentElement;
  const mode = normalizeAppTheme(theme);
  root.dataset.kvAppTheme = mode;
  root.dataset.kvTheme = mode;
  root.setAttribute("data-theme", mode);
  root.setAttribute("data-mode", mode);
  root.classList.toggle("dark", mode === "dark");
  root.classList.toggle("light", mode === "light");
}

function persistWorkbenchWidths(settings: LocalAppSettings) {
  const left = Math.round(
    clampNumber(settings.leftRailWidth, DEFAULT_EFFECT_SETTINGS.leftRailWidth, 180, 480),
  );
  const right = Math.round(
    clampNumber(settings.rightRailWidth, DEFAULT_EFFECT_SETTINGS.rightRailWidth, 240, 760),
  );

  document.documentElement.style.setProperty("--kv-project-left-rail-width", `${left}px`);
  document.documentElement.style.setProperty("--kv-project-right-rail-width", `${right}px`);
  window.localStorage.setItem("kun.layout.leftSidebarWidth", String(left));
  window.localStorage.setItem("kun.layout.rightInspectorWidth", String(right));
}

const TERMINAL_COLOR_FIELDS = [
  ["terminalBackground", "--kv-terminal-background"],
  ["terminalForeground", "--kv-terminal-foreground"],
  ["terminalCursor", "--kv-terminal-cursor"],
  ["terminalSelection", "--kv-terminal-selection"],
  ["terminalAnsiBlack", "--kv-terminal-ansi-black"],
  ["terminalAnsiRed", "--kv-terminal-ansi-red"],
  ["terminalAnsiGreen", "--kv-terminal-ansi-green"],
  ["terminalAnsiYellow", "--kv-terminal-ansi-yellow"],
  ["terminalAnsiBlue", "--kv-terminal-ansi-blue"],
  ["terminalAnsiMagenta", "--kv-terminal-ansi-magenta"],
  ["terminalAnsiCyan", "--kv-terminal-ansi-cyan"],
  ["terminalAnsiWhite", "--kv-terminal-ansi-white"],
  ["terminalAnsiBrightBlack", "--kv-terminal-ansi-bright-black"],
  ["terminalAnsiBrightRed", "--kv-terminal-ansi-bright-red"],
  ["terminalAnsiBrightGreen", "--kv-terminal-ansi-bright-green"],
  ["terminalAnsiBrightYellow", "--kv-terminal-ansi-bright-yellow"],
  ["terminalAnsiBrightBlue", "--kv-terminal-ansi-bright-blue"],
  ["terminalAnsiBrightMagenta", "--kv-terminal-ansi-bright-magenta"],
  ["terminalAnsiBrightCyan", "--kv-terminal-ansi-bright-cyan"],
  ["terminalAnsiBrightWhite", "--kv-terminal-ansi-bright-white"],
] as const;

const DARK_TERMINAL_PALETTE = {
  terminalAnsiBlack: "#000000",
  terminalAnsiBlue: "#6cb6ff",
  terminalAnsiBrightBlack: "#6b7280",
  terminalAnsiBrightBlue: "#8cb6ff",
  terminalAnsiBrightCyan: "#7ce4ec",
  terminalAnsiBrightGreen: "#9ee787",
  terminalAnsiBrightMagenta: "#e0b3ff",
  terminalAnsiBrightRed: "#ffa198",
  terminalAnsiBrightWhite: "#ffffff",
  terminalAnsiBrightYellow: "#f9d57e",
  terminalAnsiCyan: "#56d4dd",
  terminalAnsiGreen: "#7ee787",
  terminalAnsiMagenta: "#d2a8ff",
  terminalAnsiRed: "#ff6b6b",
  terminalAnsiWhite: "#e6e9ef",
  terminalAnsiYellow: "#f0c674",
  terminalBackground: "#151d31",
  terminalCursor: "#e6e9ef",
  terminalForeground: "#e6e9ef",
  terminalSelection: "#264f78aa",
} as const;

const LIGHT_TERMINAL_PALETTE = {
  terminalAnsiBlack: "#1f2328",
  terminalAnsiBlue: "#0969da",
  terminalAnsiBrightBlack: "#6e7781",
  terminalAnsiBrightBlue: "#218bff",
  terminalAnsiBrightCyan: "#3192aa",
  terminalAnsiBrightGreen: "#2da44e",
  terminalAnsiBrightMagenta: "#a475f9",
  terminalAnsiBrightRed: "#a40e26",
  terminalAnsiBrightWhite: "#8c959f",
  terminalAnsiBrightYellow: "#bf8700",
  terminalAnsiCyan: "#1b7c83",
  terminalAnsiGreen: "#1a7f37",
  terminalAnsiMagenta: "#8250df",
  terminalAnsiRed: "#cf222e",
  terminalAnsiWhite: "#57606a",
  terminalAnsiYellow: "#9a6700",
  terminalBackground: "#f3f5fc",
  terminalCursor: "#1f2328",
  terminalForeground: "#1f2328",
  terminalSelection: "#264f78aa",
} as const;

function applyTerminalPalette(settings: LocalAppSettings) {
  const root = document.documentElement.style;
  const mode = settingString(
    settings.terminalColorMode,
    DEFAULT_EFFECT_SETTINGS.terminalColorMode,
  );
  const activeTheme = document.documentElement.dataset.kvTheme === "dark" ? "dark" : "light";
  const nativePreset = activeTheme === "dark" ? DARK_TERMINAL_PALETTE : LIGHT_TERMINAL_PALETTE;
  const preset = mode === "none" ? nativePreset : nativePreset;

  for (const [settingKey, property] of TERMINAL_COLOR_FIELDS) {
    const customValue = settings[settingKey];
    const value =
      mode === "custom" && typeof customValue === "string" && customValue.trim()
        ? customValue.trim()
        : mode === "none" && property.includes("-ansi-")
          ? nativePreset.terminalForeground
        : preset[settingKey];

    root.setProperty(property, value);
  }
}

export function applyLocalAppSettings(input: LocalAppSettings) {
  if (typeof window === "undefined") {
    return;
  }

  const settings: LocalAppSettings = {
    ...DEFAULT_EFFECT_SETTINGS,
    ...currentSettings,
    ...input,
  };
  currentSettings = settings;
  const root = document.documentElement;
  const theme = settingString(settings.theme, DEFAULT_EFFECT_SETTINGS.theme);
  const locale = settingString(settings.locale, DEFAULT_EFFECT_SETTINGS.locale);
  const uiFontScale = settingString(settings.uiFontScale, DEFAULT_EFFECT_SETTINGS.uiFontScale);
  const uiDensity = settingString(settings.uiDensity, DEFAULT_EFFECT_SETTINGS.uiDensity);
  const cursorColor = normalizeHexColor(settings.cursorSpotlightColor);
  const cursorRgb = parseHexColor(cursorColor);
  const backgroundImage =
    typeof settings.backgroundImage === "string" &&
    /^(?:\/|https?:\/\/)/u.test(settings.backgroundImage.trim())
      ? settings.backgroundImage.trim()
      : "/account/auth-watercolor-story.png";
  const backgroundPreset =
    typeof settings.backgroundPreset === "string" &&
    ["mist", "midnight", "custom"].includes(settings.backgroundPreset)
      ? settings.backgroundPreset
      : "mist";
  const writeFontSize = clampNumber(settings.writeFontSizePx, 16, 10, 48);
  const writeLineHeight = clampNumber(settings.writeLineHeight, 1.8, 1, 2.4);

  applyThemePreference(theme);
  root.lang = locale === "en" ? "en" : "zh-CN";
  root.dataset.kvSettingsDensity = uiDensity === "comfortable" ? "comfortable" : "compact";
  root.dataset.kvSettingsFontScale =
    uiFontScale === "large" || uiFontScale === "medium" ? uiFontScale : "small";
  root.dataset.kvMotion = lightweightMotionEnabled(settings) ? "light" : "none";
  root.dataset.cursorSpotlight = settingBoolean(settings.cursorSpotlight, true) ? "on" : "off";
  root.dataset.kvBackdrop = backgroundPreset;
  root.style.setProperty("--ds-ui-scale", fontScaleFactor(uiFontScale));
  root.style.setProperty("--ds-cursor-spotlight-rgb", rgbString(cursorRgb));
  root.style.setProperty(
    "--kv-global-background-image",
    `url(${JSON.stringify(backgroundImage)})`,
  );
  root.style.setProperty("--write-editor-font-family", writeFontStack(settings));
  root.style.setProperty("--write-editor-font-size", `${writeFontSize}px`);
  root.style.setProperty("--write-editor-line-height", String(writeLineHeight));
  persistWorkbenchWidths(settings);
  applyTerminalPalette(settings);
}

export function dispatchLocalAppSettings(settings: LocalAppSettings) {
  window.dispatchEvent(
    new CustomEvent(LOCAL_SETTINGS_CHANGED_EVENT, { detail: settings }),
  );
}

export function AppSettingsEffects() {
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch("/api/settings/local", { cache: "no-store" });
        if (!response.ok) {
          throw new Error("Failed to load local settings.");
        }

        const data = (await response.json()) as { settings?: unknown };
        if (!cancelled) {
          applyLocalAppSettings(isRecord(data.settings) ? data.settings : {});
        }
      } catch {
        if (!cancelled) {
          applyLocalAppSettings({});
        }
      } finally {
        if (!cancelled) {
          document.documentElement.dataset.kvSettingsReady = "1";
          window.dispatchEvent(new Event(APP_SETTINGS_READY_EVENT));
        }
      }
    })();

    const onSettingsChanged = (event: Event) => {
      const settings = (event as CustomEvent<unknown>).detail;

      if (isRecord(settings)) {
        applyLocalAppSettings(settings);
      }
    };

    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);

    const rememberSettingsOrigin = (event: MouseEvent) => {
      const source = event.target;
      if (!(source instanceof Element)) {
        return;
      }

      const link = source.closest<HTMLAnchorElement>('a[href]');
      if (!link) {
        return;
      }

      const target = new URL(link.href, window.location.href);
      if (target.origin !== window.location.origin || target.pathname !== "/settings/ai") {
        return;
      }

      if (window.location.pathname === "/settings/ai") {
        return;
      }

      window.sessionStorage.setItem(
        SETTINGS_RETURN_ORIGIN_STORAGE_KEY,
        `${window.location.pathname}${window.location.search}`,
      );
    };

    document.addEventListener("click", rememberSettingsOrigin, true);

    return () => {
      cancelled = true;
      window.removeEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
      document.removeEventListener("click", rememberSettingsOrigin, true);
    };
  }, []);

  return null;
}
