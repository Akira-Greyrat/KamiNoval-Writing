"use client";

import { useMemo, useState, useTransition } from "react";

import type { Stage6SynopsisSection } from "@kaminoval/domain";
import { WorkbenchMotion } from "@kaminoval/ui";

interface Stage6EditorProps {
  initialSections: Stage6SynopsisSection[];
  generateAllAction: () => Promise<{
    sections: Stage6SynopsisSection[];
    error?: string;
  }>;
  regenerateOneAction: (formData: FormData) => Promise<{
    section?: Stage6SynopsisSection;
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    sections: Stage6SynopsisSection[];
    error?: string;
    saved?: boolean;
  }>;
}

function normalizeSection(section: Stage6SynopsisSection): Stage6SynopsisSection {
  return {
    ...section,
    title: section.title.trim(),
    summary: section.summary.trim(),
    beats: section.beats.map((beat) => beat.trim()).filter((beat) => beat.length > 0),
    outcome: section.outcome.trim(),
  };
}

function toEditableBeats(beats: string[]) {
  return Array.from({ length: 4 }, (_, index) => beats[index] ?? "");
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/30 px-4 py-3 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-full bg-amber-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[18px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";
const summaryPanelClassName =
  "rounded-[26px] border border-slate-700/70 bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.14),transparent_45%),rgba(2,6,23,0.78)] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.22)]";
const statPillClassName =
  "rounded-full border border-slate-700/80 bg-slate-950/55 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300";

export function Stage6Editor(props: Stage6EditorProps) {
  const { initialSections, generateAllAction, regenerateOneAction, saveAction } = props;
  const [sections, setSections] = useState<Stage6SynopsisSection[]>(
    initialSections.map(normalizeSection),
  );
  const [activeSectionId, setActiveSectionId] = useState<string>(initialSections[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGeneratingAll, startGeneratingAll] = useTransition();
  const [isRegeneratingOne, startRegeneratingOne] = useTransition();
  const [isSaving, startSaving] = useTransition();

  const activeSection = useMemo(
    () => sections.find((entry) => entry.id === activeSectionId) ?? sections[0] ?? null,
    [sections, activeSectionId],
  );
  const totalBeats = useMemo(
    () => sections.reduce((sum, entry) => sum + entry.beats.filter((beat) => beat.trim()).length, 0),
    [sections],
  );

  function updateActiveSection(
    key: keyof Pick<Stage6SynopsisSection, "title" | "summary" | "outcome">,
    value: string,
  ) {
    if (!activeSection) {
      return;
    }

    setSections((current) =>
      current.map((entry) => (entry.id === activeSection.id ? { ...entry, [key]: value } : entry)),
    );
  }

  function updateActiveBeat(index: number, value: string) {
    if (!activeSection) {
      return;
    }

    setSections((current) =>
      current.map((entry) => {
        if (entry.id !== activeSection.id) {
          return entry;
        }

        const nextBeats = toEditableBeats(entry.beats);
        nextBeats[index] = value;
        return { ...entry, beats: nextBeats };
      }),
    );
  }

  function buildFormData() {
    const formData = new FormData();
    const normalizedSections = sections.map(normalizeSection);
    formData.set("sections", JSON.stringify(normalizedSections));
    formData.set("activeSectionId", activeSection?.id ?? "");
    return formData;
  }

  function handleGenerateAll() {
    setMessage("");
    setErrorMessage("");

    startGeneratingAll(async () => {
      const result = await generateAllAction();

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      const nextSections = result.sections.map(normalizeSection);
      setSections(nextSections);
      setActiveSectionId(nextSections[0]?.id ?? "");
      setMessage("已生成第 6 阶段分段概要。");
    });
  }

  function handleRegenerateCurrent() {
    if (!activeSection) {
      return;
    }

    setMessage("");
    setErrorMessage("");

    startRegeneratingOne(async () => {
      const result = await regenerateOneAction(buildFormData());

      if (result.error || !result.section) {
        setErrorMessage(result.error ?? "重新生成概要分段失败。");
        return;
      }

      const nextSection = normalizeSection(result.section);
      setSections((current) =>
        current.map((entry) => (entry.id === nextSection.id ? nextSection : entry)),
      );
      setMessage(`已重新生成 ${nextSection.title || "当前"} 分段。`);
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

      const nextSections = result.sections.map(normalizeSection);
      setSections(nextSections);
      setActiveSectionId((current) =>
        nextSections.some((entry) => entry.id === current) ? current : nextSections[0]?.id ?? "",
      );
      setMessage("第 6 阶段已保存，并同步到叙事概要。");
    });
  }

  return (
    <div className="mt-6 space-y-5">
      <WorkbenchMotion kind="panel" className={summaryPanelClassName}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.28em] text-sky-300/90">
              第 6 阶段 · 概要织机
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              把第 4 阶段段落扩展成可编辑的分段概要，再回写到正式叙事概要结构。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className={statPillClassName}>{sections.length} 个分段</span>
            <span className={statPillClassName}>{totalBeats} 条节拍</span>
            <span className={statPillClassName}>
              {activeSection?.title?.trim() || "未选中分段"}
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={isGeneratingAll}
            className={quietButtonClassName}
          >
            {isGeneratingAll ? "生成中..." : "生成全部分段"}
          </button>
          <button
            type="button"
            onClick={handleRegenerateCurrent}
            disabled={isRegeneratingOne || !activeSection}
            className={quietButtonClassName}
          >
            {isRegeneratingOne ? "重生成中..." : "重生成当前分段"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={primaryButtonClassName}
          >
            {isSaving ? "保存中..." : "保存第 6 阶段"}
          </button>
        </div>
      </WorkbenchMotion>

      {message ? (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-6 text-emerald-100">
          {message}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm leading-6 text-rose-100">
          {errorMessage}
        </div>
      ) : null}

      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 p-5 text-sm leading-6 text-slate-400">
          还没有第 6 阶段分段概要。先完成第 4 阶段扩写段落，再生成首批分段。
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-3">
            {sections.map((entry, index) => (
              <WorkbenchMotion key={entry.id} kind="card">
                <button
                  type="button"
                  onClick={() => setActiveSectionId(entry.id)}
                  className={`w-full rounded-[22px] border p-4 text-left transition ${
                    activeSection?.id === entry.id
                      ? "border-amber-300 bg-amber-300/10 shadow-[0_18px_40px_rgba(56,189,248,0.12)]"
                      : "border-slate-700/70 bg-slate-950/45 hover:border-amber-300/20"
                  }`}
                >
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-500">
                    分段 {index + 1}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-100">
                    {entry.title || "未命名概要分段"}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    {entry.summary || "还没有概要摘要。"}
                  </p>
                </button>
              </WorkbenchMotion>
            ))}
          </aside>

          {activeSection ? (
            <WorkbenchMotion
              as="section"
              kind="panel"
              className="rounded-[24px] border border-slate-700/70 bg-slate-950/45 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.18)]"
            >
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs uppercase tracking-[0.28em] text-amber-300">当前分段</p>
                <span className="rounded-full border border-slate-700 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300">
                  {activeSection.characterIds.length} 个关联角色
                </span>
              </div>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">标题</span>
                <input
                  value={activeSection.title}
                  onChange={(event) => updateActiveSection("title", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">摘要</span>
                <textarea
                  rows={5}
                  value={activeSection.summary}
                  onChange={(event) => updateActiveSection("summary", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {toEditableBeats(activeSection.beats).map((beat, index) => (
                  <label key={`${activeSection.id}-beat-${index}`} className="block">
                    <span className="mb-2 block text-sm text-slate-300">节拍 {index + 1}</span>
                    <textarea
                      rows={4}
                      value={beat}
                      onChange={(event) => updateActiveBeat(index, event.target.value)}
                      className={inputClassName}
                    />
                  </label>
                ))}
              </div>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">结果</span>
                <textarea
                  rows={4}
                  value={activeSection.outcome}
                  onChange={(event) => updateActiveSection("outcome", event.target.value)}
                  className={inputClassName}
                />
              </label>
            </WorkbenchMotion>
          ) : null}
        </div>
      )}
    </div>
  );
}
