import type { ReactNode } from "react";

import { GlassPanel, SectionLabel } from "./workbench-panels";

export type WorkbenchSidebarItem = {
  badge?: string;
  href?: string;
  icon?: string;
  label: string;
  meta?: string;
  active?: boolean;
  trailing?: ReactNode;
};

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function SidebarItemButton({
  item,
}: {
  item: WorkbenchSidebarItem;
}) {
  const content = (
    <>
      {item.icon ? (
        <span className="kv-collapsible-sidebar__icon" aria-hidden="true">
          {item.icon}
        </span>
      ) : null}
      <div className="workbench-sidebar__item-copy">
        <span className="workbench-sidebar__item-label">{item.label}</span>
        {item.meta ? <span className="workbench-sidebar__item-meta">{item.meta}</span> : null}
      </div>
      <div className="workbench-sidebar__item-meta-row">
        {item.badge ? <span className="workbench-sidebar__badge">{item.badge}</span> : null}
        {item.trailing}
      </div>
    </>
  );

  if (item.href) {
    return (
      <a
        aria-current={item.active ? "page" : undefined}
        className={joinClassNames(
          "workbench-sidebar__item",
          item.active && "workbench-sidebar__item--active",
        )}
        href={item.href}
      >
        {content}
      </a>
    );
  }

  return (
    <div
      className={joinClassNames(
        "workbench-sidebar__item",
        item.active && "workbench-sidebar__item--active",
      )}
    >
      {content}
    </div>
  );
}

export function WorkbenchSidebar({
  children,
  className,
  description,
  items,
  title,
}: {
  children?: ReactNode;
  className?: string;
  description?: string;
  items?: WorkbenchSidebarItem[];
  title: string;
}) {
  return (
    <GlassPanel className={joinClassNames("workbench-sidebar", className)}>
      <div className="workbench-sidebar__header">
        <SectionLabel>{"\u5bfc\u822a"}</SectionLabel>
        <h2 className="workbench-sidebar__title">{title}</h2>
        {description ? <p className="workbench-sidebar__description">{description}</p> : null}
      </div>
      {items?.length ? (
        <nav aria-label={title} className="workbench-sidebar__nav">
          {items.map((item) => (
            <SidebarItemButton
              item={item}
              key={`${item.href ?? item.label}-${item.badge ?? ""}`}
            />
          ))}
        </nav>
      ) : null}
      {children ? <div className="workbench-sidebar__footer">{children}</div> : null}
    </GlassPanel>
  );
}
