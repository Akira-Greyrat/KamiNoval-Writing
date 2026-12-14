import type { ReactNode } from "react";

import { GlassPanel } from "@kaminoval/ui";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function WorkbenchToolrail({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={joinClassNames("kv-workbench-toolrail", className)}>{children}</div>;
}

export function WorkbenchToolrailItem({
  children,
  defaultOpen = false,
  icon,
  label,
  panelClassName,
}: {
  children: ReactNode;
  defaultOpen?: boolean;
  icon: ReactNode;
  label: string;
  panelClassName?: string;
}) {
  return (
    <details className="kv-workbench-toolrail__item" open={defaultOpen ? true : undefined}>
      <summary className="kv-workbench-toolrail__icon" aria-label={label} title={label}>
        {icon}
      </summary>
      <GlassPanel className={joinClassNames("kv-workbench-toolrail__panel", panelClassName)}>
        {children}
      </GlassPanel>
    </details>
  );
}
