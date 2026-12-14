"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { SectionLabel } from "@kaminoval/ui";

import { Button } from "@/components/ui/button";
import { TagsInputNoEdit } from "@/components/ui/tags-input-no-edit";

type SaveGenreTagsAction = (formData: FormData) => Promise<{
  content?: string;
  error?: string;
}>;

type ProjectGenreTagsEditorProps = {
  initialTags: string[];
  options: readonly string[];
  projectId: string;
  saveGenreTagsAction: SaveGenreTagsAction;
};

function normalizeTag(value: string) {
  return value.trim().replace(/\s+/gu, " ").slice(0, 24);
}

function uniqueTags(tags: readonly string[]) {
  return Array.from(
    new Set(tags.map(normalizeTag).filter(Boolean)),
  );
}

/**
 * A focused edit surface for project genres. This must stay outside the
 * plot-tree workspace so the planner's navigation and inspector are never
 * rendered behind the tag controls.
 */
export function ProjectGenreTagsEditor({
  initialTags,
  options,
  projectId,
  saveGenreTagsAction,
}: ProjectGenreTagsEditorProps) {
  const router = useRouter();
  const [tags, setTags] = useState(() => uniqueTags(initialTags));
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const choices = uniqueTags([...options, ...tags]);

  function updateTags(nextTags: string[]) {
    setTags(uniqueTags(nextTags));
    setMessage("");
  }

  function toggleTag(tag: string) {
    updateTags(
      tags.includes(tag)
        ? tags.filter((item) => item !== tag)
        : [...tags, tag],
    );
  }

  function save() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("genreTags", tags.join("、"));
      const result = await saveGenreTagsAction(formData);

      if (result.error) {
        setMessage(result.error);
        return;
      }

      setMessage(result.content ?? "作品标签已保存。");
      router.push(`/projects/${encodeURIComponent(projectId)}`);
      router.refresh();
    });
  }

  return (
    <section
      className="kv-project-genre-tags-editor"
      aria-labelledby="project-genre-tags-title"
    >
      <SectionLabel>起步建议</SectionLabel>
      <h2 id="project-genre-tags-title">修改作品标签</h2>
      <p>
        标签会影响后续起步建议、剧情推荐与自动加载的题材观察点，不会改写已确认的大纲或正文。
      </p>

      <section aria-labelledby="project-genre-tags-options-title">
        <h3 id="project-genre-tags-options-title">题材标签</h3>
        <div
          className="kv-project-genre-tags-editor__options"
          aria-label="小说类别候选"
        >
          {choices.map((tag) => {
            const selected = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={selected}
                className={selected ? "is-selected" : ""}
                disabled={pending}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </section>

      <label className="kv-project-genre-tags-editor__selected">
        <span>已选类别</span>
        <TagsInputNoEdit tags={tags} onChange={updateTags} disabled={pending} />
        <small>可多选；输入后按回车添加自定义标签。</small>
      </label>

      {message ? <p role="status">{message}</p> : null}

      <div className="kv-project-genre-tags-editor__actions">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => router.push(`/projects/${encodeURIComponent(projectId)}`)}
        >
          返回项目总览
        </Button>
        <Button type="button" disabled={pending} onClick={save}>
          {pending ? "正在保存" : "保存作品标签"}
        </Button>
      </div>
    </section>
  );
}
