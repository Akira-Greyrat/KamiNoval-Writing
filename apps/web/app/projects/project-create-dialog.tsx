"use client";

import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { choosePostActionNavigation } from "../../lib/post-action-navigation";
import { createSubmissionLock } from "../../lib/submission-lock";

type CreateProjectAction = (
  formData: FormData,
) => Promise<{ redirectTo: string }>;

interface ProjectCreateDialogProps {
  action: CreateProjectAction;
  workspaceName?: string;
}

const inputClassName =
  "w-full rounded-[14px] border border-stone-300/80 bg-white/80 px-3 py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500";

export function ProjectCreateDialog({ action, workspaceName = "kami_workspace" }: ProjectCreateDialogProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submissionLock = useRef(createSubmissionLock());
  const router = useRouter();
  const titleId = useId();

  function closeDialog() {
    if (pending) return;
    setError("");
    setOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!submissionLock.current.acquire()) return;

    setError("");
    setPending(true);
    try {
      const { redirectTo } = await action(new FormData(event.currentTarget));

      if (
        choosePostActionNavigation(document.documentElement.dataset.runtime) ===
        "document"
      ) {
        window.location.assign(redirectTo);
        return;
      }

      router.replace(redirectTo);
    } catch (cause) {
      submissionLock.current.release();
      setPending(false);
      setError(
        cause instanceof Error ? cause.message : "创建项目失败，请重试。",
      );
    }
  }

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === "#create-project") {
        setOpen(true);
      }
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  return (
    <>
      <button
        id="create-project"
        type="button"
        className="kv-project-create-trigger kv-desktop-action-fill kv-desktop-action-fill--light"
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">+</span>
        <span>新建项目</span>
      </button>

      {open ? (
        <div
          className="kv-project-create-modal"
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
                <span>新建项目</span>
                <h2 id={titleId}>创建新的故事工作区</h2>
                <p>项目将创建在「{workspaceName}」中，之后可以在项目内继续补全设定。</p>
              </div>
              <button
                type="button"
                className="kv-project-create-modal__close"
                aria-label="关闭新建项目弹窗"
                disabled={pending}
                onClick={closeDialog}
              >
                ×
              </button>
            </div>

            <form
              aria-busy={pending}
              className="kv-project-create-modal__form"
              onSubmit={submit}
            >
              <label>
                <span>项目名称</span>
                <input
                  disabled={pending}
                  name="name"
                  type="text"
                  placeholder="我的下一部长篇"
                  className={inputClassName}
                />
              </label>

              <label>
                <span>题材</span>
                <input
                  disabled={pending}
                  name="genre"
                  type="text"
                  placeholder="蒸汽朋克 / 悬疑 / 史诗奇幻"
                  className={inputClassName}
                />
              </label>

              <label>
                <span>描述</span>
                <textarea
                  disabled={pending}
                  name="description"
                  rows={5}
                  placeholder="用一小段话先把这个项目的核心设定钉住。"
                  className={inputClassName}
                />
              </label>

              <div className="kv-project-create-modal__actions">
                <button disabled={pending} type="button" onClick={closeDialog}>
                  取消
                </button>
                <button disabled={pending} type="submit">
                  {pending ? "正在创建…" : "创建项目"}
                </button>
              </div>
              {error ? (
                <p className="kv-entity-form__error" role="alert">
                  {error}
                </p>
              ) : null}
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
