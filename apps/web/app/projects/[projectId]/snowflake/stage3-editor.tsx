"use client";

import { useMemo, useState, useTransition } from "react";

import type { Stage3CharacterSummary } from "@kaminoval/domain";

interface Stage3EditorProps {
  projectId: string;
  initialSummaries: Stage3CharacterSummary[];
  generateAction: () => Promise<{
    summaries: Stage3CharacterSummary[];
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    summaries: Stage3CharacterSummary[];
    error?: string;
    saved?: boolean;
  }>;
  importAction: (formData: FormData) => Promise<{
    summaries: Stage3CharacterSummary[];
    error?: string;
    importedCount?: number;
  }>;
}

function createEmptyStage3Summary(): Stage3CharacterSummary {
  return {
    id: `stage3_local_${Math.random().toString(36).slice(2, 10)}`,
    name: "",
    role: "",
    motivation: "",
    conflict: "",
    summary: "",
  };
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const successButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/20 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";

export function Stage3Editor(props: Stage3EditorProps) {
  const { projectId, initialSummaries, generateAction, saveAction, importAction } = props;
  const [summaries, setSummaries] = useState<Stage3CharacterSummary[]>(initialSummaries);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGenerating, startGenerating] = useTransition();
  const [isSaving, startSaving] = useTransition();
  const [isImporting, startImporting] = useTransition();

  const selectableCount = useMemo(
    () => summaries.filter((entry) => !entry.linkedCharacterId).length,
    [summaries],
  );

  function updateSummary(id: string, key: keyof Stage3CharacterSummary, value: string) {
    setSummaries((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, [key]: value } : entry)),
    );
  }

  function removeSummary(id: string) {
    setSummaries((current) => current.filter((entry) => entry.id !== id));
    setSelectedIds((current) => current.filter((entryId) => entryId !== id));
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((entryId) => entryId !== id) : [...current, id],
    );
  }

  function buildFormData() {
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("summaries", JSON.stringify(summaries));
    formData.set("selectedIds", JSON.stringify(selectedIds));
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

      setSummaries(result.summaries);
      setSelectedIds([]);
      setMessage("\u5df2\u751f\u6210\u65b0\u7684\u7b2c 3 \u9636\u6bb5\u89d2\u8272\u6458\u8981\u3002");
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

      setSummaries(result.summaries);
      setMessage("\u7b2c 3 \u9636\u6bb5\u5df2\u4fdd\u5b58\u3002");
    });
  }

  function handleImport() {
    setMessage("");
    setErrorMessage("");

    startImporting(async () => {
      const result = await importAction(buildFormData());

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      setSummaries(result.summaries);
      setSelectedIds([]);
      setMessage(
        result.importedCount
          ? `\u5df2\u5bfc\u5165 ${result.importedCount} \u4e2a\u89d2\u8272\u3002`
          : "\u6ca1\u6709\u65b0\u7684\u89d2\u8272\u88ab\u5bfc\u5165\u3002",
      );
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
          {isGenerating ? "\u751f\u6210\u4e2d..." : "\u751f\u6210\u89d2\u8272\u6458\u8981"}
        </button>
        <button
          type="button"
          onClick={() => setSummaries((current) => [...current, createEmptyStage3Summary()])}
          className={quietButtonClassName}
        >
          {"\u6dfb\u52a0\u7a7a\u767d\u89d2\u8272"}
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className={primaryButtonClassName}
        >
          {isSaving ? "\u4fdd\u5b58\u4e2d..." : "\u4fdd\u5b58\u7b2c 3 \u9636\u6bb5"}
        </button>
        <button
          type="button"
          onClick={handleImport}
          disabled={isImporting || selectedIds.length === 0}
          className={successButtonClassName}
        >
          {isImporting ? "\u5bfc\u5165\u4e2d..." : "\u5bfc\u5165\u6240\u9009"}
        </button>
      </div>

      <p className="text-sm leading-6 text-slate-300">
        {
          "\u4ece\u7b2c 1\u30012 \u9636\u6bb5\u751f\u6210 3-5 \u4e2a\u89d2\u8272\u6458\u8981\uff0c\u4fee\u6539\u540e\u518d\u628a\u5408\u9002\u7684\u5bfc\u5165\u4e3a\u6b63\u5f0f\u89d2\u8272\u3002"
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

      <div className="text-xs uppercase tracking-[0.24em] text-slate-500">
        {`${summaries.length} \u6761\u6458\u8981 \u00b7 ${selectedIds.length} \u6761\u5df2\u9009 \u00b7 ${selectableCount} \u6761\u672a\u5bfc\u5165`}
      </div>

      <div className="space-y-4">
        {summaries.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-slate-700 bg-slate-950/40 p-5 text-sm leading-6 text-slate-400">
            {
              "\u8fd8\u6ca1\u6709\u7b2c 3 \u9636\u6bb5\u89d2\u8272\u6458\u8981\u3002\u5148\u751f\u6210\u4e00\u6279\uff0c\u6216\u624b\u52a8\u8865\u4e00\u6761\u3002"
            }
          </div>
        ) : null}

        {summaries.map((entry, index) => (
          <div
            key={entry.id}
            className="rounded-[24px] border border-slate-700/70 bg-slate-950/45 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.18)] transition hover:border-amber-300/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(entry.id)}
                  disabled={Boolean(entry.linkedCharacterId)}
                  onChange={() => toggleSelected(entry.id)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-950"
                />
                <p className="text-xs uppercase tracking-[0.28em] text-slate-500">
                  {`\u89d2\u8272 ${index + 1}`}
                </p>
                {entry.linkedCharacterId ? (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-100">
                    {"\u5df2\u5bfc\u5165"}
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => removeSummary(entry.id)}
                className="inline-flex rounded-[14px] border border-slate-700 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-100"
              >
                {"\u5220\u9664"}
              </button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u59d3\u540d"}</span>
                <input
                  value={entry.name}
                  onChange={(event) => updateSummary(entry.id, "name", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">
                  {"\u89d2\u8272\u5b9a\u4f4d"}
                </span>
                <input
                  value={entry.role}
                  onChange={(event) => updateSummary(entry.id, "role", event.target.value)}
                  className={inputClassName}
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u52a8\u673a"}</span>
                <textarea
                  rows={3}
                  value={entry.motivation}
                  onChange={(event) =>
                    updateSummary(entry.id, "motivation", event.target.value)
                  }
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u51b2\u7a81"}</span>
                <textarea
                  rows={3}
                  value={entry.conflict}
                  onChange={(event) => updateSummary(entry.id, "conflict", event.target.value)}
                  className={inputClassName}
                />
              </label>
            </div>

            <label className="mt-4 block">
              <span className="mb-2 block text-sm text-slate-300">{"\u6458\u8981"}</span>
              <textarea
                rows={4}
                value={entry.summary}
                onChange={(event) => updateSummary(entry.id, "summary", event.target.value)}
                className={inputClassName}
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
}
