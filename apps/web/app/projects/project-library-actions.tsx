"use client";

import Link from "next/link";
import { DotsHorizontalIcon } from "@radix-ui/react-icons";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

import { KamiNovalConfirmDialog } from "../kaminoval-confirm-dialog";

type ProjectStatus = "idea" | "outlining" | "drafting" | "revising" | "completed";

interface ProjectLibraryActionsProps {
  description: string;
  genre: string;
  name: string;
  projectId: string;
  status: ProjectStatus;
}

const inputClassName =
  "w-full rounded-[10px] border border-stone-300/90 bg-white px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500";

export function ProjectLibraryActions({
  description,
  genre,
  name,
  projectId,
  status,
}: ProjectLibraryActionsProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState<"delete" | "save" | null>(null);
  const titleId = useId();
  const projectHref = `/projects/${projectId}`;
  const deleteDescription = error && deleteOpen
    ? `${error} 请重试，或稍后再次操作。`
    : "项目内的章节、档案、笔记与资料将被永久删除，此操作无法撤销。";

  useEffect(() => {
    const closeMenu = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, []);

  async function saveProject(formData: FormData) {
    try {
      setPending("save");
      setError(null);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        body: JSON.stringify({
          description: String(formData.get("description") ?? ""),
          genre: String(formData.get("genre") ?? ""),
          name: String(formData.get("name") ?? ""),
          status: String(formData.get("status") ?? ""),
        }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "保存项目资料失败。");
      setEditOpen(false);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存项目资料失败。");
    } finally {
      setPending(null);
    }
  }

  async function deleteProject() {
    try {
      setPending("delete");
      setError(null);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "删除项目失败。");
      setDeleteOpen(false);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除项目失败。");
    } finally {
      setPending(null);
    }
  }

  function openProject(event: React.MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    // In the desktop WebView, a client-side Link transition can occasionally
    // remain pending after returning to the project library, until an
    // unrelated state update (for example collapsing the sidebar). Opening a
    // project is a clear navigation boundary, so use browser navigation here
    // and never leave the user's click pending.
    event.preventDefault();
    window.location.assign(projectHref);
  }

  return (
    <div className="kv-project-library-row__actions">
      <Link
        href={projectHref}
        className="kv-project-library-row__open kv-desktop-action-fill kv-desktop-action-fill--light"
        onClick={openProject}
      >
        打开项目
      </Link>
      <div className="kv-project-library-row__menu" ref={menuRef}>
        <button
          type="button"
          className="kv-project-library-row__more kv-desktop-action-fill kv-desktop-action-fill--light"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`更多操作：${name}`}
          onClick={() => setMenuOpen((current) => !current)}
        >
          <DotsHorizontalIcon />
        </button>
        {menuOpen ? (
          <div className="kv-project-library-row__menu-popover" role="menu">
            <button type="button" role="menuitem" onClick={() => { setError(null); setMenuOpen(false); setEditOpen(true); }}>
              编辑项目信息
            </button>
            <button type="button" role="menuitem" className="is-danger" onClick={() => { setError(null); setMenuOpen(false); setDeleteOpen(true); }}>
              删除项目
            </button>
          </div>
        ) : null}
      </div>

      {editOpen && typeof document !== "undefined" ? createPortal(
        <div className="kv-project-create-modal" role="presentation">
          <section className="kv-project-create-modal__panel" aria-labelledby={titleId} aria-modal="true" role="dialog">
            <div className="kv-project-create-modal__head">
              <div>
                <span>项目设置</span>
                <h2 id={titleId}>编辑项目信息</h2>
                <p>修改后的名称、题材与简介会同步到项目内各个工作区。</p>
              </div>
              <button type="button" className="kv-project-create-modal__close" aria-label="关闭编辑项目弹窗" onClick={() => setEditOpen(false)}>×</button>
            </div>
            <form className="kv-project-create-modal__form" action={saveProject}>
              <label><span>项目名称</span><input className={inputClassName} name="name" defaultValue={name} maxLength={96} required /></label>
              <label><span>题材</span><input className={inputClassName} name="genre" defaultValue={genre} maxLength={120} /></label>
              <label><span>简介</span><textarea className={inputClassName} name="description" defaultValue={description} maxLength={5000} rows={5} /></label>
              <label><span>状态</span><select className={inputClassName} name="status" defaultValue={status}><option value="idea">构思中</option><option value="outlining">结构搭建中</option><option value="drafting">正文创作中</option><option value="revising">修订中</option><option value="completed">已完成</option></select></label>
              {error ? <p className="kv-project-rename-modal__error" role="alert">{error}</p> : null}
              <div className="kv-project-create-modal__actions"><button type="button" onClick={() => setEditOpen(false)}>取消</button><button type="submit" disabled={pending === "save"}>{pending === "save" ? "保存中..." : "保存修改"}</button></div>
            </form>
          </section>
        </div>,
        document.body,
      ) : null}

      <KamiNovalConfirmDialog
        open={deleteOpen}
        title={`删除项目“${name}”？`}
        description={deleteDescription}
        confirmLabel={pending === "delete" ? "正在删除..." : "删除项目"}
        onCancel={() => pending !== "delete" && setDeleteOpen(false)}
        onConfirm={() => pending !== "delete" && void deleteProject()}
      />
    </div>
  );
}
