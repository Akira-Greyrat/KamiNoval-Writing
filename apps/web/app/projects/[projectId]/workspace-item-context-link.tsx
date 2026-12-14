"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { Cross1Icon } from "@radix-ui/react-icons";

import type { ProjectWorkspaceItemKind } from "@kaminoval/domain";

import { KamiNovalConfirmDialog } from "../../kaminoval-confirm-dialog";

type ProjectNodeKind = "chapter" | "character" | "location" | "writing-style";
type WorkspaceCollectionKind = "note" | "research" | "trash";

interface WorkspaceItemContextLinkProps {
  active?: boolean;
  activeClassName?: string;
  children?: ReactNode;
  className?: string;
  href: string;
  itemId: string;
  kind: ProjectWorkspaceItemKind;
  label: string;
  marker: string;
  projectId: string;
}

interface ProjectNodeContextLinkProps {
  active?: boolean;
  activeClassName?: string;
  children?: ReactNode;
  className?: string;
  href: string;
  kind: ProjectNodeKind;
  label: string;
  marker?: string;
  nodeId: string;
  projectId: string;
}

interface NavigationContextLinkProps {
  active?: boolean;
  activeClassName?: string;
  children?: ReactNode;
  className?: string;
  href: string;
  label: string;
}

type ContextTarget =
  | {
      id: string;
      kind: ProjectWorkspaceItemKind;
      type: "workspace-item";
    }
  | {
      id: string;
      kind: ProjectNodeKind;
      type: "project-node";
    };

interface MenuPosition {
  x: number;
  y: number;
}

const workspaceCollectionCopy: Record<
  WorkspaceCollectionKind,
  { create: string; fallbackTitle: string; intro: string; title: string }
> = {
  note: {
    create: "新建笔记",
    fallbackTitle: "未命名笔记",
    intro: "先写下一个灵感标题，稍后可在编辑页继续补全内容。",
    title: "新建灵感笔记",
  },
  research: {
    create: "新增研究资料",
    fallbackTitle: "未命名资料",
    intro: "建立一条研究资料，后续可补充来源、摘录和写作备注。",
    title: "新建研究资料",
  },
  trash: {
    create: "新建废纸篓条目",
    fallbackTitle: "未命名废纸篓条目",
    intro: "创建一个暂存条目，可在需要时恢复、整理或彻底删除。",
    title: "新建废纸篓条目",
  },
};

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function getDeleteLabel(target: ContextTarget) {
  return target.type === "workspace-item" && target.kind === "trash" ? "彻底删除" : "删除";
}

function getDeleteConfirmMessage(target: ContextTarget, label: string) {
  if (target.type === "workspace-item" && target.kind === "trash") {
    return `确定要彻底删除“${label}”吗？此操作无法撤销。`;
  }

  if (target.type === "project-node") {
    if (target.kind === "chapter") {
      return `确定要删除章节“${label}”吗？章节和正文场景会先生成快照放入废纸篓。`;
    }

    if (target.kind === "writing-style") {
      return `确定要删除文风档案“${label}”吗？此操作无法撤销。`;
    }

    return `确定要删除“${label}”吗？它会先放入废纸篓。`;
  }

  return `确定要删除“${label}”吗？它会先放入废纸篓。`;
}

function WorkspaceCollectionCreateDialog({
  copy,
  error,
  isSubmitting,
  onCancel,
  onConfirm,
}: {
  copy: (typeof workspaceCollectionCopy)[WorkspaceCollectionKind];
  error?: string | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: (title: string) => void | Promise<void>;
}) {
  const [title, setTitle] = useState(copy.fallbackTitle);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    setTitle(copy.fallbackTitle);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copy.fallbackTitle]);

  return createPortal(
    <div
      className="kv-project-create-modal kv-workspace-create-modal"
      role="presentation"
    >
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className="kv-project-create-modal__panel"
        role="dialog"
      >
        <div className="kv-project-create-modal__head">
          <div>
            <span>项目工作区</span>
            <h2 id={titleId}>{copy.title}</h2>
            <p>{copy.intro}</p>
          </div>
          <button
            type="button"
            className="kv-project-create-modal__close"
            aria-label={`关闭${copy.title}弹窗`}
            disabled={isSubmitting}
            onClick={onCancel}
          >
            <Cross1Icon aria-hidden="true" />
          </button>
        </div>

        <form
          className="kv-project-create-modal__form"
          onSubmit={(event) => {
            event.preventDefault();
            void onConfirm(title.trim() || copy.fallbackTitle);
          }}
        >
          <label>
            <span>标题</span>
            <input
              ref={inputRef}
              name="title"
              type="text"
              maxLength={120}
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full rounded-[14px] border border-stone-300/80 bg-white/80 px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500"
            />
          </label>
          {error ? <p className="kv-project-rename-modal__error" role="alert">{error}</p> : null}
          <div className="kv-project-create-modal__actions">
            <button type="button" disabled={isSubmitting} onClick={onCancel}>
              取消
            </button>
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "正在创建..." : copy.create}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

function ContextMenuLink({
  active = false,
  activeClassName = "kv-kun-writing-sidebar__file--active",
  children,
  className,
  href,
  label,
  marker,
  projectId,
  target,
}: {
  active?: boolean;
  activeClassName?: string;
  children?: ReactNode;
  className?: string;
  href: string;
  label: string;
  marker?: string;
  projectId: string;
  target: ContextTarget;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLAnchorElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [busyAction, setBusyAction] = useState<"copy" | "create" | "delete" | "open" | "rename" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(label);
  const [renamePosition, setRenamePosition] = useState<{
    height: number;
    left: number;
    top: number;
    width: number;
  } | null>(null);

  useEffect(() => {
    if (!renameOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [renameOpen]);

  useEffect(() => {
    if (!menuPosition) {
      return;
    }

    const close = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) {
        return;
      }

      setMenuPosition(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuPosition(null);
      }
    };

    window.addEventListener("mousedown", close);
    window.addEventListener("contextmenu", close);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);

    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("contextmenu", close);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
    };
  }, [menuPosition]);

  function openMenu(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    event.stopPropagation();
    setError(null);
    setMenuPosition({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 296)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 248)),
    });
  }

  async function getTargetFilePath() {
    const host = window.kamiDesktop;

    if (!host) {
      throw new Error("仅桌面端支持读取本地文件路径。");
    }

    const result =
      target.type === "workspace-item"
        ? await host.getProjectWorkspaceItemPath(projectId, target.id)
        : await host.getProjectNodePath(projectId, target.kind, target.id);

    return result.filePath;
  }

  async function openInExplorer() {
    const host = window.kamiDesktop;

    if (!host) {
      setError("仅桌面端支持在文件资源管理器中打开。");
      return;
    }

    try {
      setBusyAction("open");
      if (target.type === "workspace-item") {
        await host.openProjectWorkspaceItemDir(projectId, target.id);
      } else {
        await host.openProjectNodeDir(projectId, target.kind, target.id);
      }
      setMenuPosition(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "打开文件位置失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function copyLabel() {
    try {
      setBusyAction("copy");
      await navigator.clipboard.writeText(label);
      setError("已复制名称。");
    } catch {
      setError("复制名称失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function copyFilePath() {
    try {
      setBusyAction("copy");
      await navigator.clipboard.writeText(await getTargetFilePath());
      setError("已复制文件路径。");
    } catch (error) {
      setError(error instanceof Error ? error.message : "复制文件路径失败。");
    } finally {
      setBusyAction(null);
    }
  }

  function openInlineRename() {
    const rect = triggerRef.current?.getBoundingClientRect();

    if (!rect) {
      return;
    }

    setError(null);
    setMenuPosition(null);
    setRenameValue(label);
    setRenamePosition({
      height: rect.height,
      left: rect.left,
      top: rect.top,
      width: rect.width,
    });
    setRenameOpen(true);
  }

  async function renameItem() {
    const name = renameValue.trim();

    if (!name || name === label) {
      setRenameOpen(false);
      return;
    }

    try {
      setBusyAction("rename");
      const endpoint =
        target.type === "workspace-item"
          ? `/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(target.id)}`
          : `/api/projects/${encodeURIComponent(projectId)}/project-nodes/${encodeURIComponent(target.id)}?kind=${encodeURIComponent(target.kind)}`;
      const response = await fetch(endpoint, {
        body: JSON.stringify(target.type === "workspace-item" ? { title: name } : { name }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "重命名失败。");
      }

      setMenuPosition(null);
      setRenameOpen(false);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "重命名失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteItem() {
    try {
      setBusyAction("delete");
      const response =
        target.type === "workspace-item"
          ? await fetch(
              `/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(target.id)}`,
              { method: "DELETE" },
            )
          : await fetch(
              `/api/projects/${encodeURIComponent(projectId)}/project-nodes/${encodeURIComponent(
                target.id,
              )}?kind=${encodeURIComponent(target.kind)}`,
              { method: "DELETE" },
            );

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        remainingInSourceCollection?: number;
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "删除文件失败。");
      }

      setMenuPosition(null);

      const deletedProjectNodeDestination =
        target.type === "project-node" &&
        target.kind === "location" &&
        searchParams.get("locationId") === target.id
          ? `/projects/${encodeURIComponent(projectId)}/locations`
          : target.type === "project-node" &&
              target.kind === "character" &&
              searchParams.get("characterId") === target.id
            ? `/projects/${encodeURIComponent(projectId)}/characters`
            : null;

      if (deletedProjectNodeDestination) {
        // A selected detail page intentionally returns notFound() for an
        // unknown query id. Replace the now-stale URL; the destination
        // navigation fetches the fresh collection without refreshing the
        // already-invalid detail route first.
        router.replace(deletedProjectNodeDestination);
        return;
      }

      const isDeletedItemOpen =
        target.type === "workspace-item" &&
        searchParams.get("item") === target.id;

      if (isDeletedItemOpen) {
        const shelf =
          target.kind === "note"
            ? "notes"
            : target.kind === "research"
              ? "research"
              : "trash";
        const shelfPath = `/projects/${encodeURIComponent(projectId)}/${shelf}`;
        const destination =
          target.kind === "research" && payload?.remainingInSourceCollection === 0
            ? `/projects/${encodeURIComponent(projectId)}`
            : shelfPath;

        // The current URL still points to an item that no longer belongs to
        // this shelf. Replacing it prevents a stale label from remaining
        // selected in the reader or in browser history.
        if (pathname === shelfPath) {
          router.replace(destination);
          router.refresh();
          return;
        }
      }

      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "删除文件失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function createResearchItem(title: string) {
    if (target.type !== "workspace-item" || target.kind !== "research") return;

    try {
      setBusyAction("create");
      setError(null);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/workspace-items`,
        {
          body: JSON.stringify({ body: "", kind: "research", title }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; id?: string }
        | null;

      if (!response.ok || !payload?.id) {
        throw new Error(payload?.error ?? "新增研究资料失败。");
      }

      setCreateDialogOpen(false);
      setMenuPosition(null);
      router.push(`/projects/${encodeURIComponent(projectId)}/research?item=${encodeURIComponent(payload.id)}&edit=1`);
      router.refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "新增研究资料失败。");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <>
      <Link
        ref={triggerRef}
        href={href}
        className={joinClassNames(
          className ?? "kv-kun-writing-sidebar__file",
          active && activeClassName,
        )}
        aria-current={active ? "page" : undefined}
        data-kv-context-menu-trigger="true"
        onContextMenu={openMenu}
      >
        {children ?? (
          <>
            {marker ? <span aria-hidden="true">{marker}</span> : null}
            <span>{label}</span>
          </>
        )}
      </Link>
      {menuPosition && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className="kv-workspace-context-menu"
              style={{ left: menuPosition.x, top: menuPosition.y }}
              role="menu"
              aria-label={`${label} 操作`}
            >
          {target.type === "workspace-item" && target.kind === "research" ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setError(null);
                  setMenuPosition(null);
                  setCreateDialogOpen(true);
                }}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">+</span>
                <span>新增研究资料</span>
              </button>
              <div className="kv-workspace-context-menu__separator" role="separator" />
            </>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={openInExplorer}
            disabled={busyAction !== null}
          >
            <span aria-hidden="true">□</span>
            <span>{busyAction === "open" ? "正在打开..." : "在文件资源管理器中打开"}</span>
          </button>
          <div className="kv-workspace-context-menu__separator" role="separator" />
          <button type="button" role="menuitem" onClick={copyLabel} disabled={busyAction !== null}>
            <span aria-hidden="true">⧉</span>
            <span>复制名称</span>
          </button>
          <button type="button" role="menuitem" onClick={copyFilePath} disabled={busyAction !== null}>
            <span aria-hidden="true">⧉</span>
            <span>复制文件路径</span>
          </button>
          <button type="button" role="menuitem" onClick={openInlineRename} disabled={busyAction !== null}>
            <span aria-hidden="true">✎</span>
            <span>{busyAction === "rename" ? "正在重命名..." : "重命名"}</span>
          </button>
          <div className="kv-workspace-context-menu__separator" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="kv-workspace-context-menu__danger"
            onClick={() => {
              setMenuPosition(null);
              setDeleteConfirmationOpen(true);
            }}
            disabled={busyAction !== null}
          >
            <span aria-hidden="true">×</span>
            <span>{busyAction === "delete" ? "正在删除..." : getDeleteLabel(target)}</span>
          </button>
              {error ? <p role="status">{error}</p> : null}
            </div>,
            document.body,
          )
        : null}
      {renameOpen && renamePosition && typeof document !== "undefined"
        ? createPortal(
            <form
              className="kv-context-inline-rename"
              style={{
                height: renamePosition.height,
                left: renamePosition.left,
                top: renamePosition.top,
                width: renamePosition.width,
              }}
              onSubmit={(event) => {
                event.preventDefault();
                void renameItem();
              }}
            >
              <input
                ref={renameInputRef}
                aria-label="输入新名称"
                disabled={busyAction === "rename"}
                maxLength={120}
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setRenameOpen(false);
                  }
                }}
              />
              <button type="submit" aria-label="保存名称" disabled={busyAction === "rename"}>
                {busyAction === "rename" ? "…" : "✓"}
              </button>
              <button
                type="button"
                aria-label="取消重命名"
                disabled={busyAction === "rename"}
                onClick={() => setRenameOpen(false)}
              >
                ×
              </button>
              {error ? <p role="alert">{error}</p> : null}
            </form>,
            document.body,
          )
        : null}
      <KamiNovalConfirmDialog
        open={deleteConfirmationOpen}
        title={`${getDeleteLabel(target)}“${label}”？`}
        description={getDeleteConfirmMessage(target, label)}
        confirmLabel={getDeleteLabel(target)}
        onCancel={() => setDeleteConfirmationOpen(false)}
        onConfirm={() => {
          setDeleteConfirmationOpen(false);
          void deleteItem();
        }}
      />
      {createDialogOpen && typeof document !== "undefined" ? (
        <WorkspaceCollectionCreateDialog
          copy={workspaceCollectionCopy.research}
          error={error}
          isSubmitting={busyAction === "create"}
          onCancel={() => {
            if (busyAction !== "create") setCreateDialogOpen(false);
          }}
          onConfirm={createResearchItem}
        />
      ) : null}
    </>
  );
}

/** Context actions for virtual navigation entries that do not map to a local file. */
export function NavigationContextLink({
  active = false,
  activeClassName = "kv-kun-writing-sidebar__file--active",
  children,
  className,
  href,
  label,
}: NavigationContextLinkProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!menuPosition) return;

    const close = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuPosition(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuPosition(null);
    };

    window.addEventListener("mousedown", close);
    window.addEventListener("contextmenu", close);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("contextmenu", close);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
    };
  }, [menuPosition]);

  function openMenu(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    event.stopPropagation();
    setMessage(null);
    setMenuPosition({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 296)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 188)),
    });
  }

  async function copy(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(successMessage);
    } catch {
      setMessage("复制失败。");
    }
  }

  return (
    <>
      <Link
        href={href}
        className={joinClassNames(className ?? "kv-kun-writing-sidebar__file", active && activeClassName)}
        aria-current={active ? "page" : undefined}
        data-kv-context-menu-trigger="true"
        onContextMenu={openMenu}
      >
        {children ?? <span>{label}</span>}
      </Link>
      {menuPosition && typeof document !== "undefined"
        ? createPortal(
            <div ref={menuRef} className="kv-workspace-context-menu" style={{ left: menuPosition.x, top: menuPosition.y }} role="menu" aria-label={`${label} 操作`}>
              <button type="button" role="menuitem" onClick={() => { setMenuPosition(null); router.push(href); }}>
                <span aria-hidden="true">↵</span><span>打开</span>
              </button>
              <div className="kv-workspace-context-menu__separator" role="separator" />
              <button type="button" role="menuitem" onClick={() => void copy(label, "已复制名称。")}>
                <span aria-hidden="true">⧉</span><span>复制名称</span>
              </button>
              <button type="button" role="menuitem" onClick={() => void copy(new URL(href, window.location.origin).href, "已复制链接。")}>
                <span aria-hidden="true">⧉</span><span>复制链接</span>
              </button>
              {message ? <p role="status">{message}</p> : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function WorkspaceItemContextLink({
  active = false,
  activeClassName,
  children,
  className,
  href,
  itemId,
  kind,
  label,
  marker,
  projectId,
}: WorkspaceItemContextLinkProps) {
  return (
    <ContextMenuLink
      active={active}
      activeClassName={activeClassName}
      className={className}
      href={href}
      label={label}
      marker={marker}
      projectId={projectId}
      target={{ id: itemId, kind, type: "workspace-item" }}
    >
      {children}
    </ContextMenuLink>
  );
}

/** Context actions for a file-backed Notes, Research, or Trash collection. */
export function WorkspaceCollectionContextMenu({
  className,
  children,
  href,
  kind,
  label,
  projectId,
}: {
  className?: string;
  children: ReactNode;
  href: string;
  kind: WorkspaceCollectionKind;
  label: string;
  projectId: string;
}) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const copy = workspaceCollectionCopy[kind];

  useEffect(() => {
    if (!menuPosition) return;

    const close = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuPosition(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuPosition(null);
    };

    window.addEventListener("mousedown", close);
    window.addEventListener("contextmenu", close);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("contextmenu", close);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
    };
  }, [menuPosition]);

  function openMenu(event: ReactMouseEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setMessage(null);
    setMenuPosition({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 296)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 188)),
    });
  }

  function openCreateDialog() {
    setMessage(null);
    setMenuPosition(null);
    setCreateDialogOpen(true);
  }

  async function createItem(title: string) {
    try {
      setBusy(true);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/workspace-items`,
        {
          body: JSON.stringify({ body: "", kind, title }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; id?: string }
        | null;

      if (!response.ok || !payload?.id) {
        throw new Error(payload?.error ?? "新建条目失败。");
      }

      setMenuPosition(null);
      setCreateDialogOpen(false);
      router.push(
        `${href}?item=${encodeURIComponent(payload.id)}${kind === "research" ? "&edit=1" : ""}`,
      );
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "新建条目失败。");
    } finally {
      setBusy(false);
    }
  }

  async function openCollectionDirectory() {
    try {
      if (!window.kamiDesktop) {
        throw new Error("仅桌面端支持在文件资源管理器中打开。");
      }

      setBusy(true);
      await window.kamiDesktop.openProjectWorkspaceCollectionDir(projectId, kind);
      setMenuPosition(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "打开文件夹失败。");
    } finally {
      setBusy(false);
    }
  }

  async function copyCollectionDirectoryPath() {
    try {
      if (!window.kamiDesktop) {
        throw new Error("仅桌面端支持复制文件夹路径。");
      }

      setBusy(true);
      const result = await window.kamiDesktop.getProjectWorkspaceCollectionPath(projectId, kind);
      await navigator.clipboard.writeText(result.directoryPath);
      setMessage("已复制文件夹路径。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "复制文件夹路径失败。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div
        className={joinClassNames("kv-project-context-menu-trigger", className)}
        data-kv-context-menu-trigger="true"
        onContextMenu={openMenu}
      >
        {children}
      </div>
      {menuPosition && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className="kv-workspace-context-menu"
              style={{ left: menuPosition.x, top: menuPosition.y }}
              role="menu"
              aria-label={`${label} 操作`}
            >
              {kind !== "trash" ? (
                <button type="button" role="menuitem" onClick={openCreateDialog} disabled={busy}>
                  <span aria-hidden="true">+</span>
                  <span>{busy ? "正在新建..." : copy.create}</span>
                </button>
              ) : null}
              <button type="button" role="menuitem" onClick={openCollectionDirectory} disabled={busy}>
                <span aria-hidden="true">□</span>
                <span>{busy ? "正在打开..." : "在文件资源管理器中打开"}</span>
              </button>
              <button type="button" role="menuitem" onClick={copyCollectionDirectoryPath} disabled={busy}>
                <span aria-hidden="true">⧉</span>
                <span>复制文件夹路径</span>
              </button>
              {message ? <p role="status">{message}</p> : null}
            </div>,
            document.body,
          )
        : null}
      {createDialogOpen && typeof document !== "undefined" ? (
        <WorkspaceCollectionCreateDialog
          copy={copy}
          error={message}
          isSubmitting={busy}
          onCancel={() => setCreateDialogOpen(false)}
          onConfirm={createItem}
        />
      ) : null}
    </>
  );
}

export function ProjectNodeContextLink({
  active = false,
  activeClassName,
  children,
  className,
  href,
  kind,
  label,
  marker,
  nodeId,
  projectId,
}: ProjectNodeContextLinkProps) {
  return (
    <ContextMenuLink
      active={active}
      activeClassName={activeClassName}
      className={className}
      href={href}
      label={label}
      marker={marker}
      projectId={projectId}
      target={{ id: nodeId, kind, type: "project-node" }}
    >
      {children}
    </ContextMenuLink>
  );
}
