"use client";

import { useState } from "react";

import { TagsInputNoEdit } from "@/components/ui/tags-input-no-edit";

interface CharacterTagsEditorProps {
  formId: string;
  initialTags: string[];
}

/** User-facing role labels; radar flavor tags remain a separate structured field. */
export function CharacterTagsEditor({
  formId,
  initialTags,
}: CharacterTagsEditorProps) {
  const [tags, setTags] = useState(initialTags);

  return (
    <div className="kv-character-tags-editor kv-entity-form__wide">
      <span>角色标签</span>
      <TagsInputNoEdit tags={tags} onChange={setTags} />
      <input
        type="hidden"
        name="tagsJson"
        form={formId}
        value={JSON.stringify(tags)}
      />
      <small>例如：主角、调查者、反派。回车添加，点击标签后的叉号删除。</small>
    </div>
  );
}
