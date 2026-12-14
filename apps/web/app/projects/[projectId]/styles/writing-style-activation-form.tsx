"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { choosePostActionNavigation } from "../../../../lib/post-action-navigation";
import { nextActiveWritingStyleId } from "../../../../lib/writing-style-activation";

type WritingStyleActivationAction = (formData: FormData) => Promise<{
  redirectTo: string;
}>;

export function WritingStyleActivationForm({
  activateAction,
  className,
  clearAction,
  initialActiveWritingStyleId,
  projectId,
  styleId,
}: {
  activateAction: WritingStyleActivationAction;
  className: string;
  clearAction: WritingStyleActivationAction;
  initialActiveWritingStyleId?: string;
  projectId: string;
  styleId: string;
}) {
  const router = useRouter();
  const [activeWritingStyleId, setActiveWritingStyleId] = useState(
    initialActiveWritingStyleId,
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const isActive = activeWritingStyleId === styleId;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError("");
    setPending(true);
    try {
      const result = await (isActive ? clearAction : activateAction)(
        new FormData(event.currentTarget),
      );
      const nextId = nextActiveWritingStyleId(activeWritingStyleId, styleId);
      setActiveWritingStyleId(nextId);

      window.requestAnimationFrame(() => {
        if (
          choosePostActionNavigation(
            document.documentElement.dataset.runtime,
          ) === "document"
        ) {
          window.location.assign(result.redirectTo);
          return;
        }

        router.replace(result.redirectTo);
        router.refresh();
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "设置当前文风失败，请重试。");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="styleId" value={styleId} />
      <button type="submit" className={className} disabled={pending}>
        {pending
          ? isActive
            ? "正在停用…"
            : "正在设为当前文风…"
          : isActive
            ? "停用当前文风"
            : "设为当前文风"}
      </button>
      <p aria-live="polite" className="sr-only">
        {pending
          ? isActive
            ? "正在停用当前文风。"
            : "正在设为当前文风。"
          : error}
      </p>
      {error ? <p className="kv-entity-form__error" role="alert">{error}</p> : null}
    </form>
  );
}
