import type { ReactNode } from "react";

import { WorkbenchShellClient } from "./workbench-shell-client";

export type WorkbenchShellVariant = "control" | "editor" | "detail";
export type WorkbenchSurface = "glass" | "parchment";

export interface WorkbenchShellProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  description?: string;
  eyebrow?: string;
  headerActions?: ReactNode;
  leftRail?: ReactNode;
  rightRailDefaultVisible?: boolean;
  rightRail?: ReactNode;
  rightRailToggleLabel?: string;
  rightRailToggleVariant?: "pill" | "icon";
  rightRailVisibilityEvent?: string;
  tabTitle?: string;
  title: string;
  titleContent?: ReactNode;
  titleActions?: ReactNode;
  variant: WorkbenchShellVariant;
}

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function getWorkbenchShellClassNames(
  variant: WorkbenchShellVariant,
  className?: string,
) {
  return joinClassNames("workbench-shell", `workbench-shell--${variant}`, className);
}

export function getWorkbenchSurfaceClassNames(surface: WorkbenchSurface) {
  return surface === "parchment" ? "kv-parchment-panel" : "kv-glass-panel";
}

export function WorkbenchShell(props: WorkbenchShellProps) {
  const isProjectWorkbench = props.className?.includes("kv-project-workbench") ?? false;

  return (
    <WorkbenchShellClient
      {...props}
      projectTabs={isProjectWorkbench}
    />
  );
}
