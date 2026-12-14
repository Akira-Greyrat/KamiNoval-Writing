"use client";

import { useMemo, useState, useTransition } from "react";

import type { CharacterDetail } from "@kaminoval/domain";
import { WorkbenchMotion } from "@kaminoval/ui";

interface Stage5EditorProps {
  projectId: string;
  initialCards: CharacterDetail[];
  generateAllAction: () => Promise<{
    cards: CharacterDetail[];
    error?: string;
  }>;
  regenerateOneAction: (formData: FormData) => Promise<{
    card?: CharacterDetail;
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    cards: CharacterDetail[];
    error?: string;
    saved?: boolean;
  }>;
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/30 px-4 py-3 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-full bg-amber-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[18px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";
const summaryPanelClassName =
  "rounded-[26px] border border-slate-700/70 bg-[radial-gradient(circle_at_top,rgba(251,191,36,0.12),transparent_45%),rgba(2,6,23,0.78)] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.22)]";
const statPillClassName =
  "rounded-full border border-slate-700/80 bg-slate-950/55 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300";

export function Stage5Editor(props: Stage5EditorProps) {
  const { projectId, initialCards, generateAllAction, regenerateOneAction, saveAction } = props;
  const [cards, setCards] = useState<CharacterDetail[]>(initialCards);
  const [activeCardId, setActiveCardId] = useState<string>(initialCards[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGeneratingAll, startGeneratingAll] = useTransition();
  const [isRegeneratingOne, startRegeneratingOne] = useTransition();
  const [isSaving, startSaving] = useTransition();

  const activeCard = useMemo(
    () => cards.find((entry) => entry.id === activeCardId) ?? cards[0] ?? null,
    [cards, activeCardId],
  );
  const linkedCount = useMemo(() => cards.filter((entry) => entry.linkedCharacterId).length, [cards]);

  function updateActiveCard(key: keyof CharacterDetail, value: string) {
    if (!activeCard) {
      return;
    }

    setCards((current) =>
      current.map((entry) => (entry.id === activeCard.id ? { ...entry, [key]: value } : entry)),
    );
  }

  function buildFormData() {
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("cards", JSON.stringify(cards));
    formData.set("activeCardId", activeCard?.id ?? "");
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

      setCards(result.cards);
      setActiveCardId(result.cards[0]?.id ?? "");
      setMessage("已生成第 5 阶段角色卡。");
    });
  }

  function handleRegenerateCurrent() {
    if (!activeCard) {
      return;
    }

    setMessage("");
    setErrorMessage("");

    startRegeneratingOne(async () => {
      const result = await regenerateOneAction(buildFormData());

      if (result.error || !result.card) {
        setErrorMessage(result.error ?? "重新生成角色卡失败。");
        return;
      }

      setCards((current) =>
        current.map((entry) => (entry.id === result.card?.id ? result.card : entry)),
      );
      setMessage(`已重新生成 ${result.card.name || "当前"} 角色卡。`);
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

      setCards(result.cards);
      setActiveCardId((current) =>
        result.cards.some((entry) => entry.id === current) ? current : result.cards[0]?.id ?? "",
      );
      setMessage("第 5 阶段已保存，并同步到正式角色。");
    });
  }

  return (
    <div className="mt-6 space-y-5">
      <WorkbenchMotion kind="panel" className={summaryPanelClassName}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.28em] text-amber-300/90">
              第 5 阶段 · 角色锻造
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              把第 3 阶段的角色摘要继续深化成角色卡，再回写到正式角色档案。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className={statPillClassName}>{cards.length} 张卡片</span>
            <span className={statPillClassName}>{linkedCount} 个已同步</span>
            <span className={statPillClassName}>{activeCard?.name?.trim() || "未选中卡片"}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={isGeneratingAll}
            className={quietButtonClassName}
          >
            {isGeneratingAll ? "生成中..." : "生成全部角色卡"}
          </button>
          <button
            type="button"
            onClick={handleRegenerateCurrent}
            disabled={isRegeneratingOne || !activeCard}
            className={quietButtonClassName}
          >
            {isRegeneratingOne ? "重生成中..." : "重生成当前卡片"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={primaryButtonClassName}
          >
            {isSaving ? "保存中..." : "保存第 5 阶段"}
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

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 p-5 text-sm leading-6 text-slate-400">
          还没有第 5 阶段角色卡。先从第 3 阶段生成首批角色卡，再继续编辑。
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-3">
            {cards.map((entry, index) => (
              <WorkbenchMotion key={entry.id} kind="card">
                <button
                  type="button"
                  onClick={() => setActiveCardId(entry.id)}
                  className={`w-full rounded-[22px] border p-4 text-left transition ${
                    activeCard?.id === entry.id
                      ? "border-amber-300 bg-amber-300/10 shadow-[0_18px_40px_rgba(251,191,36,0.10)]"
                      : "border-slate-700/70 bg-slate-950/45 hover:border-amber-300/20"
                  }`}
                >
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-500">
                    卡片 {index + 1}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-100">
                    {entry.name || "新角色"}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    {entry.role || "还没有角色定位。"}
                  </p>
                </button>
              </WorkbenchMotion>
            ))}
          </aside>

          {activeCard ? (
            <WorkbenchMotion
              as="section"
              kind="panel"
              className="rounded-[24px] border border-slate-700/70 bg-slate-950/45 p-5 shadow-[0_18px_50px_rgba(0,0,0,0.18)]"
            >
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs uppercase tracking-[0.28em] text-amber-300">当前卡片</p>
                {activeCard.linkedCharacterId ? (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-100">
                    已连接正式角色
                  </span>
                ) : null}
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">姓名</span>
                  <input
                    value={activeCard.name}
                    onChange={(event) => updateActiveCard("name", event.target.value)}
                    className={inputClassName}
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">角色定位</span>
                  <input
                    value={activeCard.role}
                    onChange={(event) => updateActiveCard("role", event.target.value)}
                    className={inputClassName}
                  />
                </label>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">动机</span>
                  <textarea
                    rows={4}
                    value={activeCard.motivation}
                    onChange={(event) => updateActiveCard("motivation", event.target.value)}
                    className={inputClassName}
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">冲突</span>
                  <textarea
                    rows={4}
                    value={activeCard.conflict}
                    onChange={(event) => updateActiveCard("conflict", event.target.value)}
                    className={inputClassName}
                  />
                </label>
              </div>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">背景</span>
                <textarea
                  rows={5}
                  value={activeCard.backstory}
                  onChange={(event) => updateActiveCard("backstory", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">角色弧光</span>
                <textarea
                  rows={4}
                  value={activeCard.arc}
                  onChange={(event) => updateActiveCard("arc", event.target.value)}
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
