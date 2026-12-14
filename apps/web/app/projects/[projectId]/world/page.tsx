import { notFound, redirect } from "next/navigation";

import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { WorldbuildingImportExportPanel } from "./worldbuilding-import-export-panel";

interface ProjectWorldPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    saved?: string;
  }>;
}

const primaryButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--dark inline-flex items-center justify-center rounded-[12px] bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500";
const secondaryButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-white";
const editorInputClassName =
  "w-full rounded-[12px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

function parseLines(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function saveWorldbuildingAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const now = new Date().toISOString();
  project.worldbuilding = {
    ...project.worldbuilding,
    overview: String(formData.get("overview") ?? "").trim(),
    rules: String(formData.get("rules") ?? "").trim(),
    history: String(formData.get("history") ?? "").trim(),
    factions: parseLines(formData.get("factions")),
    conflicts: String(formData.get("conflicts") ?? "").trim(),
    timeline: parseLines(formData.get("timeline")),
    glossary: parseLines(formData.get("glossary")),
    openQuestions: parseLines(formData.get("openQuestions")),
    modifiedAt: now,
  };
  project.modifiedAt = now;

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/world?saved=1`);
}

export default async function ProjectWorldPage({
  params,
  searchParams,
}: ProjectWorldPageProps) {
  const { projectId } = await params;
  const { saved } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const world = project.worldbuilding;
  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="The World"
      leftRail={<KunProjectSidebar activeArea="world" project={project} />}
      title={`${project.name} · The World`}
      variant="detail"
    >
      <div className="kv-entity-page kv-world-page">
        <GlassPanel className="kv-entity-library-shell">
          <div className="kv-entity-page__header" data-tour="map-world-overview">
            <div>
              <SectionLabel>世界观设定</SectionLabel>
              <h2>The World</h2>
              <p>
                集中维护项目的世界规则、历史、势力、矛盾和待确认问题；小说智能体会把这里作为世界观上下文读取。
              </p>
            </div>
            <div className="kv-entity-page__header-actions">
              {saved ? <span className="kv-writing-style-detail-state">已保存</span> : null}
            </div>
          </div>

          <WorldbuildingImportExportPanel projectId={project.id} projectName={project.name} />

          <form
            action={saveWorldbuildingAction}
            className="kv-entity-form"
            id="worldbuilding-form"
            key={`${project.id}:${world.modifiedAt}`}
          >
            <input type="hidden" name="projectId" value={project.id} />

            <div className="kv-tour-anchor-contents" data-tour="map-world-fields">
              <GlassPanel className="kv-entity-panel">
                <SectionLabel>核心设定</SectionLabel>
                <div className="kv-entity-form__grid">
                  <label className="kv-entity-form__wide">
                    <span>世界概览</span>
                    <textarea
                      name="overview"
                      rows={5}
                      defaultValue={world.overview}
                      className={editorInputClassName}
                      placeholder="这个世界最重要的秩序、异常、欲望与限制是什么？"
                    />
                  </label>
                  <label className="kv-entity-form__wide">
                    <span>运行规则</span>
                    <textarea
                      name="rules"
                      rows={5}
                      defaultValue={world.rules}
                      className={editorInputClassName}
                      placeholder="魔法 / 科技 / 社会制度 / 禁忌 / 代价 / 不能被打破的规则。"
                    />
                  </label>
                  <label className="kv-entity-form__wide">
                    <span>历史背景</span>
                    <textarea
                      name="history"
                      rows={5}
                      defaultValue={world.history}
                      className={editorInputClassName}
                      placeholder="关键历史事件、断代、灾难、王朝或旧案。"
                    />
                  </label>
                  <label className="kv-entity-form__wide">
                    <span>核心矛盾</span>
                    <textarea
                      name="conflicts"
                      rows={4}
                      defaultValue={world.conflicts}
                      className={editorInputClassName}
                      placeholder="哪些结构性冲突会持续推动剧情？"
                    />
                  </label>
                </div>
              </GlassPanel>
            </div>

            <GlassPanel className="kv-entity-panel">
              <SectionLabel>可检索条目</SectionLabel>
              <div className="kv-entity-form__grid">
                <label>
                  <span>势力 / 阵营</span>
                  <textarea
                    name="factions"
                    rows={7}
                    defaultValue={world.factions.join("\n")}
                    className={editorInputClassName}
                    placeholder="每行一条：名称 — 立场 / 资源 / 目标"
                  />
                </label>
                <label>
                  <span>世界时间线</span>
                  <textarea
                    name="timeline"
                    rows={7}
                    defaultValue={world.timeline.join("\n")}
                    className={editorInputClassName}
                    placeholder="每行一条：年份 / 时期 — 事件"
                  />
                </label>
                <label>
                  <span>术语表</span>
                  <textarea
                    name="glossary"
                    rows={7}
                    defaultValue={world.glossary.join("\n")}
                    className={editorInputClassName}
                    placeholder="每行一条：术语 — 含义 / 使用限制"
                  />
                </label>
                <label>
                  <span>待确认问题</span>
                  <textarea
                    name="openQuestions"
                    rows={7}
                    defaultValue={world.openQuestions.join("\n")}
                    className={editorInputClassName}
                    placeholder="每行一条：后续需要 AI 或作者补完的问题"
                  />
                </label>
              </div>
              <div className="kv-entity-form__actions">
                <button type="submit" className={primaryButtonClassName}>
                  保存世界观
                </button>
              </div>
            </GlassPanel>

          </form>
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}

