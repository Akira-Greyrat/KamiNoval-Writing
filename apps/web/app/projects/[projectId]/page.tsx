import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  GlassPanel,
  ParchmentCard,
  SectionLabel,
  WorkbenchShell,
} from "@kaminoval/ui";

import {
  getLinkedCastCount,
  getProjectStatusLabel,
} from "../../../lib/project-summary";
import { getWritingWorkflow } from "../../../lib/writing-workflow";
import { getStorage } from "../../../lib/storage";
import { getControlWorkbenchTheme } from "../../../lib/workbench-theme";
import { KunProjectSidebar } from "./kun-project-sidebar";

interface ProjectDetailPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    mode?: string;
  }>;
}

const primaryLinkClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200";
const secondaryLinkClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80";
const parchmentInputClassName =
  "w-full rounded-[14px] border border-stone-300/80 bg-white/70 px-4 py-3 text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500";
const statusChipClassName =
  "inline-flex items-center rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-200";
const secondaryChipClassName =
  "inline-flex items-center rounded-full border border-slate-700/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-300";

const copy = {
  defaultName: "未命名项目",
  sidebarTitle: "项目导航",
  info: "项目信息",
  focus: "当前焦点",
  quick: "快捷入口",
  status: "状态",
  updatedAt: "最近更新",
  createdAt: "创建时间",
  projectId: "项目 ID",
  linkedCast: "角色联动",
  formalScenes: "正式场景",
  locations: "地点条目",
  editProject: "编辑项目资料",
  workbenchLabel: "项目工作台",
  overview: "项目总览",
  snowflake: "雪花模式",
  scenes: "篇章画布",
  characters: "角色档案",
  projectInfo: "项目资料",
  editInfo: "编辑项目信息",
  editHint: "名称、题材与简介会同步到雪花、篇章、角色和地点页面。",
  name: "项目名称",
  genre: "题材",
  summary: "简介",
  save: "保存修改",
  cancel: "取消",
  preview: "同步预览",
  pendingGenre: "待补充题材",
  descriptionFallback: "还没有项目简介。先写下作品定位，后续推进会更稳。",
  projectSummary: "项目摘要",
  chapterCount: "篇章",
  sceneCount: "场景",
  characterCount: "角色",
  locationCount: "地点",
  linkedCharacterCount: "角色联动",
  openCharacters: "打开角色档案",
  openPlotTree: "进入剧情树",
  editGenreTags: "修改作品标签",
  workflow: "创作工作流",
  workflowHint: "资料可自由补充；以下入口会根据当前项目进度指向下一步。",
};

async function updateProjectAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const genre = String(formData.get("genre") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  project.name = name || copy.defaultName;
  project.description = description;
  project.genre = genre;
  project.status =
    status === "idea" ||
    status === "outlining" ||
    status === "drafting" ||
    status === "revising" ||
    status === "completed"
      ? status
      : project.status;
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}`);
}

function summarize(value: string, fallback: string, max = 120) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > max
    ? `${normalized.slice(0, max - 3)}...`
    : normalized;
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: ProjectDetailPageProps) {
  const { projectId } = await params;
  const { mode } = await searchParams;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  const isEditing = mode === "edit";

  if (!project) {
    notFound();
  }

  const overviewTheme = getControlWorkbenchTheme("overview");
  const linkedCastCount = getLinkedCastCount(project);
  const projectDescription = project.description || copy.descriptionFallback;
  const workflow = getWritingWorkflow(project);

  const stats = [
    { label: copy.sceneCount, value: project.scenes.length },
    { label: copy.linkedCharacterCount, value: linkedCastCount },
    { label: copy.locationCount, value: project.locations.length },
    {
      label: "故事事实",
      value: `${project.storySystem.commits.filter((commit) => commit.status === "accepted").length} 已确认 / ${project.storySystem.commits.filter((commit) => commit.status === "proposed").length} 待确认`,
    },
  ];

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--hub kv-project-workbench--kun"
      eyebrow={overviewTheme.eyebrow}
      leftRail={<KunProjectSidebar activeArea="overview" project={project} />}
      title={project.name}
      variant="control"
    >
      <div className="grid gap-5 relative">
        <GlassPanel className="kv-overview-workspace kv-hover-lift">
          {isEditing ? (
            <div className="kv-overview-form-grid">
              <ParchmentCard className={overviewTheme.heroMotionClassName}>
                <SectionLabel className="text-stone-500">
                  {copy.projectInfo}
                </SectionLabel>
                <h2 className="font-[family-name:var(--font-kv-display)] text-4xl font-medium text-stone-800">
                  {copy.editInfo}
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-stone-700">
                  {copy.editHint}
                </p>

                <form action={updateProjectAction} className="mt-6">
                  <input type="hidden" name="projectId" value={project.id} />
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px]">
                    <div className="grid gap-4">
                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-stone-700">
                          {copy.name}
                        </span>
                        <input
                          name="name"
                          defaultValue={project.name}
                          className={parchmentInputClassName}
                        />
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-stone-700">
                          {copy.genre}
                        </span>
                        <input
                          name="genre"
                          defaultValue={project.genre}
                          className={parchmentInputClassName}
                        />
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-stone-700">
                          {copy.summary}
                        </span>
                        <textarea
                          name="description"
                          rows={6}
                          defaultValue={project.description}
                          className={parchmentInputClassName}
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-stone-700">
                        {copy.status}
                      </span>
                      <select
                        name="status"
                        defaultValue={project.status}
                        className={parchmentInputClassName}
                      >
                        <option value="idea">构思中</option>
                        <option value="outlining">搭结构中</option>
                        <option value="drafting">正文写作中</option>
                        <option value="revising">修订中</option>
                        <option value="completed">已完成</option>
                      </select>
                    </label>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="submit"
                      className={`${primaryLinkClassName} kv-desktop-action-fill kv-desktop-action-fill--dark`}
                    >
                      {copy.save}
                    </button>
                    <Link
                      href={`/projects/${project.id}`}
                      className={secondaryLinkClassName}
                    >
                      {copy.cancel}
                    </Link>
                  </div>
                </form>
              </ParchmentCard>

              <GlassPanel className="kv-overview-focus-panel">
                <SectionLabel>{copy.preview}</SectionLabel>
                <h3 className="text-2xl font-semibold text-slate-50">
                  {project.name}
                </h3>
                <p className="text-sm leading-7 text-slate-300">
                  {projectDescription}
                </p>
                <div className="flex flex-wrap gap-3">
                  <span className={statusChipClassName}>
                    {getProjectStatusLabel(project.status)}
                  </span>
                  <span className={secondaryChipClassName}>
                    {project.genre || copy.pendingGenre}
                  </span>
                </div>
              </GlassPanel>
            </div>
          ) : (
            <div className="grid gap-4">
              <GlassPanel className="kv-overview-stage-focus">
                <SectionLabel>{copy.projectSummary}</SectionLabel>
                <h2 className="text-2xl font-[family-name:var(--font-kv-display)] text-slate-50">
                  {project.name}
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-300">
                  {summarize(projectDescription, copy.descriptionFallback, 96)}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className={statusChipClassName}>
                    {getProjectStatusLabel(project.status)}
                  </span>
                  <span className={secondaryChipClassName}>
                    {project.genre || copy.pendingGenre}
                  </span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {stats.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-[14px] border border-slate-700/70 bg-slate-950/35 p-3"
                    >
                      <p className="text-xs uppercase tracking-[0.24em] text-slate-500">
                        {item.label}
                      </p>
                      <strong className="mt-1.5 block text-xl text-slate-50">
                        {item.value}
                      </strong>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    href={`/projects/${project.id}/plot-tree`}
                    className={`${primaryLinkClassName} kv-project-overview-action kv-project-overview-action--plot kv-desktop-action-fill kv-desktop-action-fill--dark`}
                  >
                    {copy.openPlotTree}
                  </Link>
                  <Link
                    href={`/projects/${project.id}/characters`}
                    className={`${secondaryLinkClassName} kv-project-overview-action kv-project-overview-action--characters kv-desktop-action-fill kv-desktop-action-fill--light`}
                  >
                    {copy.openCharacters}
                  </Link>
                  <Link
                    href={`/projects/${project.id}/continuity`}
                    className={`${secondaryLinkClassName} kv-project-overview-action kv-desktop-action-fill kv-desktop-action-fill--light`}
                  >
                    核对故事事实
                  </Link>
                  <Link
                    href={`/projects/${project.id}/plot-tree?mode=starter`}
                    className={`${secondaryLinkClassName} kv-project-overview-action kv-desktop-action-fill kv-desktop-action-fill--light`}
                  >
                    {copy.editGenreTags}
                  </Link>
                </div>
              </GlassPanel>

              <GlassPanel className="kv-overview-stage-focus">
                <SectionLabel>{copy.workflow}</SectionLabel>
                <p className="mt-2 text-sm leading-7 text-slate-300">
                  {copy.workflowHint}
                </p>
                <ol className="mt-5 grid gap-3 lg:grid-cols-5">
                  {workflow.map((stage, index) => (
                    <li
                      key={stage.id}
                      className="rounded-[14px] border border-slate-700/70 bg-slate-950/35 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>步骤 {index + 1}</span>
                        <span
                          className={
                            stage.state === "complete"
                              ? "text-emerald-300"
                              : stage.state === "current"
                                ? "text-amber-300"
                                : "text-slate-500"
                          }
                        >
                          {stage.state === "complete"
                            ? "已就绪"
                            : stage.state === "current"
                              ? "进行中"
                              : stage.state === "ready"
                                ? "可选"
                                : "待开始"}
                        </span>
                      </div>
                      <strong className="mt-2 block text-sm text-slate-100">
                        {stage.label}
                      </strong>
                      <p className="mt-1 min-h-14 text-xs leading-5 text-slate-400">
                        {stage.detail}
                      </p>
                      <Link
                        href={stage.href}
                        className="mt-3 inline-flex text-xs font-semibold text-amber-300 hover:text-amber-200"
                      >
                        {stage.actionLabel} →
                      </Link>
                    </li>
                  ))}
                </ol>
              </GlassPanel>
            </div>
          )}
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}
