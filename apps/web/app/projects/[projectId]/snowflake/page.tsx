import Link from "next/link";
import { notFound } from "next/navigation";

import {
  createDefaultSnowflakeData,
  normalizeSnowflakeStageOrder,
  SNOWFLAKE_STAGE_DEFINITIONS,
  type SnowflakeStageOrder,
} from "@kaminoval/domain";
import {
  GlassPanel,
  ProgressRail,
  SectionLabel,
  WorkbenchShell,
} from "@kaminoval/ui";

import { getProjectProgressLabel } from "../../../../lib/project-summary";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { InlineSnowflakeStagePanel } from "../scenes/inline-snowflake-stage-panel";
import { KunProjectSidebar } from "../kun-project-sidebar";
import {
  commitSnowflakeGenerationBatchAction,
  createSnowflakeGenerationBatchAction,
  finishSnowflakeCycleAction,
  generateSnowflakeSuggestionsAction,
  generateStage3Action,
  generateStage4Action,
  generateStage5AllAction,
  generateStage6AllAction,
  generateStage7AllAction,
  importStage3Action,
  regenerateStage5OneAction,
  regenerateStage6OneAction,
  regenerateStage7OneAction,
  saveSnowflakeStageAction,
  saveSnowflakeGenerationStrategyAction,
  saveSnowflakeTargetChapterCountAction,
  saveStage3Action,
  saveStage4Action,
  saveStage5Action,
  saveStage6Action,
  saveStage7Action,
} from "./actions";

interface SnowflakePageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    stage?: string;
  }>;
}

const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryLinkClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80";
const inputClassName =
  "w-28 rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none focus:border-amber-300";

function parseStage(value?: string) {
  return normalizeSnowflakeStageOrder(value);
}

function buildSnowflakeStageHref(
  projectId: string,
  stage: SnowflakeStageOrder,
) {
  return `/projects/${projectId}/snowflake?stage=${stage}`;
}

function formatStageState(
  stage: SnowflakeStageOrder,
  currentStage: SnowflakeStageOrder,
) {
  if (stage === currentStage) {
    return "当前推进";
  }

  return stage < currentStage ? "已推进" : "待推进";
}

function getLatestGenerationPreviewLabel(
  batches: Array<{
    chapterPreviews?: Array<{ title: string }>;
    status: string;
    targetChapterCount: number;
  }>,
) {
  const latestBatch = batches.at(-1);

  if (!latestBatch) {
    return "尚未创建生成批次";
  }

  const previewCount = latestBatch.chapterPreviews?.length ?? 0;

  return `最近批次：${latestBatch.targetChapterCount} 章 · ${previewCount} 个预览 · ${latestBatch.status}`;
}

export default async function ProjectSnowflakePage({
  params,
  searchParams,
}: SnowflakePageProps) {
  const { projectId } = await params;
  const { stage } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const defaultSnowflakeData = createDefaultSnowflakeData();
  const selectedStage = parseStage(stage);
  const currentStage = normalizeSnowflakeStageOrder(
    project.snowflake.currentStage,
  );
  const targetChapterCount =
    project.snowflake.targetChapterCount ??
    defaultSnowflakeData.targetChapterCount;
  const selectedStageDefinition =
    SNOWFLAKE_STAGE_DEFINITIONS.find(
      (entry) => entry.order === selectedStage,
    ) ?? SNOWFLAKE_STAGE_DEFINITIONS[0];
  const stageValue = project.snowflake[selectedStageDefinition.valueKey];
  const stageItemCount = Array.isArray(stageValue)
    ? stageValue.length
    : String(stageValue ?? "").trim()
      ? 1
      : 0;
  const stageCompletionLabel =
    stageItemCount > 0 ? `${stageItemCount} 项内容` : "还没有内容";
  const currentStageLabel = getProjectProgressLabel(currentStage);
  const latestGenerationBatch = project.snowflake.generationBatches.at(-1);
  const latestBatchHasUncommittedPreview =
    latestGenerationBatch?.chapterPreviews.some(
      (chapter) => chapter.status !== "committed",
    ) ?? false;

  async function generateStage3BoundAction() {
    "use server";

    return generateStage3Action(project!.id);
  }

  async function generateStage4BoundAction() {
    "use server";

    return generateStage4Action(project!.id);
  }

  async function generateStage5BoundAction() {
    "use server";

    return generateStage5AllAction(project!.id);
  }

  async function generateStage6BoundAction() {
    "use server";

    return generateStage6AllAction(project!.id);
  }

  async function regenerateStage6BoundAction(formData: FormData) {
    "use server";

    return regenerateStage6OneAction(project!.id, formData);
  }

  async function saveStage6BoundAction(formData: FormData) {
    "use server";

    return saveStage6Action(project!.id, formData);
  }

  async function generateStage7BoundAction() {
    "use server";

    return generateStage7AllAction(project!.id);
  }

  async function regenerateStage7BoundAction(formData: FormData) {
    "use server";

    return regenerateStage7OneAction(project!.id, formData);
  }

  async function saveStage7BoundAction(formData: FormData) {
    "use server";

    return saveStage7Action(project!.id, formData);
  }

  async function finishSnowflakeCycleBoundAction(formData: FormData) {
    "use server";

    return finishSnowflakeCycleAction(project!.id, formData);
  }

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description="从故事核心逐层展开；目标章节数与生成入口仅在最终落章步骤开启。"
      eyebrow="雪花步骤"
      leftRail={<KunProjectSidebar activeArea="snowflake" project={project} />}
      title={`${project.name} · 雪花步骤`}
      variant="editor"
    >
      <div className="kv-snowflake-page">
        <GlassPanel className="kv-overview-workspace kv-snowflake-workflow-card">
          <div className="kv-overview-workspace__topbar">
            <div>
              <SectionLabel>Snowflake workflow</SectionLabel>
              <h2 className="mt-2 text-2xl font-[family-name:var(--font-kv-display)] text-slate-50">
                {`第 ${selectedStage} 步 · ${selectedStageDefinition.label}`}
              </h2>
              <p className="mt-2 text-sm leading-7 text-slate-300">
                {`${currentStageLabel}；当前步骤${stageCompletionLabel}。`}
              </p>
            </div>

            <div className="kv-snowflake-workflow-card__progress">
              <ProgressRail current={currentStage} label="雪花进度" max={7} />
              <Link href={`/projects/${project.id}/snowflake/guide`} className="kv-snowflake-guide-link">
                了解雪花写作法 <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>

          <nav className="kv-snowflake-stepper" aria-label="雪花步骤">
            {SNOWFLAKE_STAGE_DEFINITIONS.map((entry) => {
              const isActive = entry.order === selectedStage;
              const isComplete = entry.order < currentStage;

              return (
                <Link
                  key={entry.id}
                  href={buildSnowflakeStageHref(project.id, entry.order)}
                  className={[
                    "kv-snowflake-stepper__step",
                    isActive
                      ? "is-active"
                      : isComplete
                        ? "is-complete"
                        : "",
                  ].join(" ")}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span className="kv-snowflake-stepper__index">
                    {`Step ${entry.order}`}
                  </span>
                  <strong>{entry.label}</strong>
                  <span className="kv-snowflake-stepper__state">
                    {formatStageState(entry.order, currentStage)}
                  </span>
                </Link>
              );
            })}
          </nav>
        </GlassPanel>

        <div className={selectedStage === 7 ? "kv-snowflake-stage-layout kv-snowflake-stage-layout--final" : "kv-snowflake-stage-layout"}>
          <InlineSnowflakeStagePanel
            id="snowflake-stage-panel"
            project={project}
            stage={selectedStage}
            saveSnowflakeStageAction={saveSnowflakeStageAction}
            generateSnowflakeSuggestionsAction={
              generateSnowflakeSuggestionsAction
            }
            generateStage3Action={generateStage3BoundAction}
            saveStage3Action={saveStage3Action}
            importStage3Action={importStage3Action}
            generateStage4Action={generateStage4BoundAction}
            saveStage4Action={saveStage4Action}
            generateStage5Action={generateStage5BoundAction}
            regenerateStage5Action={regenerateStage5OneAction}
            saveStage5Action={saveStage5Action}
            generateStage6Action={generateStage6BoundAction}
            regenerateStage6Action={regenerateStage6BoundAction}
            saveStage6Action={saveStage6BoundAction}
            generateStage7Action={generateStage7BoundAction}
            regenerateStage7Action={regenerateStage7BoundAction}
            saveStage7Action={saveStage7BoundAction}
            finishSnowflakeCycleAction={finishSnowflakeCycleBoundAction}
          />

          {selectedStage === 7 ? (
          <aside className="kv-snowflake-final-stage" aria-label="落章设置">
            <GlassPanel className="kv-rail-panel">
              <SectionLabel>目标章数</SectionLabel>
              <h3 className="mt-2 text-xl font-semibold text-slate-50">
                在这里决定故事落成几章
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-300">
                前六步只负责把故事越写越清楚；完成场景列表后，再设定最终章节数量。
              </p>

              <form
                action={saveSnowflakeTargetChapterCountAction}
                className="mt-5 space-y-4"
              >
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="stage" value={selectedStage} />
                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">
                    章节数量
                  </span>
                  <input
                    type="number"
                    name="targetChapterCount"
                    min={1}
                    max={20}
                    defaultValue={targetChapterCount}
                    className={inputClassName}
                  />
                </label>
                <button type="submit" className={primaryButtonClassName}>
                  保存目标章数
                </button>
              </form>
            </GlassPanel>

            <GlassPanel className="kv-rail-panel">
              <SectionLabel>生成入口</SectionLabel>
              <h3 className="mt-2 text-xl font-semibold text-slate-50">
                从场景卡进入正文
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-300">
                {`计划生成 ${targetChapterCount} 章。${getLatestGenerationPreviewLabel(
                  project.snowflake.generationBatches,
                )}。生成结果会先作为预览批次保存，不会自动覆盖正式章节。`}
              </p>
              <form action={saveSnowflakeGenerationStrategyAction} className="mt-5 space-y-3">
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="stage" value={selectedStage} />
                <label className="block">
                  <span className="mb-2 block text-sm text-slate-300">章节写作策略</span>
                  <select name="strategyId" defaultValue={project.activeWritingStrategyId ?? ""} className="w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 outline-none focus:border-amber-300">
                    <option value="">项目默认方式（未指定策略）</option>
                    {project.writingStrategies.map((strategy) => (
                      <option key={strategy.id} value={strategy.id}>{strategy.name} · {strategy.pacing} / {strategy.turnDensity}</option>
                    ))}
                  </select>
                </label>
                <button type="submit" className={secondaryLinkClassName}>设为本次雪花生成策略</button>
              </form>
              <div className="mt-5 grid gap-3">
                <form action={createSnowflakeGenerationBatchAction}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="stage" value={selectedStage} />
                  <input type="hidden" name="includeDraftProse" value="1" />
                  <button type="submit" className={primaryButtonClassName}>
                    生成章节结构 / 场景卡 / 正文草稿
                  </button>
                </form>
                <form action={createSnowflakeGenerationBatchAction}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <input type="hidden" name="stage" value={selectedStage} />
                  <input type="hidden" name="includeDraftProse" value="0" />
                  <button type="submit" className={secondaryLinkClassName}>
                    只生成章节结构与场景卡
                  </button>
                </form>
              </div>
              {latestGenerationBatch ? (
                <div className="mt-5 rounded-[20px] border border-slate-700/70 bg-slate-950/35 p-4 text-sm text-slate-200">
                  <p className="font-semibold text-slate-100">最新预览</p>
                  <ul className="mt-3 space-y-2">
                    {latestGenerationBatch.chapterPreviews
                      .slice(0, 5)
                      .map((chapter) => (
                        <li key={chapter.id} className="leading-6">
                          {chapter.title}
                        </li>
                      ))}
                  </ul>
                  {latestBatchHasUncommittedPreview ? (
                    <form
                      action={commitSnowflakeGenerationBatchAction}
                      className="mt-4"
                    >
                      <input
                        type="hidden"
                        name="projectId"
                        value={project.id}
                      />
                      <input type="hidden" name="stage" value={selectedStage} />
                      <input
                        type="hidden"
                        name="batchId"
                        value={latestGenerationBatch.id}
                      />
                      <button type="submit" className={primaryButtonClassName}>
                        提交预览到项目章节
                      </button>
                    </form>
                  ) : (
                    <p className="mt-4 text-xs text-emerald-200">
                      此批次已提交到项目章节与场景。
                    </p>
                  )}
                </div>
              ) : null}
            </GlassPanel>
          </aside>
          ) : null}
        </div>
      </div>
    </WorkbenchShell>
  );
}
