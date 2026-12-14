"use client";

import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { choosePostActionNavigation } from "../../../../lib/post-action-navigation";

type WritingStyleAction = (formData: FormData) => Promise<{
  redirectTo: string;
}>;

interface WritingStyleActionFormProps {
  children: ReactNode;
  className?: string;
  deleteAction?: WritingStyleAction;
  saveAction: WritingStyleAction;
}

export function WritingStyleActionForm({
  children,
  className,
  deleteAction,
  saveAction,
}: WritingStyleActionFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const formData = new FormData(event.currentTarget);
    const action =
      deleteAction && formData.get("intent") === "delete"
        ? deleteAction
        : saveAction;

    try {
      const { redirectTo } = await action(formData);

      if (
        choosePostActionNavigation(document.documentElement.dataset.runtime) ===
        "document"
      ) {
        window.location.assign(redirectTo);
        return;
      }

      router.replace(redirectTo);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "保存文风失败，请重试。",
      );
    }
  }

  return (
    <form className={className} onSubmit={submit}>
      {children}
      {error ? (
        <p className="kv-entity-form__error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
