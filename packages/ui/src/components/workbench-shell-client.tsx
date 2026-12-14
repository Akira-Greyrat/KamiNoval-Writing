"use client";

import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import {
  Children,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { ReactNode } from "react";
import { Cross1Icon } from "@radix-ui/react-icons";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type {
  WorkbenchShellProps,
  WorkbenchShellVariant,
} from "./workbench-shell";
import { getWorkbenchEnterClassNames } from "./workbench-motion";

const LEFT_PANEL_WIDTH_KEY = "kun.layout.leftSidebarWidth";
const LEFT_PANEL_COLLAPSED_KEY = "kun.layout.leftSidebarCollapsed";
const RIGHT_PANEL_WIDTH_KEY = "kun.layout.rightInspectorWidth";
const RIGHT_PANEL_COLLAPSED_KEY = "kun.layout.rightInspectorCollapsed";
const LEGACY_LEFT_WIDTH_KEY = "kaminoval.kunWorkbench.leftWidth";
const LEGACY_LEFT_COLLAPSED_KEY = "kaminoval.kunWorkbench.leftCollapsed";
const LEGACY_RIGHT_WIDTH_KEY = "kaminoval.kunWorkbench.rightWidth";
const LEGACY_RIGHT_COLLAPSED_KEY = "kaminoval.kunWorkbench.rightCollapsed";
const LEFT_DEFAULT = 304;
const RIGHT_DEFAULT = 420;
const LEFT_MIN = 180;
const LEFT_MAX = 480;
const RIGHT_MIN = 240;
const RIGHT_MAX = 760;
const MAIN_MIN = 560;
const SIDEBAR_HARD_MIN = 180;
const PANEL_RESIZE_HANDLE_WIDTH = 5;
const LOCAL_SETTINGS_CHANGED_EVENT = "kaminoval:settings-changed";
const LEFT_SIDEBAR_EVENT = "kv:left-sidebar";
const LEFT_SIDEBAR_STATE_EVENT = "kv:left-sidebar:state";

interface WorkbenchTab {
  href: string;
  label: string;
}

const PROJECT_SECTION_TAB_LABELS: Record<string, string> = {
  "": "项目总览",
  canvas: "项目画布",
  characters: "角色档案",
  continuity: "连续性工作台",
  edit: "项目资料",
  locations: "地点档案",
  market: "市场",
  notes: "灵感笔记",
  "plot-tree": "剧情树",
  relations: "角色关系图谱",
  research: "研究资料",
  scenes: "写作空间",
  settings: "项目设置",
  snowflake: "雪花步骤",
  strategies: "写作策略",
  styles: "文风档案",
  trash: "废纸篓",
  world: "The World",
};

type WorkbenchShellClientProps = WorkbenchShellProps & {
  /** Internal render branch: project routes use the persistent tab strip. */
  projectTabs: boolean;
};

function projectTabContext(href: string) {
  const url = new URL(href, window.location.origin);
  const match = url.pathname.match(/^\/projects\/([^/]+)(?:\/(.*))?$/);

  if (!match) return null;

  const [, projectId, nestedPath = ""] = match;
  const section = nestedPath.split("/")[0] ?? "";

  if (section === "family-tree" || section === "timeline") return null;

  return {
    href: `${url.pathname}${url.search}`,
    key: `kaminoval:workbench-tabs:${projectId}`,
    label: PROJECT_SECTION_TAB_LABELS[section] ?? "项目功能",
  };
}

function readWorkbenchTabs(storageKey: string) {
  try {
    const stored = window.sessionStorage.getItem(storageKey);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is WorkbenchTab =>
          Boolean(
            item &&
            typeof item.href === "string" &&
            typeof item.label === "string" &&
            projectTabContext(item.href),
          ),
        )
      : [];
  } catch {
    return [];
  }
}

function writeWorkbenchTabs(storageKey: string, tabs: WorkbenchTab[]) {
  window.sessionStorage.setItem(storageKey, JSON.stringify(tabs.slice(-10)));
}

function WorkbenchTabs({
  tabTitle,
  title,
}: {
  tabTitle?: string;
  title: string;
}) {
  const [currentHref, setCurrentHref] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [tabs, setTabs] = useState<WorkbenchTab[]>([]);
  const tabListRef = useRef<HTMLDivElement>(null);
  const dismissedTabsRef = useRef<Set<string>>(new Set());
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const context = useMemo(() => {
    if (typeof window === "undefined" || !pathname) return null;

    const href = `${window.location.origin}${pathname}${search ? `?${search}` : ""}`;
    return projectTabContext(href);
  }, [pathname, search]);

  useLayoutEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    const list = tabListRef.current;
    const activeTab = list?.querySelector<HTMLElement>(
      ".workbench-tabs__tab.is-active",
    );
    activeTab?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [currentHref, tabs]);

  useLayoutEffect(() => {
    if (!context) return;

    const sync = () => {
      const active = projectTabContext(window.location.href);
      if (!active || active.key !== context.key) return;
      const nextCurrentHref = active.href;
      setCurrentHref(nextCurrentHref);
      setTabs((current) => {
        const stored = (
          current.length ? current : readWorkbenchTabs(context.key)
        ).map((tab) => {
          if (tab.label !== "项目页面" && tab.label !== "项目功能") {
            return tab;
          }

          const tabContext = projectTabContext(tab.href);
          return tabContext ? { ...tab, label: tabContext.label } : tab;
        });
        const activeTab: WorkbenchTab = {
          href: nextCurrentHref,
          label:
            tabTitle?.trim() ||
            (active.label === "项目功能" ? title : active.label),
        };
        if (dismissedTabsRef.current.has(nextCurrentHref)) {
          // A close action can render before its fallback navigation commits.
          // Do not recreate the just-dismissed current route during that gap.
          return stored.filter((tab) => tab.href !== nextCurrentHref);
        }
        const next = stored.some((tab) => tab.href === nextCurrentHref)
          ? stored.map((tab) =>
              tab.href === nextCurrentHref ? activeTab : tab,
            )
          : [...stored, activeTab];
        writeWorkbenchTabs(context.key, next);
        return next;
      });
    };

    sync();
    window.addEventListener("popstate", sync);
    const rememberLink = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const link = target?.closest<HTMLAnchorElement>("a[href]");
      if (
        !link ||
        event.defaultPrevented ||
        link.target ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const next = projectTabContext(link.href);
      if (!next || next.key !== context.key) return;
      dismissedTabsRef.current.delete(next.href);
      const nextTabs = readWorkbenchTabs(context.key);
      if (!nextTabs.some((tab) => tab.href === next.href)) {
        writeWorkbenchTabs(context.key, [
          ...nextTabs,
          { href: next.href, label: next.label },
        ]);
      }
    };
    document.addEventListener("click", rememberLink, true);
    return () => {
      window.removeEventListener("popstate", sync);
      document.removeEventListener("click", rememberLink, true);
    };
  }, [context, tabTitle, title]);

  if (!hydrated || !context || tabs.length === 0) {
    return (
      <nav
        className="workbench-tabs workbench-tabs--loading"
        aria-hidden="true"
      />
    );
  }
  const storageKey = context.key;

  function navigateToTab(href: string) {
    const target = new URL(href, window.location.origin);
    const current = `${window.location.pathname}${window.location.search}`;

    if (`${target.pathname}${target.search}` === current) return;

    dismissedTabsRef.current.delete(`${target.pathname}${target.search}`);

    // `currentHref` exists to paint the active tab, but it can trail the
    // address during back-to-back route transitions. Never use that render
    // state to decide whether a click should navigate.
    router.push(href, { scroll: false });
  }

  function closeTab(event: ReactMouseEvent<HTMLButtonElement>, href: string) {
    event.preventDefault();
    event.stopPropagation();
    const index = tabs.findIndex((tab) => tab.href === href);
    if (index < 0) return;
    const current = `${window.location.pathname}${window.location.search}`;
    const isCurrentTab = href === current;
    dismissedTabsRef.current.add(href);
    const nextTabs = tabs.filter((tab) => tab.href !== href);
    if (nextTabs.length === 0) {
      window.sessionStorage.removeItem(storageKey);
    } else {
      writeWorkbenchTabs(storageKey, nextTabs);
    }
    setTabs(nextTabs);
    if (isCurrentTab) {
      if (nextTabs.length === 0) {
        router.push("/projects", { scroll: false });
        return;
      }
      const next = nextTabs[index] ?? nextTabs[index - 1] ?? nextTabs[0];
      if (next) navigateToTab(next.href);
    }
  }

  function scrollTabs(event: ReactWheelEvent<HTMLDivElement>) {
    const list = tabListRef.current;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    const delta =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    list.scrollLeft += delta;
  }

  return (
    <nav
      className="workbench-tabs"
      aria-label="已打开的工作标签"
      data-tauri-drag-region="false"
    >
      <div
        className="workbench-tabs__list"
        data-tauri-drag-region="false"
        ref={tabListRef}
        role="tablist"
        onWheel={scrollTabs}
      >
        {tabs.map((tab) => {
          const active = tab.href === currentHref;
          return (
            <div
              className={`workbench-tabs__tab${active ? " is-active" : ""}`}
              data-tauri-drag-region="false"
              key={tab.href}
              role="presentation"
            >
              <button
                type="button"
                className="workbench-tabs__close ds-no-drag"
                aria-label={`关闭${tab.label}`}
                data-tauri-drag-region="false"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => closeTab(event, tab.href)}
              >
                <Cross1Icon aria-hidden="true" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className="workbench-tabs__open ds-no-drag"
                data-tauri-drag-region="false"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => navigateToTab(tab.href)}
                title={tab.label}
              >
                <span>{tab.label}</span>
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function getShellClassNames(
  variant: WorkbenchShellVariant,
  className?: string,
) {
  return joinClassNames(
    "workbench-shell",
    `workbench-shell--${variant}`,
    className,
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function readStoredWidth(keys: string | string[], fallback: number) {
  if (typeof window === "undefined") {
    return fallback;
  }

  const storageKeys = Array.isArray(keys) ? keys : [keys];

  for (const key of storageKeys) {
    const raw = window.localStorage.getItem(key);
    const parsed = Number(raw);

    if (Number.isFinite(parsed)) {
      return Math.round(parsed);
    }
  }

  return fallback;
}

function readStoredBoolean(keys: string | string[], fallback: boolean) {
  if (typeof window === "undefined") {
    return fallback;
  }

  const storageKeys = Array.isArray(keys) ? keys : [keys];

  for (const key of storageKeys) {
    const raw = window.localStorage.getItem(key);

    if (raw === "1") {
      return true;
    }

    if (raw === "0") {
      return false;
    }
  }

  return fallback;
}

function persistWidth(key: string, width: number) {
  window.localStorage.setItem(key, String(Math.round(width)));
}

function persistBoolean(key: string, value: boolean) {
  window.localStorage.setItem(key, value ? "1" : "0");
}

function readSettingsWidth(value: unknown, min: number, max: number) {
  const parsed = typeof value === "number" ? value : Number(value);

  return Number.isFinite(parsed) ? clamp(parsed, min, max) : null;
}

function fitWorkbenchWidths({
  containerWidth,
  leftVisible,
  leftWidth,
  rightVisible,
  rightWidth,
}: {
  containerWidth: number;
  leftVisible: boolean;
  leftWidth: number;
  rightVisible: boolean;
  rightWidth: number;
}) {
  const handleWidth =
    (leftVisible ? PANEL_RESIZE_HANDLE_WIDTH : 0) +
    (rightVisible ? PANEL_RESIZE_HANDLE_WIDTH : 0);
  const usableWidth = Math.max(0, containerWidth - handleWidth);

  if (!leftVisible && !rightVisible) {
    return {
      left: clamp(leftWidth, LEFT_MIN, LEFT_MAX),
      right: clamp(rightWidth, RIGHT_MIN, RIGHT_MAX),
    };
  }

  if (!leftVisible) {
    const safeContainer = Math.max(usableWidth, MAIN_MIN + SIDEBAR_HARD_MIN);
    const rightFloor =
      safeContainer - MAIN_MIN >= RIGHT_MIN ? RIGHT_MIN : SIDEBAR_HARD_MIN;
    const rightCeil = Math.min(
      RIGHT_MAX,
      Math.max(rightFloor, safeContainer - MAIN_MIN),
    );

    return {
      left: clamp(leftWidth, LEFT_MIN, LEFT_MAX),
      right: clamp(rightWidth, rightFloor, rightCeil),
    };
  }

  if (!rightVisible) {
    const safeContainer = Math.max(usableWidth, MAIN_MIN + SIDEBAR_HARD_MIN);
    const leftFloor =
      safeContainer - MAIN_MIN >= LEFT_MIN ? LEFT_MIN : SIDEBAR_HARD_MIN;
    const leftCeil = Math.min(
      LEFT_MAX,
      Math.max(leftFloor, safeContainer - MAIN_MIN),
    );

    return {
      left: clamp(leftWidth, leftFloor, leftCeil),
      right: clamp(rightWidth, RIGHT_MIN, RIGHT_MAX),
    };
  }

  const safeContainer = Math.max(usableWidth, MAIN_MIN + SIDEBAR_HARD_MIN * 2);
  const availableSides = Math.max(
    SIDEBAR_HARD_MIN * 2,
    safeContainer - MAIN_MIN,
  );
  const leftFloor =
    availableSides - SIDEBAR_HARD_MIN >= LEFT_MIN ? LEFT_MIN : SIDEBAR_HARD_MIN;
  const rightFloor =
    availableSides - SIDEBAR_HARD_MIN >= RIGHT_MIN
      ? RIGHT_MIN
      : SIDEBAR_HARD_MIN;
  let nextLeft = clamp(leftWidth, leftFloor, LEFT_MAX);
  let nextRight = clamp(rightWidth, rightFloor, RIGHT_MAX);

  if (nextLeft + nextRight > availableSides) {
    const overflow = nextLeft + nextRight - availableSides;
    const rightShrink = Math.min(overflow, nextRight - rightFloor);
    nextRight -= rightShrink;
    const remaining = overflow - rightShrink;

    if (remaining > 0) {
      nextLeft = Math.max(leftFloor, nextLeft - remaining);
    }
  }

  const maxLeft = Math.min(LEFT_MAX, availableSides - rightFloor);
  nextLeft = clamp(nextLeft, leftFloor, Math.max(leftFloor, maxLeft));
  const maxRight = Math.min(RIGHT_MAX, availableSides - nextLeft);
  nextRight = clamp(nextRight, rightFloor, Math.max(rightFloor, maxRight));

  return { left: nextLeft, right: nextRight };
}

function PanelLeftIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="workbench-shell__sidebar-toggle-icon"
      viewBox="0 0 24 24"
      fill="none"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.25" />
      <path d="M9 5v14" />
      <path d={collapsed ? "m14 9 3 3-3 3" : "m17 9-3 3 3 3"} />
    </svg>
  );
}

function SidebarToggleButton({
  collapsed,
  hasLeftRail,
  onToggle,
}: {
  collapsed: boolean;
  hasLeftRail: boolean;
  onToggle: () => void;
}) {
  if (!hasLeftRail) {
    return null;
  }

  const label = collapsed ? "展开侧边栏" : "收起侧边栏";

  return (
    <button
      type="button"
      className="workbench-shell__sidebar-toggle ds-titlebar-sidebar-toggle ds-no-drag"
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-pressed={!collapsed}
    >
      <PanelLeftIcon collapsed={collapsed} />
    </button>
  );
}

function SparkleIcon() {
  return (
    <svg
      aria-hidden="true"
      className="workbench-shell__right-toggle-icon"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path d="M12 3.5 13.5 9l5 1.5-5 1.5L12 17.5 10.5 12l-5-1.5 5-1.5L12 3.5Z" />
      <path d="M18 15.5 18.7 18l2.3.7-2.3.7L18 22l-.7-2.6-2.3-.7 2.3-.7.7-2.5Z" />
      <path d="M5.5 2 6 4l2 .5-2 .5-.5 2L5 5l-2-.5L5 4l.5-2Z" />
    </svg>
  );
}

function PanelRightIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="workbench-shell__right-toggle-icon"
      viewBox="0 0 24 24"
      fill="none"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.25" />
      <path d="M15 5v14" />
      <path d={collapsed ? "m10 9-3 3 3 3" : "m7 9 3 3-3 3"} />
    </svg>
  );
}

function WorkbenchControlMenu({
  description,
  eyebrow,
  headerActions,
  hasLeftRail,
  leftCollapsed,
  onToggleLeftSidebar,
  onToggleRightRail,
  rightRailOpen,
  rightRailToggleLabel,
  rightRailToggleVariant = "pill",
  showInlineLeftToggle = true,
  title,
  titleContent,
  titleActions,
}: {
  description?: string;
  eyebrow?: string;
  headerActions?: ReactNode;
  hasLeftRail: boolean;
  leftCollapsed: boolean;
  onToggleLeftSidebar: () => void;
  onToggleRightRail?: () => void;
  rightRailOpen?: boolean;
  rightRailToggleLabel?: string;
  rightRailToggleVariant?: "pill" | "icon";
  showInlineLeftToggle?: boolean;
  title: string;
  titleContent?: ReactNode;
  titleActions?: ReactNode;
}) {
  const shouldRenderRightToggle =
    Boolean(rightRailToggleLabel) && rightRailToggleVariant !== "icon";
  const hasControlActions = Boolean(headerActions || shouldRenderRightToggle);
  const normalizedHeaderActions = headerActions
    ? Children.toArray(headerActions)
    : [];

  return (
    <div className="workbench-shell__control-menu">
      <div className="workbench-shell__control-primary">
        {showInlineLeftToggle ? (
          <SidebarToggleButton
            collapsed={leftCollapsed}
            hasLeftRail={hasLeftRail}
            onToggle={onToggleLeftSidebar}
          />
        ) : null}
        <div className="workbench-shell__heading-copy">
          {eyebrow ? (
            <p className="workbench-shell__eyebrow">{eyebrow}</p>
          ) : null}
          <div className="workbench-shell__title-row">
            {titleContent ? (
              <div className="workbench-shell__title-content">
                {titleContent}
              </div>
            ) : (
              <h1 className="workbench-shell__title">{title}</h1>
            )}
            {!titleContent && titleActions ? (
              <div className="workbench-shell__title-actions">
                {titleActions}
              </div>
            ) : null}
          </div>
          {description ? (
            <p className="workbench-shell__description">{description}</p>
          ) : null}
        </div>
      </div>
      {hasControlActions ? (
        <div className="workbench-shell__control-actions workbench-shell__actions">
          {normalizedHeaderActions.length > 0 ? (
            <div className="workbench-shell__header-actions-group">
              {normalizedHeaderActions.map((action, index) => (
                <span
                  key={`header-action-${index}`}
                  className="workbench-shell__header-action-slot"
                >
                  {action}
                </span>
              ))}
            </div>
          ) : null}
          {shouldRenderRightToggle ? (
            <button
              type="button"
              className={joinClassNames(
                "workbench-shell__right-toggle",
                "kv-kun-topbar-pill",
                rightRailOpen && "kv-kun-topbar-pill--assistant",
              )}
              onClick={onToggleRightRail}
              aria-pressed={rightRailOpen}
              aria-label={
                rightRailOpen
                  ? `收起${rightRailToggleLabel}`
                  : `展开${rightRailToggleLabel}`
              }
              title={
                rightRailOpen
                  ? `收起${rightRailToggleLabel}`
                  : `展开${rightRailToggleLabel}`
              }
            >
              <SparkleIcon />
              <span>{rightRailToggleLabel}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function useKunWorkbenchLayout({
  hasLeftRail,
  hasRightRail,
  rightPanelDefaultVisible,
}: {
  hasLeftRail: boolean;
  hasRightRail: boolean;
  rightPanelDefaultVisible: boolean;
}) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [layoutHydrated, setLayoutHydrated] = useState(false);
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(LEFT_DEFAULT);
  const [rightSidebarWidth, setRightSidebarWidth] = useState(RIGHT_DEFAULT);
  const [leftSidebarCollapsed, setLeftSidebarCollapsed] = useState(false);
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(
    !rightPanelDefaultVisible,
  );
  const leftPanelVisible = hasLeftRail && !leftSidebarCollapsed;
  const rightPanelVisible = hasRightRail && !rightSidebarCollapsed;

  useEffect(() => {
    setLeftSidebarWidth(
      readStoredWidth(
        [LEFT_PANEL_WIDTH_KEY, LEGACY_LEFT_WIDTH_KEY],
        LEFT_DEFAULT,
      ),
    );
    setRightSidebarWidth(
      readStoredWidth(
        [RIGHT_PANEL_WIDTH_KEY, LEGACY_RIGHT_WIDTH_KEY],
        RIGHT_DEFAULT,
      ),
    );
    setLeftSidebarCollapsed(
      readStoredBoolean(
        [LEFT_PANEL_COLLAPSED_KEY, LEGACY_LEFT_COLLAPSED_KEY],
        false,
      ),
    );
    setRightSidebarCollapsed(
      readStoredBoolean(
        [RIGHT_PANEL_COLLAPSED_KEY, LEGACY_RIGHT_COLLAPSED_KEY],
        !rightPanelDefaultVisible,
      ),
    );
    setLayoutHydrated(true);
  }, [rightPanelDefaultVisible]);

  useEffect(() => {
    if (!layoutHydrated) {
      return;
    }

    persistWidth(LEFT_PANEL_WIDTH_KEY, leftSidebarWidth);
  }, [layoutHydrated, leftSidebarWidth]);

  useEffect(() => {
    if (!layoutHydrated) {
      return;
    }

    persistWidth(RIGHT_PANEL_WIDTH_KEY, rightSidebarWidth);
  }, [layoutHydrated, rightSidebarWidth]);

  useEffect(() => {
    if (!layoutHydrated) {
      return;
    }

    persistBoolean(LEFT_PANEL_COLLAPSED_KEY, leftSidebarCollapsed);
  }, [layoutHydrated, leftSidebarCollapsed]);

  useEffect(() => {
    if (!layoutHydrated) {
      return;
    }

    persistBoolean(RIGHT_PANEL_COLLAPSED_KEY, rightSidebarCollapsed);
  }, [layoutHydrated, rightSidebarCollapsed]);

  useEffect(() => {
    const onSettingsChanged = (event: Event) => {
      const settings = (event as CustomEvent<Record<string, unknown>>).detail;

      if (!settings || typeof settings !== "object") {
        return;
      }

      const nextLeft = readSettingsWidth(
        settings.leftRailWidth,
        SIDEBAR_HARD_MIN,
        LEFT_MAX,
      );
      const nextRight = readSettingsWidth(
        settings.rightRailWidth,
        SIDEBAR_HARD_MIN,
        RIGHT_MAX,
      );

      if (nextLeft !== null) {
        setLeftSidebarWidth(nextLeft);
      }

      if (nextRight !== null) {
        setRightSidebarWidth(nextRight);
      }
    };

    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () =>
      window.removeEventListener(
        LOCAL_SETTINGS_CHANGED_EVENT,
        onSettingsChanged,
      );
  }, []);

  useLayoutEffect(() => {
    const sync = () => {
      const containerWidth = shellRef.current?.clientWidth ?? window.innerWidth;
      const next = fitWorkbenchWidths({
        containerWidth,
        leftVisible: leftPanelVisible,
        leftWidth: leftSidebarWidth,
        rightVisible: rightPanelVisible,
        rightWidth: rightSidebarWidth,
      });

      if (next.left !== leftSidebarWidth) {
        setLeftSidebarWidth(next.left);
      }

      if (next.right !== rightSidebarWidth) {
        setRightSidebarWidth(next.right);
      }
    };

    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [
    leftPanelVisible,
    leftSidebarWidth,
    rightPanelVisible,
    rightSidebarWidth,
  ]);

  function toggleLeftSidebar() {
    setLeftSidebarCollapsed((current) => !current);
  }

  function toggleRightSidebar() {
    setRightSidebarCollapsed((current) => !current);
  }

  function beginLeftResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (!leftPanelVisible || event.button !== 0) {
      return;
    }

    event.preventDefault();
    const startX = event.clientX;
    const startLeft = leftSidebarWidth;
    const startRight = rightSidebarWidth;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (moveEvent: PointerEvent) => {
      const containerWidth = shellRef.current?.clientWidth ?? window.innerWidth;
      const next = fitWorkbenchWidths({
        containerWidth,
        leftVisible: true,
        leftWidth: startLeft + moveEvent.clientX - startX,
        rightVisible: rightPanelVisible,
        rightWidth: startRight,
      });
      setLeftSidebarWidth(next.left);
      if (next.right !== rightSidebarWidth) {
        setRightSidebarWidth(next.right);
      }
    };

    const onUp = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function beginRightResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (!rightPanelVisible || event.button !== 0) {
      return;
    }

    event.preventDefault();
    const startX = event.clientX;
    const startLeft = leftSidebarWidth;
    const startRight = rightSidebarWidth;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (moveEvent: PointerEvent) => {
      const containerWidth = shellRef.current?.clientWidth ?? window.innerWidth;
      const next = fitWorkbenchWidths({
        containerWidth,
        leftVisible: leftPanelVisible,
        leftWidth: startLeft,
        rightVisible: true,
        rightWidth: startRight - (moveEvent.clientX - startX),
      });
      if (next.left !== leftSidebarWidth) {
        setLeftSidebarWidth(next.left);
      }
      setRightSidebarWidth(next.right);
    };

    const onUp = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return {
    beginLeftResize,
    beginRightResize,
    leftPanelVisible,
    leftSidebarCollapsed,
    leftSidebarWidth,
    rightPanelVisible,
    rightSidebarCollapsed,
    rightSidebarWidth,
    setLeftSidebarCollapsed,
    setRightSidebarCollapsed,
    shellRef,
    toggleLeftSidebar,
    toggleRightSidebar,
  };
}

export function WorkbenchShellClient({
  children,
  className,
  contentClassName,
  description,
  eyebrow,
  headerActions,
  leftRail,
  rightRailDefaultVisible = true,
  rightRail,
  rightRailToggleLabel,
  rightRailToggleVariant,
  rightRailVisibilityEvent,
  projectTabs,
  tabTitle,
  title,
  titleContent,
  titleActions,
  variant,
}: WorkbenchShellClientProps) {
  const hasLeftRail = Boolean(leftRail);
  const hasRightRail = Boolean(rightRail);
  const layout = useKunWorkbenchLayout({
    hasLeftRail,
    hasRightRail,
    rightPanelDefaultVisible: rightRailDefaultVisible,
  });
  const [showInlineLeftToggle, setShowInlineLeftToggle] = useState(true);
  const { setLeftSidebarCollapsed, setRightSidebarCollapsed } = layout;

  useEffect(() => {
    const syncRuntimeMode = () => {
      setShowInlineLeftToggle(
        document.documentElement.dataset.runtime !== "tauri",
      );
    };

    syncRuntimeMode();
    window.addEventListener("kami:runtime-ready", syncRuntimeMode);
    return () =>
      window.removeEventListener("kami:runtime-ready", syncRuntimeMode);
  }, []);

  useEffect(() => {
    if (!rightRailVisibilityEvent) {
      return;
    }

    const onVisibilityChange = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;

      if (typeof detail?.open === "boolean") {
        setRightSidebarCollapsed(!detail.open);
      }
    };

    window.addEventListener(rightRailVisibilityEvent, onVisibilityChange);
    return () =>
      window.removeEventListener(rightRailVisibilityEvent, onVisibilityChange);
  }, [rightRailVisibilityEvent, setRightSidebarCollapsed]);

  useEffect(() => {
    const onVisibilityChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{ open?: boolean; toggle?: boolean }>
      ).detail;

      if (typeof detail?.open === "boolean") {
        setLeftSidebarCollapsed(!detail.open);
        return;
      }

      if (detail?.toggle) {
        layout.toggleLeftSidebar();
      }
    };

    window.addEventListener(LEFT_SIDEBAR_EVENT, onVisibilityChange);
    return () =>
      window.removeEventListener(LEFT_SIDEBAR_EVENT, onVisibilityChange);
  }, [layout, setLeftSidebarCollapsed]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(LEFT_SIDEBAR_STATE_EVENT, {
        detail: { open: layout.leftPanelVisible },
      }),
    );
  }, [layout.leftPanelVisible]);

  function toggleRightRail() {
    const next = !layout.rightPanelVisible;
    layout.setRightSidebarCollapsed(!next);

    if (rightRailVisibilityEvent) {
      window.dispatchEvent(
        new CustomEvent(rightRailVisibilityEvent, { detail: { open: next } }),
      );
    }
  }

  return (
    <main
      className={joinClassNames(
        getShellClassNames(variant, className),
        layout.leftSidebarCollapsed && "workbench-shell--left-collapsed",
        layout.rightSidebarCollapsed && "workbench-shell--right-collapsed",
      )}
    >
      <div className="workbench-shell__backdrop" aria-hidden="true" />
      <div
        ref={layout.shellRef}
        className={joinClassNames(
          "workbench-shell__frame",
          "workbench-shell__frame--kun",
        )}
      >
        {layout.leftPanelVisible ? (
          <>
            <aside
              className="workbench-shell__rail workbench-shell__rail--left"
              style={{ width: layout.leftSidebarWidth }}
            >
              {leftRail}
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-valuenow={layout.leftSidebarWidth}
              className="workbench-shell__divider workbench-shell__divider--left ds-workbench-divider"
              onPointerDown={layout.beginLeftResize}
            />
          </>
        ) : null}

        {hasRightRail &&
        rightRailToggleLabel &&
        rightRailToggleVariant === "icon" &&
        !layout.rightPanelVisible ? (
          <button
            type="button"
            className={joinClassNames(
              "workbench-shell__right-toggle",
              "workbench-shell__right-toggle--icon",
              "workbench-shell__right-toggle--floating",
              "kv-kun-topbar-pill",
              layout.rightPanelVisible && "kv-kun-topbar-pill--assistant",
            )}
            onClick={toggleRightRail}
            aria-pressed={layout.rightPanelVisible}
            aria-label={
              layout.rightPanelVisible
                ? `收起${rightRailToggleLabel}`
                : `展开${rightRailToggleLabel}`
            }
            title={
              layout.rightPanelVisible
                ? `收起${rightRailToggleLabel}`
                : `展开${rightRailToggleLabel}`
            }
          >
            <PanelRightIcon collapsed={!layout.rightPanelVisible} />
          </button>
        ) : null}

        <section
          className={joinClassNames("workbench-shell__stage", contentClassName)}
        >
          {projectTabs ? (
            <WorkbenchTabs tabTitle={tabTitle} title={title} />
          ) : (
            <header
              className={joinClassNames(
                "workbench-shell__header",
                getWorkbenchEnterClassNames("panel"),
              )}
            >
              <WorkbenchControlMenu
                description={description}
                eyebrow={eyebrow}
                headerActions={headerActions}
                hasLeftRail={hasLeftRail}
                leftCollapsed={layout.leftSidebarCollapsed}
                onToggleLeftSidebar={layout.toggleLeftSidebar}
                onToggleRightRail={
                  hasRightRail && rightRailToggleLabel
                    ? toggleRightRail
                    : undefined
                }
                rightRailOpen={layout.rightPanelVisible}
                rightRailToggleLabel={
                  hasRightRail ? rightRailToggleLabel : undefined
                }
                rightRailToggleVariant={rightRailToggleVariant}
                showInlineLeftToggle={showInlineLeftToggle}
                title={title}
                titleContent={titleContent}
                titleActions={titleActions}
              />
            </header>
          )}

          <div className="workbench-shell__content">{children}</div>
        </section>

        {hasRightRail ? (
          <>
            {layout.rightPanelVisible ? (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-valuenow={layout.rightSidebarWidth}
                className="workbench-shell__divider workbench-shell__divider--right ds-workbench-divider"
                onPointerDown={layout.beginRightResize}
              />
            ) : null}
            <aside
              className={joinClassNames(
                "workbench-shell__rail workbench-shell__rail--right",
                !layout.rightPanelVisible &&
                  "workbench-shell__rail--right-collapsed",
              )}
              style={{ width: layout.rightSidebarWidth }}
              aria-hidden={!layout.rightPanelVisible}
            >
              {rightRail}
            </aside>
          </>
        ) : null}
      </div>
    </main>
  );
}
