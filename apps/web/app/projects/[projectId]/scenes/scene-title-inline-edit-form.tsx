"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";

export const SCENE_TITLE_RENAMED_EVENT = "kv-scene-title:renamed";

export function SceneTitleInlineEditForm({
  chapterId,
  projectId,
  sceneId,
  title,
}: {
  chapterId?: string | null;
  projectId: string;
  sceneId: string;
  title: string;
}) {
  const [editing, setEditing] = useState(false);
  const [titleValue, setTitleValue] = useState(title);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTitleValue(title);
  }, [title]);

  useEffect(() => {
    if (!editing) {
      return;
    }

    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function confirmTitle(formData: FormData) {
    const nextTitle = String(formData.get("title") ?? "").trim() || "未命名草稿";

    startTransition(() => {
      setError("");
      void fetch(
        `/api/projects/${encodeURIComponent(projectId)}/scenes/${encodeURIComponent(sceneId)}/title`,
        {
          body: JSON.stringify({
            chapterId: chapterId ?? "",
            title: nextTitle,
          }),
          headers: {
            "Content-Type": "application/json",
          },
          method: "PUT",
        },
      )
        .then(async (response) => {
          const payload = (await response.json().catch(() => ({}))) as {
            error?: string;
            title?: string;
          };

          if (!response.ok || payload.error) {
            throw new Error(payload.error || "标题保存失败");
          }

          const savedTitle = payload.title?.trim() || nextTitle;
          setTitleValue(savedTitle);
          setEditing(false);
          window.dispatchEvent(
            new CustomEvent(SCENE_TITLE_RENAMED_EVENT, {
              detail: {
                sceneId,
                title: savedTitle,
              },
            }),
          );
        })
        .catch((saveError) => {
          setError(saveError instanceof Error ? saveError.message : "标题保存失败");
        });
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    confirmTitle(new FormData(event.currentTarget));
  }

  if (!editing) {
    return (
      <div className="kv-title-inline-edit kv-title-inline-edit--idle">
        <h1 className="workbench-shell__title">{titleValue}</h1>
        <button
          type="button"
          className="kv-title-inline-edit__icon"
          aria-label="修改标题"
          title="修改标题"
          onClick={() => setEditing(true)}
        >
          ✎
        </button>
      </div>
    );
  }

  return (
    <form className="kv-title-inline-edit kv-title-inline-edit--active" onSubmit={handleSubmit}>
      <input
        ref={inputRef}
        name="title"
        defaultValue={titleValue}
        aria-label="章节标题"
        aria-invalid={error ? true : undefined}
        disabled={isPending}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setEditing(false);
          }
        }}
      />
      <button
        type="submit"
        className="kv-title-inline-edit__icon kv-title-inline-edit__icon--confirm"
        aria-label="确认标题"
        title="确认标题"
        disabled={isPending}
      >
        ✓
      </button>
      {error ? <span className="kv-title-inline-edit__error">{error}</span> : null}
    </form>
  );
}
