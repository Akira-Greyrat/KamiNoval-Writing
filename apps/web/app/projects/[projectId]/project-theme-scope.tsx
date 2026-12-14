"use client";

import type { CSSProperties, ReactNode } from "react";
import { useLayoutEffect } from "react";

import {
  DEFAULT_PROJECT_THEME,
  type ProjectTheme,
  type ProjectThemeFont,
} from "@kaminoval/domain";

const FONT_STACKS: Record<ProjectThemeFont, string> = {
  system: 'var(--font-kv-body), "Microsoft YaHei", sans-serif',
  serif: 'var(--font-kv-display), "Noto Serif SC", Georgia, serif',
  sans: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
  wenkai: '"LXGW WenKai", "KaiTi", "STKaiti", serif',
};

type ProjectThemeStyle = CSSProperties & {
  "--kv-app-accent": string;
  "--kv-app-accent-strong": string;
  "--kv-project-accent": string;
  "--kv-project-background-image": string;
  "--kv-project-canvas-background": string;
  "--kv-project-grain-opacity": number;
  "--kv-project-heading-font": string;
  "--kv-project-primary": string;
};

function normalizeBackgroundUrl(value: string) {
  const candidate = value.trim();

  if (
    candidate.startsWith("/") ||
    candidate.startsWith("https://") ||
    candidate.startsWith("http://")
  ) {
    return candidate;
  }

  return DEFAULT_PROJECT_THEME.backgroundImage;
}

function cssUrl(value: string) {
  return `url(${JSON.stringify(normalizeBackgroundUrl(value))})`;
}

export function ProjectThemeScope({
  children,
  projectId,
  theme,
}: {
  children: ReactNode;
  projectId: string;
  theme: ProjectTheme;
}) {
  useLayoutEffect(() => {
    const root = document.documentElement;

    if (theme.mode === "system") {
      const appMode =
        root.dataset.kvAppTheme === "dark" ||
        root.dataset.kvTheme === "dark" ||
        root.getAttribute("data-theme") === "dark"
          ? "dark"
          : "light";
      root.setAttribute("data-kv-theme", appMode);
      root.setAttribute("data-theme", appMode);
      root.setAttribute("data-mode", appMode);
      root.classList.toggle("dark", appMode === "dark");
      root.classList.toggle("light", appMode === "light");
      return;
    }

    const applyProjectMode = () => {
      if (root.getAttribute("data-kv-theme") !== theme.mode) {
        root.setAttribute("data-kv-theme", theme.mode);
      }
      if (root.getAttribute("data-theme") !== theme.mode) {
        root.setAttribute("data-theme", theme.mode);
      }
      if (root.getAttribute("data-mode") !== theme.mode) {
        root.setAttribute("data-mode", theme.mode);
      }
      root.classList.toggle("dark", theme.mode === "dark");
      root.classList.toggle("light", theme.mode === "light");
    };

    applyProjectMode();
    const observer = new MutationObserver(applyProjectMode);
    observer.observe(root, {
      attributeFilter: ["class", "data-kv-theme", "data-mode", "data-theme"],
      attributes: true,
    });

    return () => {
      observer.disconnect();
      const appMode = root.dataset.kvAppTheme === "dark" ? "dark" : "light";
      root.setAttribute("data-kv-theme", appMode);
      root.setAttribute("data-theme", appMode);
      root.setAttribute("data-mode", appMode);
      root.classList.toggle("dark", appMode === "dark");
      root.classList.toggle("light", appMode === "light");
    };
  }, [theme.mode]);

  const style: ProjectThemeStyle = {
    "--kv-app-accent": theme.primary,
    "--kv-app-accent-strong": theme.accent,
    "--kv-project-accent": theme.accent,
    "--kv-project-background-image":
      theme.backgroundImage === DEFAULT_PROJECT_THEME.backgroundImage
        ? "var(--kv-global-background-image, url(\"/account/auth-watercolor-story.png\"))"
        : cssUrl(theme.backgroundImage),
    "--kv-project-canvas-background": theme.canvasBackground,
    "--kv-project-grain-opacity": theme.grainOpacity,
    "--kv-project-heading-font": FONT_STACKS[theme.headingFont],
    "--kv-project-primary": theme.primary,
    fontFamily: FONT_STACKS[theme.bodyFont],
  };

  return (
    <div
      className="kv-project-theme-scope"
      data-project-id={projectId}
      data-project-theme-mode={theme.mode}
      style={style}
    >
      {children}
    </div>
  );
}
