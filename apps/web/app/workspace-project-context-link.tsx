"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";

import { KamiNovalConfirmDialog } from "./kaminoval-confirm-dialog";

interface WorkspaceProjectContextLinkProps {
  href: string;
  label: string;
  projectId: string;
  workspaceId: string;
  workspaces: Array<{ id: string; name: string }>;
}

interface MenuPosition {
  x: number;
  y: number;
}

interface ProjectRenameDialogProps {
  error?: string | null;
  initialName: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: (name: string) => void | Promise<void>;
}

function ProjectRenameDialog({
  error,
  initialName,
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ProjectRenameDialogProps) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    setName(initialName);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [initialName]);

  return createPortal(
    <div
      className="kv-project-create-modal kv-project-rename-modal"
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
            <span>项目设置</span>
            <h2 id={titleId}>重命名项目</h2>
            <p>项目名称会同步至项目文件夹和应用内所有关联视图。</p>
          </div>
          <button
            type="button"
            className="kv-project-create-modal__close"
            aria-label="关闭重命名项目弹窗"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        <form
          className="kv-project-create-modal__form"
          onSubmit={(event) => {
            event.preventDefault();
            void onConfirm(name.trim());
          }}
        >
          <label>
            <span>项目名称</span>
            <input
              ref={inputRef}
              name="name"
              type="text"
              maxLength={96}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-[14px] border border-stone-300/80 bg-white/80 px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500"
            />
          </label>
          {error ? (
            <p className="kv-project-rename-modal__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="kv-project-create-modal__actions">
            <button type="button" disabled={isSubmitting} onClick={onCancel}>
              取消
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting || !name.trim() || name.trim() === initialName
              }
            >
              {isSubmitting ? "正在保存..." : "保存名称"}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

/** A VS Code-like project-folder menu for tree roots that are not links. */
export function ProjectRootContextMenu({
  children,
  label,
  projectId,
  showTriggerButton = false,
}: {
  children: ReactNode;
  label: string;
  projectId: string;
  showTriggerButton?: boolean;
}) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!menuPosition) return;

    const close = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node))
        setMenuPosition(null);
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

  function openMenuFromButton(event: ReactMouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();

    setMessage(null);
    setMenuPosition({
      x: Math.max(8, Math.min(rect.right - 232, window.innerWidth - 296)),
      y: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 260)),
    });
  }

  async function openProjectFolder() {
    try {
      if (!window.kamiDesktop)
        throw new Error("仅桌面端支持在文件资源管理器中打开。");
      await window.kamiDesktop.openProjectDataDir(projectId);
      setMenuPosition(null);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "打开项目文件夹失败。",
      );
    }
  }

  async function copyProjectName() {
    try {
      await navigator.clipboard.writeText(label);
      setMessage("已复制项目名。");
    } catch {
      setMessage("复制项目名失败。");
    }
  }

  async function copyProjectFolderPath() {
    try {
      if (!window.kamiDesktop)
        throw new Error("仅桌面端支持复制项目文件夹路径。");
      const result = await window.kamiDesktop.getProjectDataDir(projectId);
      await navigator.clipboard.writeText(result.path);
      setMessage("已复制项目文件夹路径。");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "复制项目文件夹路径失败。",
      );
    }
  }

  function openRenameDialog() {
    setMessage(null);
    setMenuPosition(null);
    setRenameOpen(true);
  }

  async function renameProject(name: string) {
    if (!name || name === label) {
      setRenameOpen(false);
      return;
    }

    try {
      setIsRenaming(true);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          body: JSON.stringify({ name }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "项目重命名失败。");
      }

      setMenuPosition(null);
      setRenameOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目重命名失败。");
    } finally {
      setIsRenaming(false);
    }
  }

  async function deleteProject() {
    try {
      setIsDeleting(true);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "删除项目失败。");
      }

      setDeleteOpen(false);
      router.push("/projects");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除项目失败。");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div
        className="kv-project-context-menu-trigger"
        onContextMenu={openMenu}
        data-kv-context-menu-trigger="true"
      >
        {children}
        {showTriggerButton ? (
          <button
            type="button"
            className="kv-project-context-menu-trigger__button"
            aria-label={`打开${label}的项目操作`}
            aria-haspopup="menu"
            aria-expanded={menuPosition !== null}
            onClick={openMenuFromButton}
          >
            <span aria-hidden="true">•••</span>
          </button>
        ) : null}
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
              <button type="button" role="menuitem" onClick={openProjectFolder}>
                <span aria-hidden="true">□</span>
                <span>在文件资源管理器中打开</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuPosition(null);
                  router.push(`/projects/${encodeURIComponent(projectId)}/edit`);
                }}
              >
                <span aria-hidden="true">✎</span>
                <span>编辑项目资料</span>
              </button>
              <div
                className="kv-workspace-context-menu__separator"
                role="separator"
              />
              <button type="button" role="menuitem" onClick={copyProjectName}>
                <span aria-hidden="true">⧉</span>
                <span>复制项目名</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={copyProjectFolderPath}
              >
                <span aria-hidden="true">⧉</span>
                <span>复制项目文件夹路径</span>
              </button>
              <button type="button" role="menuitem" onClick={openRenameDialog}>
                <span aria-hidden="true">✎</span>
                <span>重命名</span>
              </button>
              <div
                className="kv-workspace-context-menu__separator"
                role="separator"
              />
              <button
                type="button"
                role="menuitem"
                className="kv-workspace-context-menu__danger"
                onClick={() => {
                  setMenuPosition(null);
                  setDeleteOpen(true);
                }}
              >
                <span aria-hidden="true">×</span>
                <span>删除项目</span>
              </button>
              {message ? <p role="status">{message}</p> : null}
            </div>,
            document.body,
          )
        : null}
      {renameOpen && typeof document !== "undefined" ? (
        <ProjectRenameDialog
          error={message}
          initialName={label}
          isSubmitting={isRenaming}
          onCancel={() => setRenameOpen(false)}
          onConfirm={renameProject}
        />
      ) : null}
      <KamiNovalConfirmDialog
        open={deleteOpen}
        title={`删除项目“${label}”？`}
        description="项目内的章节、档案、笔记与资料文件将被永久删除，此操作无法撤销。"
        confirmLabel={isDeleting ? "正在删除..." : "删除项目"}
        onCancel={() => {
          if (!isDeleting) setDeleteOpen(false);
        }}
        onConfirm={() => {
          if (!isDeleting) void deleteProject();
        }}
      />
    </>
  );
}

export function WorkspaceProjectContextLink({
  href,
  label,
  projectId,
  workspaceId,
  workspaces,
}: WorkspaceProjectContextLinkProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [busyAction, setBusyAction] = useState<
    "copy" | "delete" | "open-folder" | "rename" | null
  >(null);
  const [message, setMessage] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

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

  function openMenu(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    event.stopPropagation();
    setMessage(null);
    setMenuPosition({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 296)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 220)),
    });
  }

  function openProject() {
    setMenuPosition(null);
    router.push(href);
  }

  async function openProjectFolder() {
    const host = window.kamiDesktop;

    if (!host) {
      setMessage("仅桌面端支持打开项目文件夹。");
      return;
    }

    try {
      setBusyAction("open-folder");
      await host.openProjectDataDir(projectId);
      setMenuPosition(null);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "打开项目文件夹失败。",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function copyProjectName() {
    try {
      setBusyAction("copy");
      await navigator.clipboard.writeText(label);
      setMessage("已复制项目名。");
    } catch {
      setMessage("复制失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function copyProjectFolderPath() {
    const host = window.kamiDesktop;

    if (!host) {
      setMessage("仅桌面端支持复制项目文件夹路径。");
      return;
    }

    try {
      setBusyAction("copy");
      const result = await host.getProjectDataDir(projectId);
      await navigator.clipboard.writeText(result.path);
      setMessage("已复制项目文件夹路径。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "复制项目路径失败。");
    } finally {
      setBusyAction(null);
    }
  }

  function openRenameDialog() {
    setMessage(null);
    setMenuPosition(null);
    setRenameOpen(true);
  }

  async function renameProject(name: string) {
    if (!name || name === label) {
      setRenameOpen(false);
      return;
    }

    try {
      setBusyAction("rename");
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          body: JSON.stringify({ name }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "项目重命名失败。");
      }

      setMenuPosition(null);
      setRenameOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "项目重命名失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function moveProject(nextWorkspaceId: string) {
    if (nextWorkspaceId === workspaceId) return;
    try {
      setBusyAction("rename");
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          body: JSON.stringify({ workspaceId: nextWorkspaceId }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "移动项目失败。");
      }
      setMenuPosition(null);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "移动项目失败。");
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteProject() {
    try {
      setBusyAction("delete");
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          method: "DELETE",
        },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "删除项目失败。");
      }
      setDeleteOpen(false);
      router.push("/projects");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除项目失败。");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <>
      <Link
        href={href}
        className="kv-kun-writing-sidebar__file kv-kun-writing-sidebar__file--project"
        data-kv-context-menu-trigger="true"
        onContextMenu={openMenu}
        title={label}
      >
        <span
          aria-hidden="true"
          className="kv-kun-writing-sidebar__project-folder"
        >
          ▣
        </span>
        <span>{label}</span>
      </Link>
      {menuPosition && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className="kv-workspace-context-menu kv-workspace-context-menu--project"
              style={{ left: menuPosition.x, top: menuPosition.y }}
              role="menu"
              aria-label={`${label} 操作`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={openProject}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">↵</span>
                <span>打开项目</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={openProjectFolder}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">□</span>
                <span>
                  {busyAction === "open-folder"
                    ? "正在打开..."
                    : "在文件资源管理器中打开"}
                </span>
              </button>
              <div
                className="kv-workspace-context-menu__separator"
                role="separator"
              />
              <button
                type="button"
                role="menuitem"
                onClick={copyProjectName}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">⧉</span>
                <span>复制项目名</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={copyProjectFolderPath}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">⧉</span>
                <span>复制项目文件夹路径</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={openRenameDialog}
                disabled={busyAction !== null}
              >
                <span aria-hidden="true">✎</span>
                <span>
                  {busyAction === "rename" ? "正在重命名..." : "重命名"}
                </span>
              </button>
              {workspaces.some((workspace) => workspace.id !== workspaceId) ? (
                <>
                  <div
                    className="kv-workspace-context-menu__separator"
                    role="separator"
                  />
                  {workspaces
                    .filter((workspace) => workspace.id !== workspaceId)
                    .map((workspace) => (
                      <button
                        key={workspace.id}
                        type="button"
                        role="menuitem"
                        onClick={() => void moveProject(workspace.id)}
                        disabled={busyAction !== null}
                      >
                        <span aria-hidden="true">⇢</span>
                        <span>{`移至 ${workspace.name}`}</span>
                      </button>
                    ))}
                </>
              ) : null}
              <div
                className="kv-workspace-context-menu__separator"
                role="separator"
              />
              <button
                type="button"
                role="menuitem"
                className="kv-workspace-context-menu__danger"
                disabled={busyAction !== null}
                onClick={() => {
                  setMenuPosition(null);
                  setDeleteOpen(true);
                }}
              >
                <span aria-hidden="true">×</span>
                <span>删除项目（永久删除文件）</span>
              </button>
              {message ? <p role="status">{message}</p> : null}
            </div>,
            document.body,
          )
        : null}
      {renameOpen && typeof document !== "undefined" ? (
        <ProjectRenameDialog
          error={message}
          initialName={label}
          isSubmitting={busyAction === "rename"}
          onCancel={() => setRenameOpen(false)}
          onConfirm={renameProject}
        />
      ) : null}
      <KamiNovalConfirmDialog
        open={deleteOpen}
        title={`删除项目“${label}”？`}
        description="项目目录及其中的章节、档案、笔记与资料文件将被永久删除，此操作无法撤销。"
        confirmLabel={busyAction === "delete" ? "正在删除..." : "永久删除项目"}
        onCancel={() => {
          if (busyAction !== "delete") setDeleteOpen(false);
        }}
        onConfirm={() => {
          if (busyAction !== "delete") void deleteProject();
        }}
      />
    </>
  );
}
