export const APP_THEME_OPTIONS = [
  {
    description: "透亮毛玻璃 · 深色文字与图标",
    label: "浅色毛玻璃",
    value: "light",
  },
  {
    description: "深邃毛玻璃 · 浅色文字与图标",
    label: "深色毛玻璃",
    value: "dark",
  },
] as const;

export type AppTheme = (typeof APP_THEME_OPTIONS)[number]["value"];

export function normalizeAppTheme(value: unknown): AppTheme {
  return value === "dark" ? "dark" : "light";
}
