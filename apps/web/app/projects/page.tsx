import Link from "next/link";

import { createEmptyProject, createEmptyWorkspace } from "@kaminoval/domain";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import {
  getProjectEmptyStateMessage,
  getProjectProgressLabel,
  getProjectStatusLabel,
  summarizeProjectCounts,
} from "../../lib/project-summary";
import { getStorage } from "../../lib/storage";
import { getControlWorkbenchTheme } from "../../lib/workbench-theme";
import { KunWorkspaceSidebar } from "../workspace-sidebar";
import { ProjectCreateDialog } from "./project-create-dialog";
import { ProjectLibraryActions } from "./project-library-actions";
import { TutorialExternalLink } from "./tutorial-external-link";

// Project metadata lives in the active local workspace. Rendering this page at
// build time would bake the build machine's sample library into every desktop
// sidecar, so it must always be resolved by the running sidecar.
export const dynamic = "force-dynamic";

async function createProjectAction(formData: FormData) {
  "use server";

  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const genre = String(formData.get("genre") ?? "").trim();

  const storage = getStorage();
  let workspace = await storage.loadWorkspaceConfig();

  if (!workspace) {
    workspace = createEmptyWorkspace();
    await storage.saveWorkspaceConfig(workspace);
  }
  const project = createEmptyProject({
    name: name || "未命名项目",
    description,
    genre,
    workspaceId: workspace.id,
  });

  await storage.saveProject(project);
  return { redirectTo: "/projects" };
}

function formatProjectDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "未知时间";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function getProjectSummary(value: string) {
  const normalized = value.trim();

  if (!normalized) {
    return "这部作品还没有填写简介。";
  }

  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}

export default async function ProjectsPage() {
  const storage = getStorage();
  const workspace = (await storage.loadWorkspaceConfig()) ?? createEmptyWorkspace();
  const workspaceRegistry = await storage.loadWorkspaceRegistry();
  const listedProjects = await storage.listProjects();
  const loadedProjects = await Promise.all(
    listedProjects.map(async (project) => storage.loadProject(project.id)),
  );
  const projects = loadedProjects.filter((project) => project !== null);
  const sortedProjects = projects.filter((project) => project.workspaceId === workspace.id).sort(
    (left, right) => new Date(right.modifiedAt).getTime() - new Date(left.modifiedAt).getTime(),
  );
  const libraryTheme = getControlWorkbenchTheme("projects");
  const totalCharacters = sortedProjects.reduce((total, project) => total + project.characters.length, 0);
  const totalScenes = sortedProjects.reduce((total, project) => total + project.scenes.length, 0);

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun kv-project-workbench--library"
      description=""
      eyebrow={libraryTheme.eyebrow}
      headerActions={
        <>
          <Link href="/settings/ai" className="kv-kun-topbar-pill">
            设置
          </Link>
        </>
      }
      leftRail={<KunWorkspaceSidebar activeArea="projects" projects={projects} activeWorkspaceId={workspace.id} workspaces={workspaceRegistry?.workspaces ?? [workspace]} />}
      title={libraryTheme.title}
      variant="control"
    >
      <div className="kv-project-library">
        <section className="kv-project-library__toolbar" aria-label="项目库操作">
          <div className="kv-project-library__toolbar-copy">
            <SectionLabel>项目列表</SectionLabel>
            <h2>全部故事工作区</h2>
            <p>
              {sortedProjects.length > 0
                ? `共 ${sortedProjects.length} 个项目，${totalCharacters} 个角色，${totalScenes} 个场景。`
                : getProjectEmptyStateMessage()}
            </p>
          </div>
          <div className="kv-project-library__toolbar-actions">
            <TutorialExternalLink />
            <ProjectCreateDialog action={createProjectAction} workspaceName={workspace.name} />
          </div>
        </section>

        <section className="kv-project-library__list" aria-label="项目列表">
          {sortedProjects.length === 0 ? (
            <GlassPanel className="kv-project-library__empty border-dashed">
              <SectionLabel>空项目库</SectionLabel>
              <h2 className="font-[family-name:var(--font-kv-display)] text-2xl font-medium text-slate-50">
                还没有项目
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">
                先创建一个故事工作区，项目列表会在这里按更新时间展示。
              </p>
            </GlassPanel>
          ) : (
            sortedProjects.map((project) => {
              const counts = summarizeProjectCounts({
                characters: project.characters.length,
                scenes: project.scenes.length,
                locations: project.locations.length,
              });

              return (
                <article key={project.id} className="kv-project-library-row">
                  <div className="kv-project-library-row__main">
                    <div className="kv-project-library-row__eyebrow">
                      <span>{getProjectStatusLabel(project.status)}</span>
                      <span>{project.genre || "未设置题材"}</span>
                      <span>更新于 {formatProjectDate(project.modifiedAt)}</span>
                    </div>
                    <h3>
                      <Link href={`/projects/${project.id}`}>{project.name || "未命名项目"}</Link>
                    </h3>
                    <p>{getProjectSummary(project.description)}</p>
                    <span className="kv-project-library-row__progress">
                      {getProjectProgressLabel(project.snowflake.currentStage)}
                    </span>
                  </div>

                  <div className="kv-project-library-row__stats" aria-label={`${project.name} 统计`}>
                    {counts.map((card) => (
                      <div key={card.label}>
                        <span>{card.label}</span>
                        <strong>{card.value}</strong>
                      </div>
                    ))}
                  </div>

                  <ProjectLibraryActions
                    description={project.description}
                    genre={project.genre}
                    name={project.name || "未命名项目"}
                    projectId={project.id}
                    status={project.status}
                  />
                </article>
              );
            })
          )}
        </section>
      </div>
    </WorkbenchShell>
  );
}
