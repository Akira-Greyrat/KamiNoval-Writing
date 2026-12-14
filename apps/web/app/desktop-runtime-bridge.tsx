"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  applyRuntimeState,
  createWebRuntimeState,
  normalizeDesktopInfo,
  type KamiDesktopInfo,
  type KamiRuntimeState,
} from "../lib/desktop-runtime";
import { installKamiDesktopHost } from "../lib/desktop-host";
import {
  APP_KEYBOARD_SHORTCUTS,
  mergeKeyboardShortcuts,
  normalizeKeyboardShortcut,
  type AppKeyboardShortcut,
} from "../lib/keyboard-shortcuts";
import { resolveLocalCloseAction } from "../lib/local-settings-defaults";
import { APP_SETTINGS_READY_EVENT } from "./app-settings-effects";
import {
  ASSISTANT_SIDEBAR_EVENT,
  ASSISTANT_SIDEBAR_STATE_EVENT,
  LEFT_SIDEBAR_STATE_EVENT,
  dispatchAssistantSidebarEvent,
  dispatchLeftSidebarEvent,
  readAssistantSidebarStoredOpen,
  readLeftSidebarStoredOpen,
} from "../lib/assistant-sidebar";
import { SceneThemeToggle } from "./projects/[projectId]/scenes/scene-theme-toggle";

type WindowAction = "close" | "minimize" | "quit" | "toggleMaximize";
type DesktopMenuAction =
  | "about"
  | "close"
  | "copy"
  | "cut"
  | "minimize"
  | "newProject"
  | "paste"
  | "quit"
  | "redo"
  | "reload"
  | "resetZoom"
  | "selectAll"
  | "settings"
  | "toggleMaximize"
  | "undo"
  | "zoomIn"
  | "zoomOut";

const DESKTOP_CLOSE_REQUESTED_EVENT = "kaminoval://close-requested";

interface DesktopMenuItem {
  action?: DesktopMenuAction;
  label?: string;
  separator?: boolean;
  shortcut?: string;
}

interface DesktopMenuSection {
  id: string;
  label: string;
  items: DesktopMenuItem[];
}
const DESKTOP_MENU_SECTIONS: DesktopMenuSection[] = [
  {
    id: "file",
    label: "文件",
    items: [
      { action: "newProject", label: "新建项目", shortcut: "Ctrl+N" },
      { separator: true },
      { action: "settings", label: "设置", shortcut: "Ctrl+," },
      { separator: true },
      { action: "quit", label: "退出" },
    ],
  },
  {
    id: "edit",
    label: "编辑",
    items: [
      { action: "undo", label: "撤销", shortcut: "Ctrl+Z" },
      { action: "redo", label: "重做", shortcut: "Ctrl+Y" },
      { separator: true },
      { action: "cut", label: "剪切", shortcut: "Ctrl+X" },
      { action: "copy", label: "复制", shortcut: "Ctrl+C" },
      { action: "paste", label: "粘贴", shortcut: "Ctrl+V" },
      { separator: true },
      { action: "selectAll", label: "全选", shortcut: "Ctrl+A" },
    ],
  },
  {
    id: "view",
    label: "查看",
    items: [
      { action: "reload", label: "重新载入", shortcut: "Ctrl+R" },
      { separator: true },
      { action: "zoomIn", label: "放大", shortcut: "Ctrl++" },
      { action: "zoomOut", label: "缩小", shortcut: "Ctrl+-" },
      { action: "resetZoom", label: "重置缩放", shortcut: "Ctrl+0" },
    ],
  },
  {
    id: "window",
    label: "窗口",
    items: [
      { action: "minimize", label: "最小化" },
      { action: "toggleMaximize", label: "最大化 / 还原" },
      { action: "close", label: "关闭", shortcut: "Alt+F4" },
    ],
  },
  {
    id: "help",
    label: "帮助",
    items: [
      { action: "about", label: "关于 KamiNoval" },
    ],
  },
];

function MinimizeIcon() {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1.65 5h6.7" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1" />
    </svg>
  );
}

function MaximizeIcon() {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true">
      <rect
        x="1.65"
        y="1.65"
        width="6.7"
        height="6.7"
        rx="0.85"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true">
      <path
        d="M1.75 1.75l6.5 6.5M8.25 1.75l-6.5 6.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1"
      />
    </svg>
  );
}

function AssistantSidebarIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none">
      <rect
        x="2.2"
        y="3.1"
        width="11.6"
        height="9.8"
        rx="1.6"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <path d="M9.9 3.1v9.8" stroke="currentColor" strokeWidth="1.1" />
      <path
        d={collapsed ? "m6.2 6.1-2 1.9 2 1.9" : "m4.6 6.1 2 1.9-2 1.9"}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.1"
      />
    </svg>
  );
}

function SidebarIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect
        x="2.2"
        y="3.1"
        width="11.6"
        height="9.8"
        rx="1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <path d="M6.1 3.1v9.8" fill="none" stroke="currentColor" strokeWidth="1.1" />
      <path
        d={collapsed ? "m10.1 6.1 2 1.9-2 1.9" : "m11.7 6.1-2 1.9 2 1.9"}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.1"
      />
    </svg>
  );
}

function PlotTreeShortcutIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none">
      <circle cx="4" cy="4" r="1.35" stroke="currentColor" strokeWidth="1.15" />
      <circle cx="12" cy="4" r="1.35" stroke="currentColor" strokeWidth="1.15" />
      <circle cx="8" cy="12" r="1.35" stroke="currentColor" strokeWidth="1.15" />
      <path d="M5.25 4.55 7.35 10.7M10.75 4.55 8.65 10.7M5.35 4h5.3" stroke="currentColor" strokeLinecap="round" strokeWidth="1.15" />
    </svg>
  );
}

function isEditableShortcutTarget(target: EventTarget | null) {
  const element = target instanceof Element ? target : null;

  return Boolean(
    element?.closest(
      "input:not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled]), [contenteditable='true'], [role='textbox']",
    ),
  );
}

const WINDOW_CONTROL_ACTIONS = [
  { action: "minimize", icon: MinimizeIcon, id: "minimize", label: "最小化窗口", title: "最小化" },
  {
    action: "toggleMaximize",
    icon: MaximizeIcon,
    id: "maximize",
    label: "最大化窗口",
    title: "最大化 / 还原",
  },
  { action: "close", icon: CloseIcon, id: "close", label: "关闭窗口", title: "关闭" },
] as const satisfies Array<{
  action: WindowAction;
  icon: () => ReactElement;
  id: string;
  label: string;
  title: string;
}>;

async function detectRuntime(): Promise<KamiRuntimeState> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const info = await invoke<KamiDesktopInfo>("desktop_info");
    return normalizeDesktopInfo(info);
  } catch {
    return createWebRuntimeState();
  }
}

async function revealDesktopWindow() {
  try {
    // Let the data-runtime mutation commit to the first paint before the
    // transparent native window is revealed.
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("desktop_ui_ready");
  } catch {
    // Plain browser development has no native window to reveal.
  }
}

async function waitForInitialAppSettings() {
  if (document.documentElement.dataset.kvSettingsReady === "1") {
    return;
  }

  await new Promise<void>((resolve) => {
    let timeoutId: number | undefined;
    const complete = () => {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
      window.removeEventListener(APP_SETTINGS_READY_EVENT, complete);
      resolve();
    };

    window.addEventListener(APP_SETTINGS_READY_EVENT, complete, { once: true });

    // The settings endpoint is local and normally returns immediately. If it
    // is unavailable, establish the same theme marker before revealing the
    // transparent window, rather than revealing browser fallback paint.
    timeoutId = window.setTimeout(() => {
      const root = document.documentElement;
      const theme = "light";
      root.dataset.kvTheme = theme;
      root.setAttribute("data-theme", theme);
      root.dataset.kvSettingsReady = "1";
      complete();
    }, 3_000);
  });
}

async function loadLocalSettings() {
  try {
    const response = await fetch("/api/settings/local", { cache: "no-store" });

    if (!response.ok) {
      return {};
    }

    const payload = (await response.json()) as { settings?: Record<string, unknown> };
    return payload.settings ?? {};
  } catch {
    return {};
  }
}

async function resolveCloseAction() {
  const settings = await loadLocalSettings();

  return resolveLocalCloseAction(settings);
}

async function runWindowAction(
  action: WindowAction,
  closeActionOverride?: "quit" | "tray",
) {
  try {
    const host = window.kamiDesktop;

    if (!host) {
      return;
    }

    if (action === "minimize") {
      await host.minimize();
      return;
    }

    if (action === "toggleMaximize") {
      await host.toggleMaximize();
      return;
    }

    if (action === "quit") {
      await host.quit();
      return;
    }

    const closeAction = closeActionOverride ?? await resolveCloseAction();

    if (closeAction === "ask") {
      // The titlebar always resolves the "ask" preference with the in-app
      // dialog below. Keep this branch as a safe fallback for non-UI callers.
      await host.close();
      return;
    }

    if (closeAction === "quit") {
      await host.quit();
      return;
    }

    await host.close();
  } catch {
    // noop in plain browser development
  }
}

function DesktopDialogFrame({
  children,
  labelledBy,
}: {
  children: ReactNode;
  labelledBy: string;
}) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="kv-desktop-dialog-backdrop"
      role="presentation"
      data-tauri-drag-region="false"
    >
      <section
        className="kv-desktop-dialog"
        aria-labelledby={labelledBy}
        aria-modal="true"
        role="dialog"
        data-tauri-drag-region="false"
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}

function KamiNovalAboutDialog({
  appVersion,
  onClose,
}: {
  appVersion?: string;
  onClose: () => void;
}) {
  return (
    <DesktopDialogFrame labelledBy="kaminoval-about-title">
      <div className="kv-desktop-dialog__hero">
        <span className="kv-desktop-dialog__mark" aria-hidden="true">
          <img src="/kaminoval-icon-64.png" alt="" />
        </span>
        <div>
          <span>小说创作工作台</span>
          <h2 id="kaminoval-about-title">KamiNoval</h2>
          <p>让角色、设定、章节与写作过程始终在同一处生长。</p>
        </div>
        <button type="button" className="kv-desktop-dialog__close" onClick={onClose} aria-label="关闭关于 KamiNoval">
          ×
        </button>
      </div>
      <div className="kv-desktop-dialog__about-grid" aria-label="应用信息">
        <div>
          <span>版本</span>
          <strong>v{appVersion || "1.0.0"}</strong>
        </div>
        <div>
          <span>工作方式</span>
          <strong>本地项目优先</strong>
        </div>
        <div>
          <span>写作支持</span>
          <strong>AI 辅助可选</strong>
        </div>
      </div>
      <div className="kv-desktop-dialog__footer">
        <button type="button" className="kv-desktop-dialog__primary" onClick={onClose}>
          知道了
        </button>
      </div>
    </DesktopDialogFrame>
  );
}

function CloseConfirmationDialog({
  onClose,
  onQuit,
  onTray,
}: {
  onClose: () => void;
  onQuit: () => void;
  onTray: () => void;
}) {
  return (
    <DesktopDialogFrame labelledBy="kaminoval-close-title">
      <div className="kv-desktop-dialog__compact-head">
        <span className="kv-desktop-dialog__compact-icon" aria-hidden="true">✦</span>
        <div>
          <span>窗口操作</span>
          <h2 id="kaminoval-close-title">暂时离开，还是退出软件？</h2>
          <p>留在后台可稍后从托盘继续写作。</p>
        </div>
        <button type="button" className="kv-desktop-dialog__close" onClick={onClose} aria-label="取消关闭窗口">
          ×
        </button>
      </div>
      <div className="kv-desktop-dialog__footer">
        <button type="button" className="kv-desktop-dialog__secondary" onClick={onTray}>
          留在后台
        </button>
        <button type="button" className="kv-desktop-dialog__danger" onClick={onQuit}>
          退出软件
        </button>
      </div>
    </DesktopDialogFrame>
  );
}

export function DesktopRuntimeBridge() {
  const pathname = usePathname();
  const [assistantOpen, setAssistantOpen] = useState(() => readAssistantSidebarStoredOpen(false));
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(() => readLeftSidebarStoredOpen(true));
  const [runtime, setRuntime] = useState<KamiRuntimeState>(() => createWebRuntimeState());
  const [aboutDialogOpen, setAboutDialogOpen] = useState(false);
  const [closeConfirmationOpen, setCloseConfirmationOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [menuTrayOpen, setMenuTrayOpen] = useState(false);
  const titlebarRef = useRef<HTMLDivElement | null>(null);
  const supportsLeftSidebar =
    pathname?.startsWith("/projects") || pathname?.startsWith("/settings") || false;
  const activeProjectId = pathname?.match(/^\/projects\/([^/]+)/u)?.[1] ?? null;

  useEffect(() => {
    setAssistantOpen(readAssistantSidebarStoredOpen(false));

    if (supportsLeftSidebar) {
      setLeftSidebarOpen(readLeftSidebarStoredOpen(true));
    }
  }, [pathname, supportsLeftSidebar]);

  useEffect(() => {
    let cancelled = false;

    const webRuntime = createWebRuntimeState();
    document.documentElement.dataset.kvAssistantOpen = "0";
    document.body.dataset.kvAssistantOpen = "0";
    document.documentElement.style.setProperty("--kv-live-assistant-offset", "0px");
    applyRuntimeState(webRuntime);
    installKamiDesktopHost(webRuntime);

    void detectRuntime().then((nextRuntime) => {
      if (cancelled) {
        return;
      }

      setRuntime(nextRuntime);
      applyRuntimeState(nextRuntime);
      installKamiDesktopHost(nextRuntime);

      if (nextRuntime.isDesktop) {
        void (async () => {
          await waitForInitialAppSettings();
          if (!cancelled) {
            await revealDesktopWindow();
          }
        })();
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!runtime.isDesktop) {
      return;
    }

    let cancelled = false;
    let stopListening: (() => void) | undefined;

    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen(DESKTOP_CLOSE_REQUESTED_EVENT, () => {
          setCloseConfirmationOpen(true);
        }),
      )
      .then((unlisten) => {
        if (cancelled) {
          unlisten();
          return;
        }

        stopListening = unlisten;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      stopListening?.();
    };
  }, [runtime.isDesktop]);

  useEffect(() => {
    if (!activeMenuId && !menuTrayOpen) {
      return;
    }

    const closeMenu = (event: PointerEvent) => {
      const target = event.target;

      if (target instanceof Node && titlebarRef.current?.contains(target)) {
        return;
      }

      setActiveMenuId(null);
      setMenuTrayOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveMenuId(null);
        setMenuTrayOpen(false);
      }
    };

    window.addEventListener("pointerdown", closeMenu);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeMenu);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [activeMenuId, menuTrayOpen]);

  useEffect(() => {
    const syncAssistantState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean; toggle?: boolean }>).detail;

      if (typeof detail?.open === "boolean") {
        setAssistantOpen(detail.open);
        return;
      }

      if (detail?.toggle) {
        setAssistantOpen((current) => !current);
      }
    };

    window.addEventListener(ASSISTANT_SIDEBAR_EVENT, syncAssistantState);
    window.addEventListener(ASSISTANT_SIDEBAR_STATE_EVENT, syncAssistantState);
    return () => {
      window.removeEventListener(ASSISTANT_SIDEBAR_EVENT, syncAssistantState);
      window.removeEventListener(ASSISTANT_SIDEBAR_STATE_EVENT, syncAssistantState);
    };
  }, []);

  useEffect(() => {
    const onLeftSidebarState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;

      if (typeof detail?.open === "boolean") {
        setLeftSidebarOpen(detail.open);
      }
    };

    window.addEventListener(LEFT_SIDEBAR_STATE_EVENT, onLeftSidebarState);
    return () => window.removeEventListener(LEFT_SIDEBAR_STATE_EVENT, onLeftSidebarState);
  }, []);

  async function runMenuAction(action: DesktopMenuAction) {
    setActiveMenuId(null);
    setMenuTrayOpen(false);

    if (action === "newProject") {
      window.location.assign("/projects#create-project");
      return;
    }

    if (action === "settings") {
      window.sessionStorage.setItem(
        "kaminoval:settings-return-origin",
        `${window.location.pathname}${window.location.search}`,
      );
      window.location.assign("/settings/ai");
      return;
    }

    if (action === "about") {
      setAboutDialogOpen(true);
      return;
    }

    if (action === "reload") {
      window.location.reload();
      return;
    }

    if (action === "zoomIn" || action === "zoomOut" || action === "resetZoom") {
      return;
    }

    if (
      action === "minimize" ||
      action === "toggleMaximize" ||
      action === "close" ||
      action === "quit"
    ) {
      await handleWindowAction(action);
      return;
    }

    const command = {
      undo: "undo",
      redo: "redo",
      cut: "cut",
      copy: "copy",
      paste: "paste",
      selectAll: "selectAll",
    }[action];

    if (command) {
      document.execCommand(command);
    }
  }

  async function handleWindowAction(action: WindowAction) {
    if (action === "close") {
      const closeAction = await resolveCloseAction();

      if (closeAction === "ask") {
        setCloseConfirmationOpen(true);
        return;
      }

      await runWindowAction(action, closeAction);
      return;
    }

    await runWindowAction(action);
  }

  function toggleAssistantSidebar() {
    const next = !assistantOpen;
    setAssistantOpen(next);
    dispatchAssistantSidebarEvent({ open: next, toggle: true });
  }

  function toggleLeftSidebar() {
    if (!supportsLeftSidebar) {
      return;
    }

    const next = !leftSidebarOpen;
    setLeftSidebarOpen(next);
    dispatchLeftSidebarEvent({ open: next, toggle: true });
  }

  async function runKeyboardShortcut(command: AppKeyboardShortcut["id"]) {
    if (command === "toggle-assistant") {
      toggleAssistantSidebar();
      return;
    }

    if (command === "toggle-left-sidebar") {
      toggleLeftSidebar();
      return;
    }

    const actionMap: Partial<Record<AppKeyboardShortcut["id"], DesktopMenuAction>> = {
      "close-window": "close",
      "new-project": "newProject",
      "open-settings": "settings",
      copy: "copy",
      cut: "cut",
      paste: "paste",
      reload: "reload",
      redo: "redo",
      "reset-zoom": "resetZoom",
      "select-all": "selectAll",
      undo: "undo",
      "zoom-in": "zoomIn",
      "zoom-out": "zoomOut",
    };
    const action = actionMap[command];

    if (action) {
      await runMenuAction(action);
    }
  }

  useEffect(() => {
    if (!runtime.isDesktop) {
      return;
    }

    let cancelled = false;
    let shortcuts = mergeKeyboardShortcuts(null);

    void fetch("/api/settings/local", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Failed to load keyboard shortcuts.");
        }

        return (await response.json()) as { settings?: Record<string, unknown> };
      })
      .then((payload) => {
        if (cancelled) {
          return;
        }

        const raw = payload.settings?.shortcuts;
        if (typeof raw === "string") {
          try {
            shortcuts = mergeKeyboardShortcuts(JSON.parse(raw));
          } catch {
            shortcuts = mergeKeyboardShortcuts(null);
          }
        }
      })
      .catch(() => undefined);

    const onSettingsChanged = (event: Event) => {
      const settings = (event as CustomEvent<Record<string, unknown>>).detail;
      const raw = settings?.shortcuts;

      if (typeof raw !== "string") {
        return;
      }

      try {
        shortcuts = mergeKeyboardShortcuts(JSON.parse(raw));
      } catch {
        shortcuts = mergeKeyboardShortcuts(null);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || isEditableShortcutTarget(event.target)) {
        return;
      }

      const shortcut = normalizeKeyboardShortcut(event);
      const command = APP_KEYBOARD_SHORTCUTS.find(
        (candidate) => shortcuts[candidate.id] === shortcut,
      );

      if (!command) {
        return;
      }

      event.preventDefault();
      void runKeyboardShortcut(command.id);
    };

    window.addEventListener("kaminoval:settings-changed", onSettingsChanged);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener("kaminoval:settings-changed", onSettingsChanged);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [assistantOpen, leftSidebarOpen, runtime.isDesktop, supportsLeftSidebar]);

  if (!runtime.isDesktop) {
    return null;
  }

  return (
    <div ref={titlebarRef} className="kv-desktop-titlebar" data-tauri-drag-region>
      <div className="kv-desktop-titlebar__brand" data-tauri-drag-region>
        <button
          type="button"
          className="kv-desktop-titlebar__app-button"
          aria-label="打开应用菜单"
          aria-expanded={menuTrayOpen}
          onClick={() => {
            setMenuTrayOpen((open) => !open);
            setActiveMenuId(null);
          }}
          data-tauri-drag-region="false"
        >
          <span className="kv-desktop-titlebar__app-icon-stack" aria-hidden="true">
            <img
              src="/kaminoval-icon-64.png"
              alt=""
              className="kv-desktop-titlebar__app-icon kv-desktop-titlebar__app-icon--light"
            />
            <img
              src="/kaminoval-icon-dark-64.png"
              alt=""
              className="kv-desktop-titlebar__app-icon kv-desktop-titlebar__app-icon--dark"
            />
          </span>
        </button>
        <button
          type="button"
          className={
            supportsLeftSidebar && leftSidebarOpen
              ? "kv-desktop-titlebar__sidebar-toggle kv-desktop-titlebar__action-toggle kv-desktop-titlebar__action-toggle--active"
              : "kv-desktop-titlebar__sidebar-toggle kv-desktop-titlebar__action-toggle"
          }
          onClick={toggleLeftSidebar}
          aria-pressed={supportsLeftSidebar ? leftSidebarOpen : false}
          aria-label={supportsLeftSidebar ? "切换左侧边栏" : "当前页面没有左侧边栏"}
          title={
            supportsLeftSidebar
              ? leftSidebarOpen
                ? "收起左侧边栏"
                : "展开左侧边栏"
              : "当前页面没有左侧边栏"
          }
          disabled={!supportsLeftSidebar}
          data-tauri-drag-region="false"
        >
          <SidebarIcon collapsed={!leftSidebarOpen} />
        </button>
        {activeProjectId ? (
          <Link
            className="kv-desktop-titlebar__plot-tree-shortcut kv-desktop-titlebar__action-toggle"
            href={`/projects/${activeProjectId}/plot-tree`}
            aria-label="打开剧情树"
            title="剧情树"
            data-tauri-drag-region="false"
          >
            <PlotTreeShortcutIcon />
          </Link>
        ) : null}
        <nav
          className={
            menuTrayOpen
              ? "kv-desktop-titlebar__menu kv-desktop-titlebar__menu--open"
              : "kv-desktop-titlebar__menu"
          }
          aria-label="应用菜单"
          data-tauri-drag-region="false"
        >
          {DESKTOP_MENU_SECTIONS.map((menu) => {
            const open = activeMenuId === menu.id;

            return (
              <div key={menu.id} className="kv-desktop-titlebar__menu-slot">
                <button
                  type="button"
                  className={
                    open
                      ? "kv-desktop-titlebar__menu-button kv-desktop-titlebar__menu-button--open"
                      : "kv-desktop-titlebar__menu-button"
                  }
                  aria-haspopup="menu"
                  aria-expanded={open}
                  onClick={() => setActiveMenuId(open ? null : menu.id)}
                  onMouseEnter={() => {
                    if (activeMenuId) {
                      setActiveMenuId(menu.id);
                    }
                  }}
                >
                  {menu.label}
                </button>
                {open ? (
                  <div className="kv-desktop-titlebar__menu-popover" role="menu" aria-label={menu.label}>
                    {menu.items.map((item, index) =>
                      item.separator ? (
                        <div
                          key={`${menu.id}-separator-${index}`}
                          className="kv-desktop-titlebar__menu-separator"
                          role="separator"
                        />
                      ) : (
                        <button
                          key={item.action}
                          type="button"
                          className="kv-desktop-titlebar__menu-item"
                          role="menuitem"
                          onClick={() => (item.action ? void runMenuAction(item.action) : undefined)}
                        >
                          <span>{item.label}</span>
                          {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                        </button>
                      ),
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="kv-desktop-titlebar__center" data-tauri-drag-region />

      <div className="kv-desktop-titlebar__right" data-tauri-drag-region="deep">

        <div className="kv-desktop-titlebar__controls" aria-label="窗口控制" data-tauri-drag-region="false">
          <SceneThemeToggle />
          <button
            type="button"
            className={
              assistantOpen
                ? "kv-desktop-titlebar__assistant-toggle kv-desktop-titlebar__action-toggle kv-desktop-titlebar__action-toggle--active"
                : "kv-desktop-titlebar__assistant-toggle kv-desktop-titlebar__action-toggle"
            }
            onClick={toggleAssistantSidebar}
            aria-pressed={assistantOpen}
            aria-label="切换 AI 助手侧边栏"
            title={assistantOpen ? "收起 AI 助手" : "展开 AI 助手"}
          data-tauri-drag-region="false"
        >
            <AssistantSidebarIcon collapsed={!assistantOpen} />
          </button>

          {WINDOW_CONTROL_ACTIONS.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                className={item.action === "close" ? "kv-desktop-titlebar__window-close" : undefined}
                onClick={() => void handleWindowAction(item.action)}
                aria-label={item.label}
                title={item.title}
                data-tauri-drag-region="false"
              >
                <Icon />
              </button>
            );
          })}
        </div>
      </div>
      {aboutDialogOpen ? (
        <KamiNovalAboutDialog
          appVersion={runtime.appVersion}
          onClose={() => setAboutDialogOpen(false)}
        />
      ) : null}
      {closeConfirmationOpen ? (
        <CloseConfirmationDialog
          onClose={() => setCloseConfirmationOpen(false)}
          onQuit={() => {
            setCloseConfirmationOpen(false);
            void runWindowAction("close", "quit");
          }}
          onTray={() => {
            setCloseConfirmationOpen(false);
            void runWindowAction("close", "tray");
          }}
        />
      ) : null}
    </div>
  );
}
