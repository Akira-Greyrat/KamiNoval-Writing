"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";

export function WorkspaceCreateButton() {
  const router = useRouter();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [directoryPath, setDirectoryPath] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  async function createWorkspace() {
    const normalized = name.trim();
    if (!normalized) return;
    try {
      setBusy(true);
      setError(null);
      const response = await fetch("/api/workspace", {
        body: JSON.stringify({ name: normalized, directoryPath }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "创建工作区失败。");
      }
      setOpen(false);
      setName("");
      setDirectoryPath("");
      router.push("/projects");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "创建工作区失败。");
    } finally {
      setBusy(false);
    }
  }

  async function chooseDirectory() {
    if (!window.kamiDesktop) {
      setError("请选择桌面端运行 KamiNoval 后再创建独立工作区。");
      return;
    }
    const selected = await window.kamiDesktop.pickDirectory({
      defaultPath: directoryPath || undefined,
      title: "选择工作区文件夹",
    });
    if (selected) {
      setDirectoryPath(selected);
      setError(null);
    }
  }

  return (
    <>
      <button type="button" aria-label="新建工作区" onClick={() => setOpen(true)}>+</button>
      {open && typeof document !== "undefined" ? createPortal(
        <div className="kv-project-create-modal kv-project-rename-modal" role="presentation">
          <section className="kv-project-create-modal__panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="kv-project-create-modal__head">
              <div><span>全局工作区</span><h2 id={titleId}>新建工作区</h2><p>选择一个独立文件夹；该文件夹内会创建 projects 目录保存此工作区的项目。</p></div>
              <button type="button" className="kv-project-create-modal__close" aria-label="关闭新建工作区弹窗" disabled={busy} onClick={() => setOpen(false)}>×</button>
            </div>
            <form className="kv-project-create-modal__form" onSubmit={(event) => { event.preventDefault(); void createWorkspace(); }}>
              <label><span>工作区名称</span><input ref={inputRef} value={name} onChange={(event) => setName(event.target.value)} maxLength={96} required placeholder="例如：长篇小说计划" className="w-full rounded-[14px] border border-stone-300/80 bg-white/80 px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500" /></label>
              <label><span>工作区文件夹</span><div className="flex gap-2"><input readOnly value={directoryPath} placeholder="选择一个本地文件夹" className="min-w-0 flex-1 rounded-[14px] border border-stone-300/80 bg-white/80 px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400" /><button type="button" onClick={() => void chooseDirectory()}>选择文件夹</button></div></label>
              {error ? <p className="kv-project-rename-modal__error" role="alert">{error}</p> : null}
              <div className="kv-project-create-modal__actions"><button type="button" disabled={busy} onClick={() => setOpen(false)}>取消</button><button type="submit" disabled={busy || !name.trim() || !directoryPath}>{busy ? "正在创建..." : "创建工作区"}</button></div>
            </form>
          </section>
        </div>, document.body) : null}
    </>
  );
}
