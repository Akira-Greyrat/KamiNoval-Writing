"use client";

import { useEffect, useId, useRef, useState } from "react";

type CreateWritingStyleAction = (formData: FormData) => Promise<void> | void;

interface WritingStyleCreateDialogProps {
  action: CreateWritingStyleAction;
  projectId: string;
}

const inputClassName =
  "w-full rounded-[12px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

export function WritingStyleCreateDialog({ action, projectId }: WritingStyleCreateDialogProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => nameInputRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  return (
    <>
      <button type="button" className="kv-writing-style-create-trigger" onClick={() => setOpen(true)}>
        新建文风
      </button>

      {open ? (
        <div
          className="kv-project-create-modal"
          role="presentation"
        >
          <section
            aria-labelledby={titleId}
            aria-modal="true"
            className="kv-project-create-modal__panel kv-writing-style-create-dialog"
            role="dialog"
          >
            <div className="kv-project-create-modal__head">
              <div>
                <span>新建文风</span>
                <h2 id={titleId}>建立一份可复用的表达规则</h2>
                <p>先命名并描述文风；创建后可继续补充节奏、词汇、参考片段与规避项。</p>
              </div>
              <button
                type="button"
                className="kv-project-create-modal__close"
                aria-label="关闭新建文风弹窗"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            <form action={action} className="kv-project-create-modal__form">
              <input type="hidden" name="projectId" value={projectId} />
              <label>
                <span>文风名称</span>
                <input
                  ref={nameInputRef}
                  name="name"
                  type="text"
                  required
                  maxLength={80}
                  placeholder="例如：克制的都市悬疑"
                  className={inputClassName}
                />
              </label>
              <label>
                <span>一句话说明（可选）</span>
                <textarea
                  name="summary"
                  rows={3}
                  maxLength={320}
                  placeholder="例如：第三人称限知，短句推进，冷静克制，避免解释性抒情。"
                  className={inputClassName}
                />
              </label>
              <label>
                <span>标签（可选）</span>
                <input
                  name="tags"
                  type="text"
                  maxLength={180}
                  placeholder="例如：悬疑, 克制, 都市"
                  className={inputClassName}
                />
              </label>
              <div className="kv-project-create-modal__actions">
                <button type="button" onClick={() => setOpen(false)}>
                  取消
                </button>
                <button type="submit">创建并编辑</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
