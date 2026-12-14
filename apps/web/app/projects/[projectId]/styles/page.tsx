import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createEmptyWritingStyle } from "@kaminoval/domain";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { getProjectProgressLabel } from "../../../../lib/project-summary";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { nextActiveWritingStyleId } from "../../../../lib/writing-style-activation";
import {
  deleteWritingStyle,
  parseWritingStyleFormData,
} from "../../../../lib/writing-style-form";
import { AssetImportExportPanel } from "../asset-import-export-panel";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { NavigationContextLink } from "../workspace-item-context-link";
import { WritingStyleCreateDialog } from "./writing-style-create-dialog";
import { WritingStyleActionForm } from "./writing-style-action-form";
import { WritingStyleActivationForm } from "./writing-style-activation-form";
import { WritingStyleExtractor } from "./writing-style-extractor";

interface WritingStylePageProps {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ styleId?: string }>;
}

const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500";
const secondaryButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-white";
const dangerButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50";
const editorInputClassName =
  "w-full rounded-[12px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

function summarize(value: string, fallback: string, length = 120) {
  const normalized = value.trim();
  if (!normalized) return fallback;
  return normalized.length > length
    ? `${normalized.slice(0, length - 3)}...`
    : normalized;
}

async function createWritingStyleAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const name = String(formData.get("name") ?? "").trim() || "新文风";
  const summary = String(formData.get("summary") ?? "").trim();
  const tags = String(formData.get("tags") ?? "")
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8);
  const style = createEmptyWritingStyle({ name, summary, tags });
  project.writingStyles.unshift(style);
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);
  redirect(`/projects/${projectId}/styles?styleId=${style.id}`);
}

async function saveWritingStyleAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const styleId = String(formData.get("styleId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const style = project.writingStyles.find((entry) => entry.id === styleId);
  if (!style) notFound();

  const now = new Date().toISOString();
  Object.assign(style, parseWritingStyleFormData(formData), {
    modifiedAt: now,
  });
  project.modifiedAt = now;
  await storage.saveProject(project);
  return { redirectTo: `/projects/${projectId}/styles?styleId=${style.id}` };
}

async function activateWritingStyleAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const styleId = String(formData.get("styleId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project || !project.writingStyles.some((style) => style.id === styleId))
    notFound();

  project.activeWritingStyleId = styleId;
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);
  return { redirectTo: `/projects/${projectId}/styles?styleId=${styleId}` };
}

async function clearActiveWritingStyleAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const styleId = String(formData.get("styleId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  if (project.activeWritingStyleId === styleId) {
    project.activeWritingStyleId = nextActiveWritingStyleId(
      project.activeWritingStyleId,
      styleId,
    );
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);
  }
  return { redirectTo: `/projects/${projectId}/styles?styleId=${styleId}` };
}

async function deleteWritingStyleAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const styleId = String(formData.get("styleId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  deleteWritingStyle(project, styleId);
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);
  return { redirectTo: `/projects/${projectId}/styles` };
}

const fingerprintSignalLabels = {
  metaphor: "比喻/类比",
  contrastReveal: "揭示句",
  rhetoricalQuestion: "反问",
} as const;

export default async function WritingStylePage({
  params,
  searchParams,
}: WritingStylePageProps) {
  const { projectId } = await params;
  const { styleId: requestedStyleId } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);
  if (!project) notFound();

  const selectedStyle = requestedStyleId
    ? (project.writingStyles.find((style) => style.id === requestedStyleId) ??
      null)
    : null;
  if (requestedStyleId && !selectedStyle) notFound();

  const activeStyle = project.writingStyles.find(
    (style) => style.id === project.activeWritingStyleId,
  );
  const currentStageLabel = getProjectProgressLabel(
    project.snowflake.currentStage,
  );
  const selectedSampleExcerpts = selectedStyle
    ? selectedStyle.sampleExcerpts?.length
      ? selectedStyle.sampleExcerpts
      : selectedStyle.sampleExcerpt.trim()
        ? [selectedStyle.sampleExcerpt]
        : []
    : [];
  const fingerprint = selectedStyle?.fingerprint;

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="文风档案"
      leftRail={
        <KunProjectSidebar
          activeArea="styles"
          activeWritingStyleId={selectedStyle?.id}
          project={project}
        />
      }
      tabTitle={selectedStyle?.name || "文风档案"}
      title={`${project.name} · 文风`}
      variant="detail"
    >
      <div className="kv-entity-page kv-writing-style-page">
        {!selectedStyle ? (
          <GlassPanel className="kv-entity-library-shell">
            <div className="kv-entity-page__header">
              <div>
                <SectionLabel>项目语感库</SectionLabel>
                <h2>文风档案</h2>
                <p>
                  选择卡片查看文风缩略信息，进入详情后编辑规则并设为当前文风。
                </p>
              </div>
              <WritingStyleCreateDialog
                action={createWritingStyleAction}
                projectId={project.id}
              />
            </div>

            <div className="kv-entity-page__utility-row">
              <WritingStyleExtractor projectId={project.id} />
              <AssetImportExportPanel
                label="文风"
                projectId={project.id}
                type="writingStyles"
              />
              <div
                className={`kv-writing-style-current${activeStyle ? "" : " kv-writing-style-current--empty"}`}
                aria-label={`当前应用文风：${activeStyle?.name || "中性默认文风"}`}
                title="当前应用的文风"
              >
                <span>当前应用文风：</span>
                <strong>{activeStyle?.name || "中性默认文风"}</strong>
              </div>
            </div>

            {project.writingStyles.length > 0 ? (
              <div className="kv-entity-card-grid" aria-label="文风列表">
                {project.writingStyles.map((style) => {
                  const active = style.id === project.activeWritingStyleId;
                  const facts = [
                    style.pointOfView,
                    style.sentenceRhythm,
                    style.pacing,
                  ]
                    .map((value) => value.trim())
                    .filter(Boolean);

                  return (
                    <NavigationContextLink
                      key={style.id}
                      href={`/projects/${project.id}/styles?styleId=${style.id}`}
                      className={`kv-entity-card kv-writing-style-card${active ? " kv-writing-style-card--active" : ""}`}
                      label={style.name || "新文风"}
                    >
                      <span
                        className="kv-writing-style-card__mark"
                        aria-hidden="true"
                      >
                        文
                      </span>
                      <span className="kv-entity-card__copy">
                        <strong>{style.name || "新文风"}</strong>
                        <em>
                          {summarize(
                            style.summary,
                            "等待补充语感、节奏与叙事约束。",
                          )}
                        </em>
                      </span>
                      <span className="kv-entity-card__meta">
                        {style.tags.slice(0, 3).map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </span>
                      <span className="kv-writing-style-card__facts">
                        {facts.length > 0
                          ? facts.join(" · ")
                          : "视角 · 节奏 · 速度待设定"}
                      </span>
                    </NavigationContextLink>
                  );
                })}
              </div>
            ) : (
              <div className="kv-entity-empty">
                <strong>还没有文风档案</strong>
                <p>先建立一套可复用的叙事规则，再让 AI 在写作时自动遵循。</p>
              </div>
            )}
          </GlassPanel>
        ) : (
          <div className="kv-entity-detail">
            <div className="kv-entity-detail__nav">
              <Link
                href={`/projects/${project.id}/styles`}
                className={secondaryButtonClassName}
              >
                返回文风目录
              </Link>
              <span className="kv-writing-style-detail-state">
                {selectedStyle.id === project.activeWritingStyleId
                  ? "当前自动注入"
                  : "未启用"}
              </span>
            </div>

            <section className="kv-entity-hero kv-writing-style-hero">
              <div className="kv-writing-style-hero__mark" aria-hidden="true">
                文
              </div>
              <div className="kv-entity-hero__copy">
                <SectionLabel>
                  {selectedStyle.id === project.activeWritingStyleId
                    ? "当前文风"
                    : "文风候选"}
                </SectionLabel>
                <h2>{selectedStyle.name || "新文风"}</h2>
                <p>
                  {summarize(
                    selectedStyle.summary,
                    "补充这套文风的核心意图与适用场景。",
                    180,
                  )}
                </p>
                <div className="kv-entity-hero__chips">
                  <span>{currentStageLabel}</span>
                  {selectedStyle.tags.slice(0, 4).map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                <div className="kv-entity-hero__facts">
                  <span>
                    <b>{selectedStyle.preferredPatterns.length}</b>偏好
                  </span>
                  <span>
                    <b>{selectedStyle.avoidances.length}</b>规避
                  </span>
                  <span>
                    <b>
                      {
                        selectedSampleExcerpts.filter((excerpt) =>
                          excerpt.trim(),
                        ).length
                      }
                    </b>
                    样例
                  </span>
                </div>
              </div>
            </section>

            <div className="kv-entity-detail__grid">
              <WritingStyleActionForm
                className="kv-entity-form"
                deleteAction={deleteWritingStyleAction}
                saveAction={saveWritingStyleAction}
              >
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="styleId" value={selectedStyle.id} />

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>身份与叙事位置</SectionLabel>
                  <div className="kv-entity-form__grid">
                    <label>
                      <span>文风名称</span>
                      <input
                        name="name"
                        defaultValue={selectedStyle.name}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>标签</span>
                      <input
                        name="tags"
                        defaultValue={selectedStyle.tags.join(", ")}
                        className={editorInputClassName}
                        placeholder="克制, 悬疑, 都市"
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>缩略说明</span>
                      <textarea
                        name="summary"
                        rows={3}
                        defaultValue={selectedStyle.summary}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>叙述视角</span>
                      <input
                        name="pointOfView"
                        defaultValue={selectedStyle.pointOfView}
                        className={editorInputClassName}
                        placeholder="第三人称限知"
                      />
                    </label>
                    <label>
                      <span>时态</span>
                      <input
                        name="tense"
                        defaultValue={selectedStyle.tense}
                        className={editorInputClassName}
                        placeholder="过去时 / 现在时"
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>叙事距离</span>
                      <textarea
                        name="narrativeDistance"
                        rows={2}
                        defaultValue={selectedStyle.narrativeDistance}
                        className={editorInputClassName}
                      />
                    </label>
                  </div>
                </GlassPanel>

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>语言纹理</SectionLabel>
                  <div className="kv-entity-form__grid">
                    <label>
                      <span>句式节奏</span>
                      <textarea
                        name="sentenceRhythm"
                        rows={3}
                        defaultValue={selectedStyle.sentenceRhythm}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>词汇倾向</span>
                      <textarea
                        name="diction"
                        rows={3}
                        defaultValue={selectedStyle.diction}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>语言密度</span>
                      <textarea
                        name="languageDensity"
                        rows={3}
                        defaultValue={selectedStyle.languageDensity}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>意象风格</span>
                      <textarea
                        name="imageryStyle"
                        rows={3}
                        defaultValue={selectedStyle.imageryStyle}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>对白风格</span>
                      <textarea
                        name="dialogueStyle"
                        rows={3}
                        defaultValue={selectedStyle.dialogueStyle}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>叙事速度</span>
                      <textarea
                        name="pacing"
                        rows={3}
                        defaultValue={selectedStyle.pacing}
                        className={editorInputClassName}
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>情绪温度</span>
                      <textarea
                        name="emotionalTemperature"
                        rows={2}
                        defaultValue={selectedStyle.emotionalTemperature}
                        className={editorInputClassName}
                      />
                    </label>
                  </div>
                </GlassPanel>

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>执行规则</SectionLabel>
                  <div className="kv-entity-form__grid">
                    <label>
                      <span>偏好模式</span>
                      <textarea
                        name="preferredPatterns"
                        rows={5}
                        defaultValue={selectedStyle.preferredPatterns.join(
                          "\n",
                        )}
                        className={editorInputClassName}
                        placeholder="每行一条"
                      />
                    </label>
                    <label>
                      <span>规避表达</span>
                      <textarea
                        name="avoidances"
                        rows={5}
                        defaultValue={selectedStyle.avoidances.join("\n")}
                        className={editorInputClassName}
                        placeholder="每行一条"
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>直接提示指令</span>
                      <textarea
                        name="promptDirectives"
                        rows={5}
                        defaultValue={selectedStyle.promptDirectives}
                        className={editorInputClassName}
                      />
                    </label>
                    <div className="kv-entity-form__wide kv-writing-style-samples">
                      <span>参考片段案例</span>
                      {[0, 1, 2].map((index) => (
                        <label key={index}>
                          <span>{`案例 ${index + 1}`}</span>
                          <textarea
                            name={`sampleExcerpt${index + 1}`}
                            rows={4}
                            defaultValue={selectedSampleExcerpts[index] ?? ""}
                            className={editorInputClassName}
                            placeholder="输入一段短参考片段，展示这种文风在具体场景中的写法。"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="kv-entity-form__actions">
                    <button
                      name="intent"
                      type="submit"
                      value="save"
                      className={primaryButtonClassName}
                    >
                      保存文风
                    </button>
                    <button
                      name="intent"
                      type="submit"
                      value="delete"
                      className={dangerButtonClassName}
                    >
                      删除文风
                    </button>
                  </div>
                </GlassPanel>
              </WritingStyleActionForm>

              <aside className="kv-entity-aside">
                <GlassPanel className="kv-entity-panel kv-entity-panel--compact">
                  <SectionLabel>自动注入</SectionLabel>
                  <p className="kv-entity-panel__hint">
                    当前文风会自动加入写作助手提示，并可转换为版本化 skill
                    文档。
                  </p>
                  <WritingStyleActivationForm
                    activateAction={activateWritingStyleAction}
                    className={secondaryButtonClassName}
                    clearAction={clearActiveWritingStyleAction}
                    initialActiveWritingStyleId={project.activeWritingStyleId}
                    projectId={project.id}
                    styleId={selectedStyle.id}
                  />
                </GlassPanel>

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>缩略信息</SectionLabel>
                  <div className="kv-location-intel">
                    <div>
                      <span>视角</span>
                      <p>{selectedStyle.pointOfView || "待设定"}</p>
                    </div>
                    <div>
                      <span>节奏</span>
                      <p>{selectedStyle.sentenceRhythm || "待设定"}</p>
                    </div>
                    <div>
                      <span>速度</span>
                      <p>{selectedStyle.pacing || "待设定"}</p>
                    </div>
                    <div>
                      <span>对白</span>
                      <p>{selectedStyle.dialogueStyle || "待设定"}</p>
                    </div>
                  </div>
                </GlassPanel>

                {fingerprint ? (
                  <GlassPanel className="kv-entity-panel kv-writing-style-fingerprint">
                    <SectionLabel>统计指纹</SectionLabel>
                    <p className="kv-entity-panel__hint">
                      来自{fingerprint.sampleRegions.join("、") || "参考文本"}
                      的均匀采样；生成时作为软约束，不会逐句模仿原文。
                    </p>
                    <div className="kv-writing-style-fingerprint__metrics">
                      <div>
                        <span>常见句长</span>
                        <strong>
                          {fingerprint.sentenceLengthP25}–
                          {fingerprint.sentenceLengthP75} 字
                        </strong>
                      </div>
                      <div>
                        <span>短句占比</span>
                        <strong>
                          {Math.round(fingerprint.shortSentenceRatio * 100)}%
                        </strong>
                      </div>
                      <div>
                        <span>段落均长</span>
                        <strong>
                          {Math.round(fingerprint.averageParagraphLength)} 字
                        </strong>
                      </div>
                      <div>
                        <span>对白占比</span>
                        <strong>
                          {Math.round(fingerprint.dialogueRatio * 100)}%
                        </strong>
                      </div>
                    </div>
                    <ul className="kv-writing-style-fingerprint__signals">
                      {fingerprint.signals.map((signal) => (
                        <li key={signal.kind}>
                          <span>{fingerprintSignalLabels[signal.kind]}</span>
                          <strong>{signal.perThousand}/千字</strong>
                        </li>
                      ))}
                    </ul>
                    {fingerprint.repeatedOpenings.length > 0 ? (
                      <p className="kv-writing-style-fingerprint__warning">
                        生成时会避开参考样本的重复句首：
                        {fingerprint.repeatedOpenings
                          .map((entry) => `${entry.text}…`)
                          .join("、")}
                      </p>
                    ) : null}
                  </GlassPanel>
                ) : null}
              </aside>
            </div>
          </div>
        )}
      </div>
    </WorkbenchShell>
  );
}
