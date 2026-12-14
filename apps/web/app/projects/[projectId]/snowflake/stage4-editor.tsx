"use client";

import { useState, useTransition } from "react";

import type { Stage4ExpandedParagraph } from "@kaminoval/domain";

interface Stage4EditorProps {
  projectId: string;
  initialParagraphs: Stage4ExpandedParagraph[];
  generateAction: () => Promise<{
    paragraphs: Stage4ExpandedParagraph[];
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    paragraphs: Stage4ExpandedParagraph[];
    error?: string;
    saved?: boolean;
  }>;
}

function createEmptyStage4Paragraph(): Stage4ExpandedParagraph {
  return {
    id: `stage4_local_${Math.random().toString(36).slice(2, 10)}`,
    title: "",
    content: "",
    coreConflict: "",
    outcome: "",
  };
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";

export function Stage4Editor(props: Stage4EditorProps) {
  const { projectId, initialParagraphs, generateAction, saveAction } = props;
  const [paragraphs, setParagraphs] = useState<Stage4ExpandedParagraph[]>(initialParagraphs);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGenerating, startGenerating] = useTransition();
  const [isSaving, startSaving] = useTransition();

  function updateParagraph(id: string, key: keyof Stage4ExpandedParagraph, value: string) {
    setParagraphs((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, [key]: value } : entry)),
    );
  }

  function removeParagraph(id: string) {
    setParagraphs((current) => current.filter((entry) => entry.id !== id));
  }

  function buildFormData() {
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("paragraphs", JSON.stringify(paragraphs));
    return formData;
  }

  function handleGenerate() {
    setMessage("");
    setErrorMessage("");

    startGenerating(async () => {
      const result = await generateAction();

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      setParagraphs(result.paragraphs);
      setMessage("\u5df2\u751f\u6210\u65b0\u7684\u7b2c 4 \u9636\u6bb5\u6269\u5199\u6bb5\u843d\u3002");
    });
  }

  function handleSave() {
    setMessage("");
    setErrorMessage("");

    startSaving(async () => {
      const result = await saveAction(buildFormData());

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      setParagraphs(result.paragraphs);
      setMessage("\u7b2c 4 \u9636\u6bb5\u5df2\u4fdd\u5b58\u3002");
    });
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className={quietButtonClassName}
        >
          {isGenerating ? "\u751f\u6210\u4e2d..." : "\u751f\u6210\u6269\u5199\u6bb5\u843d"}
        </button>
        <button
          type="button"
          onClick={() => setParagraphs((current) => [...current, createEmptyStage4Paragraph()])}
          className={quietButtonClassName}
        >
          {"\u6dfb\u52a0\u7a7a\u767d\u6bb5\u843d"}
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className={primaryButtonClassName}
        >
          {isSaving ? "\u4fdd\u5b58\u4e2d..." : "\u4fdd\u5b58\u7b2c 4 \u9636\u6bb5"}
        </button>
      </div>

      <p className="text-sm leading-6 text-slate-300">
        {
          "\u628a\u7b2c 2 \u9636\u6bb5\u7684\u6545\u4e8b\u6269\u5c55\u6210 3-5 \u4e2a\u7ed3\u6784\u5316\u6bb5\u843d\uff0c\u518d\u7ee7\u7eed\u6253\u78e8\u540e\u7eed\u6982\u8981\u4e0e\u573a\u666f\u89c4\u5212\u3002"
        }
      </p>

      {message ? (
        <div className="rounded-[20px] border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-6 text-emerald-100">
          {message}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-[20px] border border-rose-500/40 bg-rose-500/10 p-4 text-sm leading-6 text-rose-100">
          {errorMessage}
        </div>
      ) : null}

      <div className="space-y-4">
        {paragraphs.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-slate-700 bg-slate-950/40 p-5 text-sm leading-6 text-slate-400">
            {
              "\u8fd8\u6ca1\u6709\u7b2c 4 \u9636\u6bb5\u6269\u5199\u6bb5\u843d\u3002\u5148\u751f\u6210\u4e00\u6279\uff0c\u6216\u624b\u52a8\u8865\u4e00\u6761\u3002"
            }
          </div>
        ) : null}

        {paragraphs.map((entry, index) => (
          <div
            key={entry.id}
            className="rounded-[24px] border border-slate-700/70 bg-slate-950/45 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.18)] transition hover:border-amber-300/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.28em] text-slate-500">
                {`\u6bb5\u843d ${index + 1}`}
              </p>

              <button
                type="button"
                onClick={() => removeParagraph(entry.id)}
                className="inline-flex rounded-[14px] border border-slate-700 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-100"
              >
                {"\u5220\u9664"}
              </button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u6807\u9898"}</span>
                <input
                  value={entry.title}
                  onChange={(event) => updateParagraph(entry.id, "title", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u7ed3\u679c"}</span>
                <input
                  value={entry.outcome}
                  onChange={(event) => updateParagraph(entry.id, "outcome", event.target.value)}
                  className={inputClassName}
                />
              </label>
            </div>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm text-slate-300">{"\u5185\u5bb9"}</span>
              <textarea
                rows={5}
                value={entry.content}
                onChange={(event) => updateParagraph(entry.id, "content", event.target.value)}
                className={inputClassName}
              />
            </label>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm text-slate-300">
                {"\u6838\u5fc3\u51b2\u7a81"}
              </span>
              <textarea
                rows={3}
                value={entry.coreConflict}
                onChange={(event) =>
                  updateParagraph(entry.id, "coreConflict", event.target.value)
                }
                className={inputClassName}
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}
