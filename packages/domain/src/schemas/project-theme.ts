import { z } from "zod";

import {
  DEFAULT_PROJECT_THEME,
  PROJECT_THEME_FONTS,
  PROJECT_THEME_MODES,
} from "../models/project-theme";

const themeColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .transform((value) => value.toLowerCase());

export const projectThemeSchema = z.object({
  mode: z.enum(PROJECT_THEME_MODES).default(DEFAULT_PROJECT_THEME.mode),
  primary: themeColorSchema.default(DEFAULT_PROJECT_THEME.primary),
  accent: themeColorSchema.default(DEFAULT_PROJECT_THEME.accent),
  canvasBackground: themeColorSchema.default(DEFAULT_PROJECT_THEME.canvasBackground),
  backgroundImage: z
    .string()
    .trim()
    .max(2_048)
    .default(DEFAULT_PROJECT_THEME.backgroundImage),
  grainOpacity: z
    .number()
    .min(0)
    .max(0.2)
    .default(DEFAULT_PROJECT_THEME.grainOpacity),
  headingFont: z.enum(PROJECT_THEME_FONTS).default(DEFAULT_PROJECT_THEME.headingFont),
  bodyFont: z.enum(PROJECT_THEME_FONTS).default(DEFAULT_PROJECT_THEME.bodyFont),
});

export const projectThemePresetSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(80),
  theme: projectThemeSchema,
  createdAt: z.string().datetime(),
});

export function normalizeProjectTheme(value: unknown) {
  const parsed = projectThemeSchema.safeParse(value);
  return parsed.success ? parsed.data : { ...DEFAULT_PROJECT_THEME };
}
