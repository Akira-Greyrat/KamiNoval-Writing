import type { ReactNode } from "react";

import {
  getWorkbenchSurfaceClassNames,
  type WorkbenchShellVariant,
  type WorkbenchSurface,
} from "./workbench-shell";
import { getWorkbenchEnterClassNames, getWorkbenchHoverClassNames } from "./workbench-motion";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function PanelFrame({
  children,
  className,
  surface,
}: {
  children: ReactNode;
  className?: string;
  surface: WorkbenchSurface;
}) {
  return (
    <div
      className={joinClassNames(
        "kv-panel",
        getWorkbenchSurfaceClassNames(surface),
        getWorkbenchEnterClassNames(surface === "parchment" ? "card" : "panel"),
        getWorkbenchHoverClassNames(surface === "parchment" ? "card" : "panel"),
        className,
      )}
    >
      {children}
    </div>
  );
}

export function GlassPanel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <PanelFrame surface="glass" className={joinClassNames("kv-panel--glass", className)}>
      {children}
    </PanelFrame>
  );
}

export function ParchmentCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <PanelFrame
      surface="parchment"
      className={joinClassNames("kv-panel--parchment", className)}
    >
      {children}
    </PanelFrame>
  );
}

export function StoryPanel({
  children,
  className,
  description,
  title,
  variant = "control",
}: {
  children: ReactNode;
  className?: string;
  description?: string;
  title: string;
  variant?: WorkbenchShellVariant;
}) {
  return (
    <GlassPanel
      className={joinClassNames(
        "kv-story-panel",
        `kv-story-panel--${variant}`,
        className,
      )}
    >
      <div className="kv-story-panel__header">
        <SectionLabel>{variant}</SectionLabel>
        <h2 className="kv-story-panel__title">{title}</h2>
        {description ? <p className="kv-story-panel__description">{description}</p> : null}
      </div>
      <div className="kv-story-panel__content">{children}</div>
    </GlassPanel>
  );
}

export function SectionLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={joinClassNames("kv-section-label", className)}>{children}</p>;
}

export function ProgressRail({
  className,
  current,
  label,
  max,
}: {
  className?: string;
  current: number;
  label?: string;
  max: number;
}) {
  const safeMax = max > 0 ? max : 1;
  const safeCurrent = Math.min(Math.max(current, 0), safeMax);
  const percent = Math.round((safeCurrent / safeMax) * 100);

  return (
    <div className={joinClassNames("kv-progress-rail", className)}>
      <div className="kv-progress-rail__copy">
        <SectionLabel className="kv-section-label--compact">
          {label ?? "Progress"}
        </SectionLabel>
        <span className="kv-progress-rail__value">{percent}%</span>
      </div>
      <div
        className="kv-progress-rail__track"
        aria-label={label ?? "Progress"}
        aria-valuemax={safeMax}
        aria-valuemin={0}
        aria-valuenow={safeCurrent}
        role="progressbar"
      >
        <div className="kv-progress-rail__fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
