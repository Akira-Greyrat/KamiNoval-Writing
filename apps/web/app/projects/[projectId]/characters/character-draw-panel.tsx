"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import type { Character } from "@kaminoval/domain";

import { resolveCharacterPortrait } from "../../../../lib/character-portrait";
import {
  dispatchAssistantSidebarEvent,
  dispatchAssistantTraceEvent,
} from "../../../../lib/assistant-sidebar";
import { readJsonResponse } from "../../../../lib/response-json";

interface CharacterDrawPanelProps {
  projectId: string;
}

type StatusKind = "idle" | "busy" | "error" | "success";

interface CharacterCandidate {
  character: Character;
  sourceNote?: string;
}

function candidateMeta(character: Character) {
  const capabilities = character.capabilities
    .slice(0, 3)
    .map((capability) => capability.name)
    .filter(Boolean);
  const attributes = character.flavorTags
    .slice(0, 3)
    .map((tag) => `${tag.name}${Math.round(tag.intensity * 100)}`)
    .filter(Boolean);

  return [...capabilities, ...attributes].slice(0, 5);
}

export function CharacterDrawPanel({ projectId }: CharacterDrawPanelProps) {
  const router = useRouter();
  const [creativeMode, setCreativeMode] = useState(true);
  const [candidates, setCandidates] = useState<CharacterCandidate[]>([]);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<{ kind: StatusKind; message: string }>({
    kind: "idle",
    message:
      "随机抽取角色灵感，并生成 3 个候选角色卡、时间线与人物属性五维图。",
  });
  const selectedCandidates = candidates.filter((candidate) =>
    selectedIds.has(candidate.character.id),
  );
  const isBusy = status.kind === "busy";

  function toggleCandidate(characterId: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (next.has(characterId)) {
        next.delete(characterId);
      } else {
        next.add(characterId);
      }

      return next;
    });
  }

  async function drawCharacter() {
    const traceId = `character-draw-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const trimmedQuery = query.trim();

    setCandidates([]);
    setSelectedIds(new Set());
    setStatus({ kind: "busy", message: "正在抽卡生成 3 个候选角色..." });
    dispatchAssistantSidebarEvent({ open: true });
    dispatchAssistantTraceEvent({
      phase: "start",
      steps: [
        "启动角色抽卡流程。",
        creativeMode
          ? "读取项目设定、世界观、文风和当前语言设置。"
          : "读取当前语言设置，并准备根据偏好词联网检索已有角色。",
      ],
      title: "角色抽卡思考过程",
      traceId,
      userPrompt: `角色抽卡：${creativeMode ? "根据当前项目自创" : "联网抽取已有角色"} · ${trimmedQuery || "随机"}`,
    });

    try {
      dispatchAssistantTraceEvent({
        phase: "step",
        step: creativeMode
          ? "调用 AI 根据当前项目生成原创角色卡、时间线与人物属性五维图。"
          : "调用网络搜索工具检索公开作品中的已有角色，并整理为角色卡、时间线与人物属性五维图。",
        traceId,
      });
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/characters/draw`,
        {
          body: JSON.stringify({
            action: "draw",
            creativeMode,
            query: trimmedQuery,
          }),
          headers: {
            "Content-Type": "application/json",
          },
          method: "POST",
        },
      );
      const payload = await readJsonResponse<{
        error?: string;
        candidates?: CharacterCandidate[];
        errors?: string[];
      }>(response, "角色抽卡失败。");

      if (!response.ok || !payload.candidates?.length) {
        throw new Error(payload.error ?? "角色抽卡失败。");
      }

      setCandidates(payload.candidates);
      const candidateCount = payload.candidates.length;
      dispatchAssistantTraceEvent({
        content: [
          `### 已生成 ${candidateCount} 个候选角色`,
          "",
          ...payload.candidates.map(
            (candidate, index) =>
              `${index + 1}. **${candidate.character.name || "新角色"}**`,
          ),
          ...(payload.errors?.length
            ? [
                "",
                `另外 ${payload.errors.length} 个候选生成失败，已保留成功结果。`,
              ]
            : []),
          "",
          "请在角色详情页勾选 0 个或多个候选，再点击保存写入角色档案。",
        ].join("\n"),
        phase: "done",
        traceId,
      });
      setStatus({
        kind: "success",
        message:
          candidateCount >= 3
            ? "已生成 3 个候选角色。可勾选 0 个或多个保存到角色档案。"
            : `已生成 ${candidateCount} 个候选角色，另有候选超时或失败。可先保存成功候选。`,
      });
    } catch (error) {
      dispatchAssistantTraceEvent({
        content: `角色抽卡失败：${error instanceof Error ? error.message : "未知错误"}`,
        phase: "error",
        traceId,
      });
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "角色抽卡失败。",
      });
    }
  }

  async function saveSelectedCharacters() {
    const selectedCount = selectedCandidates.length;

    if (selectedCount === 0) {
      setStatus({
        kind: "success",
        message: "未选择候选角色，未写入角色档案。",
      });
      return;
    }

    const traceId = `character-save-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    setStatus({
      kind: "busy",
      message: `正在保存 ${selectedCount} 个角色档案...`,
    });
    dispatchAssistantSidebarEvent({ open: true });
    dispatchAssistantTraceEvent({
      phase: "start",
      steps: [
        `准备保存 ${selectedCount} 个已勾选候选角色。`,
        "写入角色档案，并刷新当前角色列表。",
      ],
      title: "角色候选保存",
      traceId,
      userPrompt: `保存角色候选：${selectedCandidates
        .map((candidate) => candidate.character.name)
        .join("、")}`,
    });

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/characters/draw`,
        {
          body: JSON.stringify({
            action: "save",
            characters: selectedCandidates.map(
              (candidate) => candidate.character,
            ),
          }),
          headers: {
            "Content-Type": "application/json",
          },
          method: "POST",
        },
      );
      const payload = await readJsonResponse<{
        count?: number;
        error?: string;
      }>(response, "保存角色候选失败。");

      if (!response.ok) {
        throw new Error(payload.error ?? "保存角色候选失败。");
      }

      dispatchAssistantTraceEvent({
        content: `已保存 ${payload.count ?? selectedCount} 个角色档案。`,
        phase: "done",
        traceId,
      });
      setCandidates([]);
      setSelectedIds(new Set());
      setStatus({
        kind: "success",
        message: `已保存 ${payload.count ?? selectedCount} 个角色档案。`,
      });
      router.refresh();
    } catch (error) {
      dispatchAssistantTraceEvent({
        content: `保存角色候选失败：${error instanceof Error ? error.message : "未知错误"}`,
        phase: "error",
        traceId,
      });
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "保存角色候选失败。",
      });
    }
  }

  return (
    <div className="kv-ai-asset-card kv-ai-asset-card--character">
      <label>
        <span>角色抽卡 · 偏好（可选）</span>
        <textarea
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder="例如：反派、赛博朋克、宫廷权谋、少年漫导师"
          rows={2}
        />
      </label>
      <label
        className="kv-ai-asset-card__toggle"
        title="开启：结合当前项目自创新角色；关闭：不参考当前项目，联网搜索并抽取公开作品中的已有角色。"
      >
        <input
          type="checkbox"
          checked={creativeMode}
          onChange={(event) => setCreativeMode(event.currentTarget.checked)}
        />
        <span>
          <strong>根据项目自创</strong>
          <em>
            {creativeMode
              ? "开启：结合当前项目设定生成"
              : "关闭：联网搜索已有角色"}
          </em>
        </span>
      </label>
      <button
        type="button"
        className="kv-desktop-action-fill kv-desktop-action-fill--light"
        disabled={isBusy}
        onClick={drawCharacter}
        title={
          creativeMode
            ? "结合当前项目设定，自创三名候选角色，可选择保存 0 个或多个。"
            : "从网文、名著、影视、动漫等公开作品中随机抽取三名已有角色，并整理为角色档案。"
        }
      >
        抽三张角色卡
      </button>
      {candidates.length > 0 ? (
        <div className="kv-character-draw-candidates">
          {candidates.map((candidate, index) => {
            const character = candidate.character;
            const selected = selectedIds.has(character.id);
            const meta = candidateMeta(character);

            return (
              <label
                className={`kv-character-draw-candidate${
                  selected ? " kv-character-draw-candidate--selected" : ""
                }`}
                key={character.id}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleCandidate(character.id)}
                />
                <img
                  src={resolveCharacterPortrait(character)}
                  alt={character.name || `候选角色 ${index + 1}`}
                />
                <span className="kv-character-draw-candidate__body">
                  <strong>{character.name || `候选角色 ${index + 1}`}</strong>
                  <em>
                    {candidate.sourceNote ||
                      character.motivation ||
                      "可保存为角色档案。"}
                  </em>
                  <span>
                    <b>性格</b>
                    {character.personality || "暂无性格摘要。"}
                  </span>
                  <span>
                    <b>外观</b>
                    {character.appearance || "暂无外观描述。"}
                  </span>
                  <span>
                    <b>动机</b>
                    {character.motivation || "暂无核心动机。"}
                  </span>
                  <span>
                    <b>行为</b>
                    {character.behaviorPatterns.length > 0
                      ? character.behaviorPatterns.join("；")
                      : "暂无行为模式。"}
                  </span>
                  <small>
                    时间线 {character.periods.length} 段
                    {meta.length > 0 ? ` · ${meta.join(" / ")}` : ""}
                  </small>
                </span>
              </label>
            );
          })}
          <div className="kv-character-draw-candidates__actions">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setSelectedIds(new Set())}
            >
              清空选择
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={saveSelectedCharacters}
            >
              保存选中角色（{selectedCandidates.length}）
            </button>
          </div>
        </div>
      ) : null}
      <p
        className={`kv-ai-asset-card__status kv-ai-asset-card__status--${status.kind}`}
      >
        {status.message}
      </p>
    </div>
  );
}
