"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MouseEvent as ReactMouseEvent } from "react";

import { KamiNovalConfirmDialog } from "./kaminoval-confirm-dialog";

interface MenuPosition {
  x: number;
  y: number;
}

function WorkspaceRenameDialog({
  error,
  initialName,
  isSubmitting,
  onCancel,
  onConfirm,
}: {
  error?: string | null;
  initialName: string;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: (name: string) => void | Promise<void>;
}) {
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
            <span>全局工作区</span>
            <h2 id={titleId}>重命名工作区</h2>
            <p>工作区名称会显示在项目导航中，不会改变已归属项目。</p>
          </div>
          <button
            type="button"
            className="kv-project-create-modal__close"
            aria-label="关闭重命名工作区弹窗"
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
            <span>工作区名称</span>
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
          {error ? <p className="kv-project-rename-modal__error" role="alert">{error}</p> : null}
          <div className="kv-project-create-modal__actions">
            <button type="button" disabled={isSubmitting} onClick={onCancel}>取消</button>
            <button type="submit" disabled={isSubmitting || !name.trim() || name.trim() === initialName}>
              {isSubmitting ? "正在保存..." : "保存名称"}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

export function WorkspaceRootContextLink({
  active,
  expanded,
  href,
  name,
  onToggle,
  projectCount,
  projectsId,
  workspaceId,
  workspaces,
}: {
  active: boolean;
  expanded: boolean;
  href: string;
  name: string;
  onToggle: () => void;
  projectCount: number;
  projectsId: string;
  workspaceId: string;
  workspaces: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [migrationTargetWorkspaceId, setMigrationTargetWorkspaceId] = useState<string | null>(null);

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

  async function copyName() {
    try {
      await navigator.clipboard.writeText(name);
      setMessage("已复制工作区名称。");
    } catch {
      setMessage("复制工作区名称失败。");
    }
  }

  async function renameWorkspace(nextName: string) {
    if (!nextName || nextName === name) {
      setRenameOpen(false);
      return;
    }

    try {
      setIsRenaming(true);
      const response = await fetch("/api/workspace", {
        body: JSON.stringify({ id: workspaceId, name: nextName }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "工作区重命名失败。");
      }

      setMenuPosition(null);
      setRenameOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "工作区重命名失败。");
    } finally {
      setIsRenaming(false);
    }
  }

  async function activateWorkspace() {
    setMenuPosition(null);
    try {
      const response = await fetch("/api/workspace", {
        body: JSON.stringify({ activeWorkspaceId: workspaceId }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      if (!response.ok) throw new Error("切换工作区失败。");
      router.replace(href);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "切换工作区失败。");
    }
  }

  async function openWorkspaceDirectory() {
    setMenuPosition(null);

    try {
      const desktop = window.kamiDesktop;

      if (!desktop) {
        throw new Error("请在 KamiNoval 桌面端中打开工作区目录。");
      }

      await desktop.openWorkspaceDirectory(workspaceId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "打开工作区目录失败。");
    }
  }

  async function deleteWorkspace() {
    try {
      const params = new URLSearchParams({ workspaceId });
      const response = await fetch(`/api/workspace?${params.toString()}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "删除工作区失败。");
      }
      setMenuPosition(null);
      setDeleteOpen(false);
      router.push("/projects");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除工作区失败。");
    }
  }

  async function migrateProjects(targetWorkspaceId: string) {
    try {
      const response = await fetch("/api/workspace", {
        body: JSON.stringify({ sourceWorkspaceId: workspaceId, targetWorkspaceId }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "迁移项目失败。");
      }
      setMigrationTargetWorkspaceId(null);
      router.push("/projects");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "迁移项目失败。");
    }
  }

  return (
    <>
      <div className={active ? "kv-kun-writing-sidebar__workspace-root kv-kun-writing-sidebar__workspace-root--active" : "kv-kun-writing-sidebar__workspace-root"}>
        <button
          type="button"
          className="kv-kun-writing-sidebar__workspace-toggle"
          aria-controls={projectsId}
          aria-expanded={expanded}
          aria-label={`${expanded ? "收起" : "展开"}${name} 下的项目`}
          onClick={onToggle}
        >
          <span aria-hidden="true">▾</span>
        </button>
        <Link
          href={href}
          className="kv-kun-writing-sidebar__workspace-root-link"
          aria-current={active ? "page" : undefined}
          data-kv-context-menu-trigger="true"
          onContextMenu={openMenu}
          onClick={(event) => {
            event.preventDefault();
            void activateWorkspace();
          }}
        >
          <strong>{name}</strong>
          <em aria-hidden="true">↻</em>
        </Link>
      </div>

      {menuPosition && typeof document !== "undefined"
        ? createPortal(
            <div ref={menuRef} className="kv-workspace-context-menu" style={{ left: menuPosition.x, top: menuPosition.y }} role="menu" aria-label={`${name} 操作`}>
              <button type="button" role="menuitem" onClick={() => void openWorkspaceDirectory()}>
                <span aria-hidden="true">↵</span><span>打开工作区目录</span>
              </button>
              <div className="kv-workspace-context-menu__separator" role="separator" />
              <button type="button" role="menuitem" onClick={() => void copyName()}>
                <span aria-hidden="true">⧉</span><span>复制名称</span>
              </button>
              <button type="button" role="menuitem" onClick={() => { setMessage(null); setMenuPosition(null); setRenameOpen(true); }}>
                <span aria-hidden="true">✎</span><span>重命名</span>
              </button>
              {workspaces.length > 1 ? (
                <>
                  <div className="kv-workspace-context-menu__separator" role="separator" />
                  {projectCount > 0 ? (
                    workspaces.filter((workspace) => workspace.id !== workspaceId).map((workspace) => (
                      <button key={workspace.id} type="button" role="menuitem" onClick={() => { setMenuPosition(null); setMigrationTargetWorkspaceId(workspace.id); }}>
                        <span aria-hidden="true">⇢</span><span>{`迁移 ${projectCount} 个项目至 ${workspace.name}`}</span>
                      </button>
                    ))
                  ) : null}
                  <button type="button" role="menuitem" className="kv-workspace-context-menu__danger" onClick={() => { setMenuPosition(null); setDeleteOpen(true); }}>
                    <span aria-hidden="true">×</span><span>从应用中移除工作区</span>
                  </button>
                </>
              ) : null}
              {message ? <p role="status">{message}</p> : null}
            </div>,
            document.body,
          )
        : null}

      {renameOpen && typeof document !== "undefined" ? (
        <WorkspaceRenameDialog
          error={message}
          initialName={name}
          isSubmitting={isRenaming}
          onCancel={() => setRenameOpen(false)}
          onConfirm={renameWorkspace}
        />
      ) : null}
      <KamiNovalConfirmDialog
        open={deleteOpen}
        title="从应用中移除工作区"
        description={`“${name}”将不再显示在 KamiNoval 中；该工作区文件夹及其中 ${projectCount} 个项目文件均会保留，不会删除或迁移。`}
        confirmLabel="确认移除"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void deleteWorkspace()}
      />
      <KamiNovalConfirmDialog
        open={migrationTargetWorkspaceId !== null}
        title="迁移工作区项目"
        description={`将“${name}”中的 ${projectCount} 个项目移动到“${workspaces.find((workspace) => workspace.id === migrationTargetWorkspaceId)?.name ?? "目标工作区"}”对应的文件夹。工作区本身会保留。`}
        confirmLabel="确认迁移"
        onCancel={() => setMigrationTargetWorkspaceId(null)}
        onConfirm={() => migrationTargetWorkspaceId && void migrateProjects(migrationTargetWorkspaceId)}
      />
    </>
  );
}
