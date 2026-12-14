"use client";

import { Cross1Icon } from "@radix-ui/react-icons";
import { useState } from "react";

interface TagsInputNoEditProps {
  disabled?: boolean;
  onChange: (tags: string[]) => void;
  tags: string[];
}

function normalizeTag(value: string) {
  return value.trim().replace(/\s+/gu, " ").slice(0, 24);
}

/** Compact token input modelled after the ui-layouts tags-input-no-edit pattern. */
export function TagsInputNoEdit({ disabled = false, onChange, tags }: TagsInputNoEditProps) {
  const [draft, setDraft] = useState("");

  function commit(value = draft) {
    const tag = normalizeTag(value);
    if (tag && !tags.some((item) => item.localeCompare(tag, "zh-CN", { sensitivity: "accent" }) === 0)) {
      onChange([...tags, tag]);
    }
    setDraft("");
  }

  return (
    <div className="kv-tags-input" onClick={(event) => (event.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}>
      {tags.map((tag) => (
        <span className="kv-tags-input__tag" key={tag}>
          {tag}
          <button type="button" disabled={disabled} aria-label={`删除标签：${tag}`} onClick={(event) => {
            event.stopPropagation();
            onChange(tags.filter((item) => item !== tag));
          }}>
            <Cross1Icon aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        aria-label="添加标签"
        disabled={disabled}
        value={draft}
        onBlur={() => commit()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            commit();
          }
          if (event.key === "Backspace" && !draft && tags.length) onChange(tags.slice(0, -1));
        }}
        placeholder={tags.length ? "继续添加" : "输入后按回车添加标签"}
      />
    </div>
  );
}
