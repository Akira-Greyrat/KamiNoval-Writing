"use client";

import type { NovelAgentTaskType } from "@kaminoval/domain";

import type {
  NovelAgentApplyPatchResponse,
  NovelAgentCenterResult,
  NovelAgentUiArtifactPatch,
  NovelAgentUiOption,
} from "../../../../lib/novel-agent/types";
import type { NovelAgentTaskMeta } from "./use-novel-agent";

interface NovelAgentResultWorkspaceProps {
  error?: string | null;
  isApplyingPatches?: boolean;
  isPending?: boolean;
  patchResult?: NovelAgentApplyPatchResponse | null;
  result?: NovelAgentCenterResult | null;
  taskMeta?: NovelAgentTaskMeta | null;
  canReplaceSelection?: boolean;
  onAdoptOption: (option: NovelAgentUiOption) => void;
  onApplyArtifactUpdates: (option?: NovelAgentUiOption) => void;
  onDismiss: () => void;
  onInsertDraft: (text: string) => void;
  onReplaceSelection: (text: string) => void;
  onSkipArtifactUpdates: () => void;
}

const TASK_LABELS: Record<NovelAgentTaskType, string> = {
  "continue-scene": "续写场景",
  "generate-chapter": "生成章节",
  "shape-story": "整理创作资料",
  "plot-branches": "生成剧情分支",
  "polish-selection": "润色选段",
  "review-draft": "审校草稿",
  "revise-draft": "修订草稿",
  "summarize-draft": "总结草稿",
};

const ARTIFACT_KIND_LABELS: Record<NovelAgentUiArtifactPatch["kind"], string> = {
  chapter: "篇章信息",
  scene: "场景正文",
  location: "地点档案",
  character: "角色档案",
  "chapter-canvas": "章节画布",
  "relationship-graph": "关系图谱",
  timeline: "时间线",
  worldbuilding: "世界观",
  "writing-style": "文风档案",
};

function previewText(value: string, maxLength = 360) {
  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "";
  }

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1)}…`
    : normalized;
}

function groupPatchesByKind(patches: NovelAgentUiArtifactPatch[]) {
  return patches.reduce<
    Partial<Record<NovelAgentUiArtifactPatch["kind"], NovelAgentUiArtifactPatch[]>>
  >((groups, patch) => {
    groups[patch.kind] = [...(groups[patch.kind] ?? []), patch];
    return groups;
  }, {});
}

function patchStatusLabel(status: NovelAgentUiArtifactPatch["status"]) {
  if (status === "applied") return "已更新";
  if (status === "rejected") return "已跳过";
  if (status === "skipped") return "未处理";
  return "待确认";
}

export function NovelAgentResultWorkspace({
  error,
  isApplyingPatches = false,
  isPending = false,
  patchResult,
  result,
  taskMeta,
  canReplaceSelection = false,
  onAdoptOption,
  onApplyArtifactUpdates,
  onDismiss,
  onInsertDraft,
  onReplaceSelection,
  onSkipArtifactUpdates,
}: NovelAgentResultWorkspaceProps) {
  const patches = result?.artifactPatches ?? [];
  const proposedPatches = patches.filter((patch) => patch.status === "proposed");
  const groupedPatches = groupPatchesByKind(patches);
  const taskLabel = taskMeta ? TASK_LABELS[taskMeta.taskType] : "小说智能体";

  if (!result && !isPending && !error) {
    return null;
  }

  return (
    <section className="kv-novel-agent-workspace" aria-label="小说智能体结果工作区">
      <div className="kv-novel-agent-workspace__header">
        <div>
          <span>小说智能体 / 项目上下文</span>
          <h3>{isPending ? "正在生成中心结果…" : taskLabel}</h3>
        </div>
        {taskMeta ? (
          <p>
            {taskMeta.contextManifest.length > 0
              ? `上下文清单：${taskMeta.contextManifest.join("、")}`
              : "上下文清单：项目概览、章节画布、角色档案、关系与世界观"}
          </p>
        ) : null}
        <button
          type="button"
          className="kv-novel-agent-workspace__dismiss"
          disabled={isPending || isApplyingPatches}
          onClick={onDismiss}
        >
          返回编辑器
        </button>
      </div>

      {isPending ? (
        <div className="kv-novel-agent-workspace__loading" role="status">
          <strong>{taskLabel}</strong>
          <p>正在读取当前草稿、选中文本和项目档案，生成可采用的中心工作结果。</p>
        </div>
      ) : null}

      {error ? (
        <div className="kv-novel-agent-workspace__error" role="alert">
          {error}
        </div>
      ) : null}

      {result?.reviewMarkdown ? (
        <article className="kv-novel-agent-report">
          <div className="kv-novel-agent-report__head">
            <span>Review Report</span>
            <h4>审校报告</h4>
          </div>
          <pre>{result.reviewMarkdown}</pre>
        </article>
      ) : null}

      {result?.revisionMarkdown ? (
        <article className="kv-novel-agent-report">
          <div className="kv-novel-agent-report__head">
            <span>Revision</span>
            <h4>修订稿</h4>
          </div>
          <pre>{result.revisionMarkdown}</pre>
          <div className="kv-novel-agent-card__actions">
            <button
              type="button"
              disabled={isPending || isApplyingPatches}
              onClick={() => onInsertDraft(result.revisionMarkdown!)}
            >
              插入为新段落
            </button>
            <button
              type="button"
              disabled={isPending || isApplyingPatches || !canReplaceSelection}
              onClick={() => onReplaceSelection(result.revisionMarkdown!)}
            >
              替换选中文本
            </button>
          </div>
        </article>
      ) : null}

      {result && result.options.length > 0 ? (
        <div className="kv-novel-agent-options">
          {result.options.map((option) => {
            const draft = option.draftText?.trim() ?? "";
            const optionPatches = patches.filter((patch) =>
              option.artifactPatchIds.includes(patch.id),
            );

            return (
              <article key={option.uiId} className="kv-novel-agent-card">
                <div className="kv-novel-agent-card__topline">
                  <span>{option.label}</span>
                  {optionPatches.length > 0 ? (
                    <em>{optionPatches.length} 项项目更新</em>
                  ) : null}
                </div>
                <h4>{option.title}</h4>
                {option.summary ? <p>{option.summary}</p> : null}
                {option.rationale ? (
                  <div className="kv-novel-agent-card__note">
                    <strong>采用理由</strong>
                    <span>{option.rationale}</span>
                  </div>
                ) : null}
                {option.risks.length > 0 ? (
                  <div className="kv-novel-agent-card__note">
                    <strong>风险</strong>
                    <span>{option.risks.join("；")}</span>
                  </div>
                ) : null}
                {draft ? (
                  <blockquote className="kv-novel-agent-card__draft">
                    {previewText(draft)}
                  </blockquote>
                ) : null}
                <div className="kv-novel-agent-card__actions">
                  <button
                    type="button"
                    disabled={isPending || isApplyingPatches || !draft}
                    onClick={() => onInsertDraft(draft)}
                  >
                    插入为新段落
                  </button>
                  <button
                    type="button"
                    disabled={
                      isPending || isApplyingPatches || !draft || !canReplaceSelection
                    }
                    onClick={() => onReplaceSelection(draft)}
                  >
                    替换选中文本
                  </button>
                  <button
                    type="button"
                    disabled={
                      isPending ||
                      isApplyingPatches ||
                      (!draft && !optionPatches.some((patch) => patch.status === "proposed"))
                    }
                    onClick={() => onAdoptOption(option)}
                  >
                    采用这个剧情方向
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {patches.length > 0 ? (
        <article className="kv-novel-agent-patches">
          <div className="kv-novel-agent-report__head">
            <span>Artifact Updates</span>
            <h4>项目档案更新确认</h4>
          </div>
          <div className="kv-novel-agent-patches__groups">
            {Object.entries(groupedPatches).map(([kind, kindPatches]) => (
              <div key={kind} className="kv-novel-agent-patches__group">
                <strong>
                  {ARTIFACT_KIND_LABELS[kind as NovelAgentUiArtifactPatch["kind"]] ?? kind}
                </strong>
                <ul>
                  {kindPatches.map((patch) => (
                    <li key={patch.uiId}>
                      <span>{patch.summary}</span>
                      <em>
                        {patchStatusLabel(patch.status)} · {patch.risk}
                      </em>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {patchResult ? (
            <p className="kv-novel-agent-patches__result">
              已更新 {patchResult.applied} 项，仍待确认 {patchResult.proposed} 项，跳过{" "}
              {patchResult.rejected} 项。
            </p>
          ) : null}
          <div className="kv-novel-agent-card__actions">
            <button
              type="button"
              disabled={isApplyingPatches || proposedPatches.length === 0}
              onClick={() => onApplyArtifactUpdates()}
            >
              更新项目档案
            </button>
            <button
              type="button"
              disabled={isApplyingPatches || proposedPatches.length === 0}
              onClick={onSkipArtifactUpdates}
            >
              跳过项目更新
            </button>
          </div>
        </article>
      ) : null}
    </section>
  );
}
