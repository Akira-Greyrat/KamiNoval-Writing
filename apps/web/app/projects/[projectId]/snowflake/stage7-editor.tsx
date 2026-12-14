"use client";

import { useMemo, useState, useTransition } from "react";

import type { Stage7SceneCard } from "@kaminoval/domain";
import { WorkbenchMotion } from "@kaminoval/ui";

interface Stage7EditorProps {
  initialCards: Stage7SceneCard[];
  generateAllAction: () => Promise<{
    cards: Stage7SceneCard[];
    error?: string;
  }>;
  regenerateOneAction: (formData: FormData) => Promise<{
    card?: Stage7SceneCard;
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    cards: Stage7SceneCard[];
    error?: string;
    saved?: boolean;
  }>;
  finishCycleAction?: (formData: FormData) => Promise<{
    cards: Stage7SceneCard[];
    error?: string;
    reset?: boolean;
    saved?: boolean;
  }>;
}

function normalizeCard(card: Stage7SceneCard): Stage7SceneCard {
  return {
    ...card,
    title: card.title.trim(),
    summary: card.summary.trim(),
    conflict: card.conflict.trim(),
    outcome: card.outcome.trim(),
  };
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/30 px-4 py-3 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-full bg-amber-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[18px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";
const summaryPanelClassName =
  "rounded-[26px] border border-slate-700/70 bg-[radial-gradient(circle_at_top,rgba(244,114,182,0.12),transparent_45%),rgba(2,6,23,0.78)] p-5 shadow-[0_22px_60px_rgba(0,0,0,0.22)]";
const statPillClassName =
  "rounded-full border border-slate-700/80 bg-slate-950/55 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300";

export function Stage7Editor(props: Stage7EditorProps) {
  const { initialCards, finishCycleAction, generateAllAction, regenerateOneAction, saveAction } = props;
  const [cards, setCards] = useState<Stage7SceneCard[]>(initialCards.map(normalizeCard));
  const [activeCardId, setActiveCardId] = useState<string>(initialCards[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGeneratingAll, startGeneratingAll] = useTransition();
  const [isRegeneratingOne, startRegeneratingOne] = useTransition();
  const [isSaving, startSaving] = useTransition();
  const [isFinishing, startFinishing] = useTransition();

  const activeCard = useMemo(
    () => cards.find((entry) => entry.id === activeCardId) ?? cards[0] ?? null,
    [cards, activeCardId],
  );
  const linkedCharacterCount = useMemo(
    () => cards.reduce((sum, entry) => sum + entry.characterIds.length, 0),
    [cards],
  );

  function updateActiveCard(
    key: keyof Pick<Stage7SceneCard, "title" | "summary" | "conflict" | "outcome">,
    value: string,
  ) {
    if (!activeCard) {
      return;
    }

    setCards((current) =>
      current.map((entry) => (entry.id === activeCard.id ? { ...entry, [key]: value } : entry)),
    );
  }

  function buildFormData() {
    const formData = new FormData();
    const normalizedCards = cards.map(normalizeCard);
    formData.set("cards", JSON.stringify(normalizedCards));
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

      const nextCards = result.cards.map(normalizeCard);
      setCards(nextCards);
      setActiveCardId(nextCards[0]?.id ?? "");
      setMessage("已生成第 7 阶段场景卡。");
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
        setErrorMessage(result.error ?? "重新生成场景卡失败。");
        return;
      }

      const nextCard = normalizeCard(result.card);
      setCards((current) =>
        current.map((entry) => (entry.id === nextCard.id ? nextCard : entry)),
      );
      setMessage(`已重新生成 ${nextCard.title || "当前"} 场景卡。`);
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

      const nextCards = result.cards.map(normalizeCard);
      setCards(nextCards);
      setActiveCardId((current) =>
        nextCards.some((entry) => entry.id === current) ? current : nextCards[0]?.id ?? "",
      );
      setMessage("第 7 阶段已保存，并同步到正式场景骨架。");
    });
  }

  function handleFinishCycle() {
    if (!finishCycleAction) {
      return;
    }

    setMessage("");
    setErrorMessage("");

    startFinishing(async () => {
      const result = await finishCycleAction(buildFormData());

      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      setCards([]);
      setActiveCardId("");
      setMessage("本轮雪花步骤已结束，已开启新的第 1 阶段。");
    });
  }

  return (
    <div className="mt-6 space-y-5">
      <WorkbenchMotion kind="panel" className={summaryPanelClassName}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.28em] text-pink-300/90">
              第 7 阶段 · 场景晶格
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              把第 6 阶段的分段概要拆成轻量场景卡，确认后再同步回正式场景骨架。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className={statPillClassName}>{cards.length} 张场景卡</span>
            <span className={statPillClassName}>{linkedCharacterCount} 条角色关联</span>
            <span className={statPillClassName}>{activeCard?.title?.trim() || "未选中场景"}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={isGeneratingAll}
            className={quietButtonClassName}
          >
            {isGeneratingAll ? "生成中..." : "生成全部场景"}
          </button>
          <button
            type="button"
            onClick={handleRegenerateCurrent}
            disabled={isRegeneratingOne || !activeCard}
            className={quietButtonClassName}
          >
            {isRegeneratingOne ? "重生成中..." : "重生成当前场景"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isFinishing}
            className={primaryButtonClassName}
          >
            {isSaving ? "保存中..." : "保存第 7 阶段"}
          </button>
          {finishCycleAction ? (
            <button
              type="button"
              onClick={handleFinishCycle}
              disabled={isFinishing}
              className={quietButtonClassName}
            >
              {isFinishing ? "结束中..." : "结束本轮并开启新雪花步骤"}
            </button>
          ) : null}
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
          还没有第 7 阶段场景卡。先完成第 6 阶段分段概要，再生成首批场景卡。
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
                      ? "border-amber-300 bg-amber-300/10 shadow-[0_18px_40px_rgba(244,114,182,0.12)]"
                      : "border-slate-700/70 bg-slate-950/45 hover:border-amber-300/20"
                  }`}
                >
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-500">
                    场景 {index + 1}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-100">
                    {entry.title || "新场景卡"}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    {entry.summary || "还没有场景摘要。"}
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
                <p className="text-xs uppercase tracking-[0.28em] text-amber-300">当前场景</p>
                <span className="rounded-full border border-slate-700 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300">
                  {activeCard.characterIds.length} 个关联角色
                </span>
              </div>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">标题</span>
                <input
                  value={activeCard.title}
                  onChange={(event) => updateActiveCard("title", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">摘要</span>
                <textarea
                  rows={5}
                  value={activeCard.summary}
                  onChange={(event) => updateActiveCard("summary", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">冲突</span>
                <textarea
                  rows={4}
                  value={activeCard.conflict}
                  onChange={(event) => updateActiveCard("conflict", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label className="mt-4 block">
                <span className="mb-2 block text-sm text-slate-300">结果</span>
                <textarea
                  rows={4}
                  value={activeCard.outcome}
                  onChange={(event) => updateActiveCard("outcome", event.target.value)}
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
