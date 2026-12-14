export const PROJECT_THEME_MODES = ["system", "light", "dark"] as const;
export type ProjectThemeMode = (typeof PROJECT_THEME_MODES)[number];

export const PROJECT_THEME_FONTS = ["system", "serif", "sans", "wenkai"] as const;
export type ProjectThemeFont = (typeof PROJECT_THEME_FONTS)[number];

export interface ProjectTheme {
  mode: ProjectThemeMode;
  primary: string;
  accent: string;
  canvasBackground: string;
  backgroundImage: string;
  grainOpacity: number;
  headingFont: ProjectThemeFont;
  bodyFont: ProjectThemeFont;
}

/** A named, project-local visual recipe that can be applied without losing its backdrop. */
export interface ProjectThemePreset {
  id: string;
  name: string;
  theme: ProjectTheme;
  createdAt: string;
}

export const DEFAULT_PROJECT_THEME: Readonly<ProjectTheme> = {
  mode: "system",
  primary: "#20262d",
  accent: "#747e89",
  canvasBackground: "#eef2f5",
  backgroundImage: "/account/auth-watercolor-story.png",
  grainOpacity: 0.06,
  headingFont: "serif",
  bodyFont: "system",
};

export function createDefaultProjectTheme(): ProjectTheme {
  return { ...DEFAULT_PROJECT_THEME };
}
