"use client";

import { useEffect, useRef, useState } from "react";

interface WritingGenerationSettingsProps {
  activeModel: string;
  activeProvider: string;
  autoUpdateProject: boolean;
  chapterWordCountMaximum: number;
  chapterWordCountMinimum: number;
  maxTokens: number;
  temperature: number;
}

interface GenerationSettingsDraft {
  autoUpdateProject: boolean;
  chapterWordCountMaximum: string;
  chapterWordCountMinimum: string;
}

const inputClassName =
  "w-full rounded-[7px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

export function WritingGenerationSettings({
  activeModel,
  activeProvider,
  autoUpdateProject,
  chapterWordCountMaximum,
  chapterWordCountMinimum,
  maxTokens,
  temperature,
}: WritingGenerationSettingsProps) {
  const [draft, setDraft] = useState<GenerationSettingsDraft>({
    autoUpdateProject,
    chapterWordCountMaximum: String(chapterWordCountMaximum),
    chapterWordCountMinimum: String(chapterWordCountMinimum),
  });
  const [status, setStatus] = useState<"error" | "idle" | "saving" | "saved">("idle");
  const initialRender = useRef(true);

  useEffect(() => {
    if (initialRender.current) {
      initialRender.current = false;
      return;
    }

    setStatus("saving");
    const timer = window.setTimeout(() => {
      void fetch("/api/settings/ai", {
        body: JSON.stringify({
          activeModel,
          activeProvider,
          autoUpdateProject: draft.autoUpdateProject,
          chapterWordCountMaximum: draft.chapterWordCountMaximum,
          chapterWordCountMinimum: draft.chapterWordCountMinimum,
          // Keep provider-level generation safeguards stable. These advanced
          // values are intentionally not exposed in the writing settings UI.
          maxTokens,
          temperature,
        }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as { error?: string } | null;
            throw new Error(payload?.error ?? "保存写作设置失败。");
          }

          setStatus("saved");
        })
        .catch(() => setStatus("error"));
    }, 450);

    return () => window.clearTimeout(timer);
  }, [activeModel, activeProvider, draft, maxTokens, temperature]);

  function updateField(
    field: Exclude<keyof GenerationSettingsDraft, "autoUpdateProject">,
    value: string,
  ) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  return (
    <section className="kv-settings-card">
      <h2>生成参数</h2>
      <div className="kv-settings-card__body">
        <div className="kv-settings-row">
          <div>
            <strong>自动更新项目内容</strong>
            <p>
              开启后，AI 助手仅在识别到完整正文或通过校验的结构化更新时，自动写入章节、场景与档案；普通对话不会改动项目。
            </p>
          </div>
          <div className="kv-settings-row__control">
            <button
              aria-checked={draft.autoUpdateProject}
              aria-label="自动更新项目内容"
              className={`kv-settings-switch${draft.autoUpdateProject ? " kv-settings-switch--on" : ""}`}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  autoUpdateProject: !current.autoUpdateProject,
                }))
              }
              role="switch"
              type="button"
            >
              <span />
            </button>
          </div>
        </div>
        <div className="kv-settings-row kv-settings-word-count-range">
          <div>
            <strong>每章字数范围</strong>
            <p>整章生成时，AI 会按剧情信息量与场景复杂度在此范围内决定篇幅，不会为了凑字数填充内容。</p>
          </div>
          <div className="kv-settings-row__control">
            <div className="kv-settings-word-count-range__inputs">
              <label>
                <input
                  aria-label="最小字数"
                  className={inputClassName}
                  max="30000"
                  min="500"
                  step="100"
                  type="number"
                  value={draft.chapterWordCountMinimum}
                  onChange={(event) => updateField("chapterWordCountMinimum", event.currentTarget.value)}
                />
              </label>
              <span aria-hidden="true">至</span>
              <label>
                <input
                  aria-label="最大字数"
                  className={inputClassName}
                  max="30000"
                  min="500"
                  step="100"
                  type="number"
                  value={draft.chapterWordCountMaximum}
                  onChange={(event) => updateField("chapterWordCountMaximum", event.currentTarget.value)}
                />
              </label>
            </div>
          </div>
        </div>
        <p className={`kv-settings-auto-save kv-settings-auto-save--${status}`}>
          {status === "saving"
            ? "正在自动保存…"
            : status === "saved"
              ? "已自动保存"
              : status === "error"
                ? "自动保存失败，请调整后重试。"
                : "修改后自动保存"}
        </p>
      </div>
    </section>
  );
}
