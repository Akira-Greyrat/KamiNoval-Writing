"use client";

import { useMemo, useState, useTransition } from "react";

import type {
  Character,
  DialogueCandidate,
  DialoguePlan,
  DialoguePlanNode,
} from "@kaminoval/domain";
import { WorkbenchMotion } from "@kaminoval/ui";
import {
  buildDialoguePlanFormData,
  cloneDialoguePlan,
  createEmptyDialoguePlanNode,
} from "../../../../lib/dialogue-plan-form";

interface FormalSceneDialoguePlannerProps {
  projectId: string;
  sceneId: string;
  initialPlan?: DialoguePlan;
  initialCandidates: DialogueCandidate[];
  characters: Character[];
  generateAction: (formData: FormData) => Promise<{
    candidate?: DialogueCandidate;
    error?: string;
  }>;
  applyAction: (formData: FormData) => Promise<{
    plan?: DialoguePlan;
    error?: string;
  }>;
  saveAction: (formData: FormData) => Promise<{
    plan?: DialoguePlan;
    error?: string;
  }>;
  deleteAction: (formData: FormData) => Promise<{
    candidateId?: string;
    error?: string;
  }>;
}

type DialogueNodeField = Exclude<keyof DialoguePlanNode, "id">;

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:opacity-50";
const inputClassName =
  "w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";
const summaryPanelClassName =
  "rounded-[24px] border border-slate-700/70 bg-[radial-gradient(circle_at_top,rgba(192,132,252,0.14),transparent_45%),rgba(15,23,42,0.72)] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.2)]";
const panelClassName =
  "rounded-[22px] border border-slate-700/70 bg-slate-950/45 p-4 shadow-[0_18px_45px_rgba(0,0,0,0.18)]";
const statPillClassName =
  "rounded-full border border-slate-700/80 bg-slate-950/55 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300";

function createActionFormData(projectId: string, sceneId: string, candidateId?: string) {
  const formData = new FormData();
  formData.set("projectId", projectId);
  formData.set("sceneId", sceneId);

  if (candidateId) {
    formData.set("candidateId", candidateId);
  }

  return formData;
}

function candidateLabel(candidate: DialogueCandidate, index: number) {
  const createdAt = new Date(candidate.createdAt);
  const dateLabel = Number.isNaN(createdAt.getTime())
    ? candidate.createdAt
    : createdAt.toLocaleString();

  return `\u65b9\u6848 ${index + 1} · ${candidate.provider} · ${dateLabel}`;
}

export function FormalSceneDialoguePlanner(props: FormalSceneDialoguePlannerProps) {
  const {
    projectId,
    sceneId,
    initialPlan,
    initialCandidates,
    characters,
    generateAction,
    applyAction,
    saveAction,
    deleteAction,
  } = props;
  const stage9Candidates = useMemo(
    () => initialCandidates.filter((candidate) => Boolean(candidate.plan)),
    [initialCandidates],
  );
  const [plan, setPlan] = useState<DialoguePlan | undefined>(() =>
    initialPlan ? cloneDialoguePlan(initialPlan) : undefined,
  );
  const [candidates, setCandidates] = useState<DialogueCandidate[]>(stage9Candidates);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | undefined>(
    stage9Candidates[0]?.id,
  );
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGenerating, startGenerating] = useTransition();
  const [isApplying, startApplying] = useTransition();
  const [isSaving, startSaving] = useTransition();
  const [isDeleting, startDeleting] = useTransition();

  const selectedCandidate = candidates.find(
    (candidate) => candidate.id === selectedCandidateId,
  );
  const charactersById = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters],
  );
  const nodeCount = plan?.nodes.length ?? 0;
  const noteCount = plan?.notes.length ?? 0;

  function clearStatus() {
    setMessage("");
    setErrorMessage("");
  }

  function updatePlanField(field: "objective" | "pacing", value: string) {
    setPlan((current) => (current ? { ...current, [field]: value } : current));
  }

  function updateNotes(value: string) {
    setPlan((current) =>
      current
        ? {
            ...current,
            notes: value
              .split("\n")
              .map((entry) => entry.trim())
              .filter(Boolean),
          }
        : current,
    );
  }

  function updateNode(nodeId: string, field: DialogueNodeField, value: string) {
    setPlan((current) =>
      current
        ? {
            ...current,
            nodes: current.nodes.map((node) =>
              node.id === nodeId ? { ...node, [field]: value } : node,
            ),
          }
        : current,
    );
  }

  function toggleNode(nodeId: string) {
    setExpandedNodeIds((current) =>
      current.includes(nodeId)
        ? current.filter((entry) => entry !== nodeId)
        : [...current, nodeId],
    );
  }

  function addNode() {
    const firstCharacterId = characters[0]?.id;

    if (!firstCharacterId) {
      return;
    }

    const node = createEmptyDialoguePlanNode(crypto.randomUUID(), firstCharacterId);
    setPlan((current) =>
      current ? { ...current, nodes: [...current.nodes, node] } : current,
    );
    setExpandedNodeIds((current) => [...current, node.id]);
  }

  function removeNode(nodeId: string) {
    setPlan((current) =>
      current
        ? { ...current, nodes: current.nodes.filter((node) => node.id !== nodeId) }
        : current,
    );
    setExpandedNodeIds((current) => current.filter((entry) => entry !== nodeId));
  }

  function moveNode(index: number, direction: -1 | 1) {
    setPlan((current) => {
      if (!current) {
        return current;
      }

      const target = index + direction;

      if (target < 0 || target >= current.nodes.length) {
        return current;
      }

      const nodes = current.nodes.map((node) => ({ ...node }));
      [nodes[index], nodes[target]] = [nodes[target]!, nodes[index]!];
      return { ...current, nodes };
    });
  }

  function handleGenerate() {
    clearStatus();
    startGenerating(async () => {
      const result = await generateAction(createActionFormData(projectId, sceneId));

      if (result.error || !result.candidate?.plan) {
        setErrorMessage(result.error ?? "\u5bf9\u8bdd\u65b9\u6848\u751f\u6210\u5931\u8d25\u3002");
        return;
      }

      setCandidates((current) => [...current, result.candidate!]);
      setSelectedCandidateId(result.candidate.id);
      setMessage("\u5bf9\u8bdd\u65b9\u6848\u5df2\u751f\u6210\uff0c\u8bf7\u5148\u5ba1\u6838\u518d\u5e94\u7528\u3002");
    });
  }

  function handleApply() {
    if (!selectedCandidate?.plan) {
      return;
    }

    clearStatus();
    startApplying(async () => {
      const result = await applyAction(
        createActionFormData(projectId, sceneId, selectedCandidate.id),
      );

      if (result.error || !result.plan) {
        setErrorMessage(result.error ?? "\u5e94\u7528\u5bf9\u8bdd\u65b9\u6848\u5931\u8d25\u3002");
        return;
      }

      setPlan(cloneDialoguePlan(result.plan));
      setExpandedNodeIds([]);
      setMessage("\u5df2\u5c06\u8be5\u65b9\u6848\u5e94\u7528\u4e3a\u5f53\u524d\u5bf9\u8bdd\u5927\u7eb2\u3002");
    });
  }

  function handleSave() {
    if (!plan) {
      return;
    }

    clearStatus();
    startSaving(async () => {
      const result = await saveAction(buildDialoguePlanFormData(projectId, sceneId, plan));

      if (result.error || !result.plan) {
        setErrorMessage(result.error ?? "\u4fdd\u5b58\u5bf9\u8bdd\u5927\u7eb2\u5931\u8d25\u3002");
        return;
      }

      setPlan(cloneDialoguePlan(result.plan));
      setMessage("\u5f53\u524d\u5bf9\u8bdd\u5927\u7eb2\u5df2\u4fdd\u5b58\u3002");
    });
  }

  function handleDeleteCandidate() {
    if (!selectedCandidate) {
      return;
    }

    clearStatus();
    startDeleting(async () => {
      const result = await deleteAction(
        createActionFormData(projectId, sceneId, selectedCandidate.id),
      );

      if (result.error || !result.candidateId) {
        setErrorMessage(result.error ?? "\u5220\u9664\u5bf9\u8bdd\u65b9\u6848\u5931\u8d25\u3002");
        return;
      }

      const remaining = candidates.filter((candidate) => candidate.id !== result.candidateId);
      setCandidates(remaining);
      setSelectedCandidateId(remaining[0]?.id);
      setMessage("\u5bf9\u8bdd\u65b9\u6848\u5df2\u5220\u9664\uff0c\u5f53\u524d\u5927\u7eb2\u4fdd\u6301\u4e0d\u53d8\u3002");
    });
  }

  return (
    <WorkbenchMotion
      as="section"
      kind="panel"
      aria-labelledby="stage-9-dialogue-title"
      className="rounded-[24px] border border-slate-700/70 bg-slate-900/55 p-4"
    >
      <WorkbenchMotion kind="panel" className={summaryPanelClassName}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p
              id="stage-9-dialogue-title"
              className="text-xs font-semibold uppercase tracking-[0.28em] text-violet-300/90"
            >
              {"\u7b2c 9 \u9636\u6bb5 · \u5bf9\u8bdd\u89c4\u5212"}
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              {"\u4e3a\u5f53\u524d\u573a\u666f\u751f\u6210\u7ed3\u6784\u5316\u5bf9\u8bdd\u65b9\u6848\uff0c\u5b89\u5168\u5bf9\u6bd4\u540e\uff0c\u518d\u5c06\u4f60\u771f\u6b63\u60f3\u8981\u7684\u7248\u672c\u5e94\u7528\u5230\u53ef\u7f16\u8f91\u5927\u7eb2\u3002"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className={statPillClassName}>{candidates.length} {"\u4e2a\u65b9\u6848"}</span>
            <span className={statPillClassName}>{nodeCount} {"\u4e2a\u8282\u70b9"}</span>
            <span className={statPillClassName}>{characters.length} {"\u4e2a\u53d1\u8a00\u89d2\u8272"}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating || characters.length === 0}
            className={quietButtonClassName}
          >
            {isGenerating ? "\u751f\u6210\u4e2d..." : "\u751f\u6210\u5bf9\u8bdd\u65b9\u6848"}
          </button>
          {plan ? (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || plan.nodes.length === 0}
              className={primaryButtonClassName}
            >
              {isSaving ? "\u4fdd\u5b58\u4e2d..." : "\u4fdd\u5b58\u5927\u7eb2"}
            </button>
          ) : null}
        </div>
      </WorkbenchMotion>

      {characters.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-700 px-4 py-3 text-sm text-slate-400">
          {"\u8bf7\u5148\u4e3a\u8fd9\u4e2a\u573a\u666f\u5173\u8054\u81f3\u5c11\u4e00\u4e2a\u6b63\u5f0f\u89d2\u8272\uff0c\u518d\u751f\u6210\u5bf9\u8bdd\u3002"}
        </p>
      ) : null}

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <WorkbenchMotion kind="panel" className={panelClassName}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">{"\u65b9\u6848\u5386\u53f2"}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-400">
                {"\u5148\u9884\u89c8\u751f\u6210\u7684\u5bf9\u8bdd\u7ed3\u6784\uff0c\u4e0d\u4f1a\u76f4\u63a5\u8986\u76d6\u5f53\u524d\u5927\u7eb2\u3002"}
              </p>
            </div>
            <span className="text-xs uppercase tracking-[0.18em] text-slate-500">
              {candidates.length} {"\u4e2a\u5df2\u4fdd\u5b58"}
            </span>
          </div>

          {candidates.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-slate-400">
              {"\u8fd8\u6ca1\u6709\u7b2c 9 \u9636\u6bb5\u7684\u5bf9\u8bdd\u65b9\u6848\u3002\u5148\u751f\u6210\u4e00\u4e2a\uff0c\u5c31\u53ef\u4ee5\u5728\u4e0d\u4fee\u6539\u5f53\u524d\u5927\u7eb2\u7684\u524d\u63d0\u4e0b\u8fdb\u884c\u6bd4\u8f83\u3002"}
            </p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2" aria-label="Dialogue candidates">
                {candidates.map((candidate, index) => (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => setSelectedCandidateId(candidate.id)}
                    aria-pressed={candidate.id === selectedCandidateId}
                    className={`rounded-full border px-3 py-2 text-left text-xs transition ${
                      candidate.id === selectedCandidateId
                        ? "border-amber-300/60 bg-amber-300/10 text-amber-100 shadow-[0_12px_28px_rgba(251,191,36,0.12)]"
                        : "border-slate-700 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {candidateLabel(candidate, index)}
                  </button>
                ))}
              </div>

              {selectedCandidate?.plan ? (
                <WorkbenchMotion
                  kind="card"
                  className="mt-4 rounded-[20px] border border-slate-700/70 bg-slate-950/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.24em] text-amber-300">
                        {"\u65b9\u6848\u9884\u89c8"}
                      </p>
                      <p className="mt-2 text-sm font-semibold text-slate-100">
                        {selectedCandidate.plan.objective}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-400">
                        {selectedCandidate.plan.pacing}
                      </p>
                    </div>
                    <span className={statPillClassName}>
                      {selectedCandidate.plan.nodes.length} {"\u53e5"}
                    </span>
                  </div>

                  <ol className="mt-4 space-y-3">
                    {selectedCandidate.plan.nodes.map((node, index) => (
                      <li
                        key={node.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/45 p-3"
                      >
                        <p className="text-xs uppercase tracking-[0.18em] text-amber-300">
                          {index + 1}. {charactersById.get(node.characterId)?.name || "\u672a\u77e5\u89d2\u8272"}
                        </p>
                        <p className="mt-2 text-sm text-slate-200">{node.intent}</p>
                        <p className="mt-2 text-sm italic text-slate-400">
                          {"“"}{node.exampleLine || "\u6682\u65e0\u793a\u4f8b\u53f0\u8bcd"}{"”"}
                        </p>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleApply}
                      disabled={isApplying}
                      className={primaryButtonClassName}
                    >
                      {isApplying ? "\u5e94\u7528\u4e2d..." : "\u5e94\u7528\u65b9\u6848"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteCandidate}
                      disabled={isDeleting}
                      className="inline-flex items-center justify-center rounded-full border border-rose-500/40 px-3 py-2 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      {isDeleting ? "\u5220\u9664\u4e2d..." : "\u5220\u9664\u65b9\u6848"}
                    </button>
                  </div>
                </WorkbenchMotion>
              ) : null}
            </>
          )}
        </WorkbenchMotion>

        <WorkbenchMotion kind="panel" className={panelClassName}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">{"\u5f53\u524d\u5927\u7eb2"}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-400">
                {"\u628a\u5df2\u786e\u8ba4\u7684\u5bf9\u8bdd\u7ed3\u6784\u4fdd\u6301\u4e3a\u53ef\u7f16\u8f91\u3001\u53ef\u91cd\u6392\u3001\u53ef\u7ee7\u7eed\u7ec6\u5316\u7684\u5de5\u4f5c\u7a3f\u3002"}
              </p>
            </div>
            {plan ? (
              <div className="flex flex-wrap gap-2">
                <span className={statPillClassName}>{nodeCount} {"\u4e2a\u8282\u70b9"}</span>
                <span className={statPillClassName}>{noteCount} {"\u6761\u5907\u6ce8"}</span>
                <button
                  type="button"
                  onClick={addNode}
                  disabled={characters.length === 0}
                  className={quietButtonClassName}
                >
                  {"\u6dfb\u52a0\u8282\u70b9"}
                </button>
              </div>
            ) : null}
          </div>

          {!plan ? (
            <p className="mt-4 text-sm leading-6 text-slate-400">
              {"\u8fd8\u6ca1\u6709\u5f53\u524d\u5927\u7eb2\u3002\u5148\u751f\u6210\u5bf9\u8bdd\u65b9\u6848\uff0c\u5ba1\u6838\u540e\u518d\u5c06\u4f60\u60f3\u8981\u7684\u7248\u672c\u5e94\u7528\u8fc7\u6765\u3002"}
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <label htmlFor="dialogue-plan-objective" className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u5bf9\u8bdd\u76ee\u6807"}</span>
                <textarea
                  id="dialogue-plan-objective"
                  rows={3}
                  value={plan.objective}
                  onChange={(event) => updatePlanField("objective", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <label htmlFor="dialogue-plan-pacing" className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u8282\u594f"}</span>
                <textarea
                  id="dialogue-plan-pacing"
                  rows={3}
                  value={plan.pacing}
                  onChange={(event) => updatePlanField("pacing", event.target.value)}
                  className={inputClassName}
                />
              </label>

              <ol className="space-y-3">
                {plan.nodes.map((node, index) => {
                  const isExpanded = expandedNodeIds.includes(node.id);
                  const contentId = `dialogue-node-${node.id}`;

                  return (
                    <WorkbenchMotion
                      as="li"
                      key={node.id}
                      kind="card"
                      className="rounded-[20px] border border-slate-700/70 bg-slate-950/35 p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-[0.18em] text-amber-300">
                            {index + 1}. {charactersById.get(node.characterId)?.name || "\u672a\u77e5\u89d2\u8272"}
                          </p>
                          <p className="mt-2 text-sm text-slate-200">
                            {node.intent || "\u8fd8\u6ca1\u6709\u5bf9\u8bdd\u610f\u56fe"}
                          </p>
                          <p className="mt-1 text-sm italic text-slate-500">
                            {node.exampleLine || "\u8fd8\u6ca1\u6709\u793a\u4f8b\u53f0\u8bcd"}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => moveNode(index, -1)}
                            disabled={index === 0}
                            aria-label={`Move dialogue node ${index + 1} up`}
                            className="rounded-full border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40"
                          >
                            {"\u4e0a\u79fb"}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveNode(index, 1)}
                            disabled={index === plan.nodes.length - 1}
                            aria-label={`Move dialogue node ${index + 1} down`}
                            className="rounded-full border border-slate-700 px-2 py-1 text-xs text-slate-300 disabled:opacity-40"
                          >
                            {"\u4e0b\u79fb"}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleNode(node.id)}
                            aria-expanded={isExpanded}
                            aria-controls={contentId}
                            className="rounded-full border border-slate-700 px-2 py-1 text-xs text-slate-200"
                          >
                            {isExpanded ? "\u6536\u8d77" : "\u7f16\u8f91"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeNode(node.id)}
                            aria-label={`Delete dialogue node ${index + 1}`}
                            className="rounded-full border border-rose-500/40 px-2 py-1 text-xs text-rose-200"
                          >
                            {"\u5220\u9664"}
                          </button>
                        </div>
                      </div>

                      {isExpanded ? (
                        <div id={contentId} className="mt-4 grid gap-4">
                          <label htmlFor={`${node.id}-speaker`} className="block">
                            <span className="mb-2 block text-sm text-slate-300">{"\u53d1\u8a00\u89d2\u8272"}</span>
                            <select
                              id={`${node.id}-speaker`}
                              value={node.characterId}
                              onChange={(event) =>
                                updateNode(node.id, "characterId", event.target.value)
                              }
                              className={inputClassName}
                            >
                              {characters.map((character) => (
                                <option key={character.id} value={character.id}>
                                  {character.name || "\u672a\u547d\u540d\u89d2\u8272"}
                                </option>
                              ))}
                            </select>
                          </label>

                          {(
                            [
                              ["intent", "\u610f\u56fe"],
                              ["subtext", "\u6f5c\u53f0\u8bcd"],
                              ["emotionalShift", "\u60c5\u7eea\u53d8\u5316"],
                              ["information", "\u5173\u952e\u4fe1\u606f"],
                              ["exampleLine", "\u793a\u4f8b\u53f0\u8bcd"],
                            ] as const
                          ).map(([field, label]) => (
                            <label key={field} htmlFor={`${node.id}-${field}`} className="block">
                              <span className="mb-2 block text-sm text-slate-300">{label}</span>
                              <textarea
                                id={`${node.id}-${field}`}
                                rows={field === "exampleLine" ? 2 : 3}
                                value={node[field]}
                                onChange={(event) =>
                                  updateNode(node.id, field, event.target.value)
                                }
                                className={inputClassName}
                              />
                            </label>
                          ))}
                        </div>
                      ) : null}
                    </WorkbenchMotion>
                  );
                })}
              </ol>

              {plan.nodes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-rose-500/40 px-4 py-3 text-sm text-rose-200">
                  {"\u81f3\u5c11\u9700\u8981\u4e00\u4e2a\u5bf9\u8bdd\u8282\u70b9\u624d\u80fd\u4fdd\u5b58\u3002"}
                </p>
              ) : null}

              <label htmlFor="dialogue-plan-notes" className="block">
                <span className="mb-2 block text-sm text-slate-300">{"\u89c4\u5212\u5907\u6ce8"}</span>
                <textarea
                  id="dialogue-plan-notes"
                  rows={3}
                  value={plan.notes.join("\n")}
                  onChange={(event) => updateNotes(event.target.value)}
                  className={inputClassName}
                />
              </label>
            </div>
          )}
        </WorkbenchMotion>
      </div>

      <div className="mt-4" aria-live="polite" aria-atomic="true">
        {message ? (
          <p
            role="status"
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-100"
          >
            {message}
          </p>
        ) : null}
        {errorMessage ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-100"
          >
            {errorMessage}
          </p>
        ) : null}
      </div>
    </WorkbenchMotion>
  );
}
