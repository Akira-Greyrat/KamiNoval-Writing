import { describe, expect, it } from "vitest";

import {
  DEFAULT_PROJECT_THEME,
  createEmptyProject,
  normalizeProjectTheme,
  projectDataSchema,
  projectThemeSchema,
} from "../src";

describe("project themes", () => {
  it("migrates legacy projects to the default project theme", () => {
    const { theme: _theme, themePresets: _themePresets, ...legacyProject } = createEmptyProject({
      name: "Legacy theme project",
    });

    const parsed = projectDataSchema.parse(legacyProject);

    expect(parsed.theme).toEqual(DEFAULT_PROJECT_THEME);
    expect(parsed.themePresets).toEqual([]);
  });

  it("persists named presets with their full visual recipe", () => {
    const project = createEmptyProject({ name: "Preset project" });
    const parsed = projectDataSchema.parse({
      ...project,
      themePresets: [
        {
          id: "theme-mist",
          name: "雾港",
          createdAt: "2026-07-29T00:00:00.000Z",
          theme: { ...DEFAULT_PROJECT_THEME, backgroundImage: "/project-assets/backgrounds/mist.webp" },
        },
      ],
    });

    expect(parsed.themePresets[0]?.theme.backgroundImage).toBe(
      "/project-assets/backgrounds/mist.webp",
    );
  });

  it("normalizes valid colors and preserves project-scoped choices", () => {
    const parsed = projectThemeSchema.parse({
      ...DEFAULT_PROJECT_THEME,
      mode: "dark",
      primary: "#AABBCC",
      grainOpacity: 0.12,
      headingFont: "wenkai",
    });

    expect(parsed).toMatchObject({
      mode: "dark",
      primary: "#aabbcc",
      grainOpacity: 0.12,
      headingFont: "wenkai",
    });
  });

  it("falls back atomically when persisted theme data is invalid", () => {
    expect(
      normalizeProjectTheme({
        ...DEFAULT_PROJECT_THEME,
        primary: "corrupt-value",
      }),
    ).toEqual(DEFAULT_PROJECT_THEME);
  });
});
