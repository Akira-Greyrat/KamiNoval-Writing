"use client";

import Link from "next/link";
import { useState } from "react";
import { MixerHorizontalIcon } from "@radix-ui/react-icons";

import { DEFAULT_WORKSPACE_ID, DEFAULT_WORKSPACE_NAME, type ProjectData, type WorkspaceConfig } from "@kaminoval/domain";

import { navigateDesktopDocumentLink } from "../lib/desktop-native-navigation";
import { WorkspaceProjectContextLink } from "./workspace-project-context-link";
import { WorkspaceRootContextLink } from "./workspace-root-context-link";
import { WorkspaceCreateButton } from "./workspace-create-button";

type WorkspaceArea = "projects";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function displayName(value: string, fallback: string) {
  return value.trim() || fallback;
}

export function KunWorkspaceSidebar({
  activeArea,
  projects,
  activeWorkspaceId,
  workspaces,
}: {
  activeArea: WorkspaceArea;
  projects: ProjectData[];
  activeWorkspaceId?: string;
  workspaces?: Array<Pick<WorkspaceConfig, "id" | "name">>;
}) {
  const [collapsedWorkspaceIds, setCollapsedWorkspaceIds] = useState<Record<string, boolean>>({});
  const resolvedWorkspaces = workspaces?.length
    ? workspaces
    : [{ id: DEFAULT_WORKSPACE_ID, name: DEFAULT_WORKSPACE_NAME }];
  const resolvedActiveWorkspaceId = activeWorkspaceId && resolvedWorkspaces.some((workspace) => workspace.id === activeWorkspaceId)
    ? activeWorkspaceId
    : resolvedWorkspaces[0]!.id;

  return (
    <aside
      className="kv-kun-writing-sidebar kv-kun-project-sidebar"
      onClickCapture={navigateDesktopDocumentLink}
    >
      <div className="kv-kun-writing-sidebar__mode-tabs kv-kun-writing-sidebar__mode-tabs--single" aria-label="项目目录">
        <Link
          href="/projects"
          className={joinClassNames(
            "kv-kun-writing-sidebar__mode-tab",
            "kv-kun-writing-sidebar__mode-tab--single",
            activeArea === "projects" && "kv-kun-writing-sidebar__mode-tab--active",
          )}
          aria-current={activeArea === "projects" ? "page" : undefined}
        >
          <span aria-hidden="true">&lt;/&gt;</span>
          <span>项目目录</span>
        </Link>
      </div>

      <div className="kv-kun-writing-sidebar__commands">
        <Link href="/projects#create-project" className="kv-kun-writing-sidebar__command">
          <span aria-hidden="true">+</span>
          <span>新建项目</span>
        </Link>
      </div>

      <section className="kv-kun-writing-sidebar__tree" aria-label="全局工作区">
        <div className="kv-kun-writing-sidebar__section-heading">
          <span>全局工作区</span>
          <WorkspaceCreateButton />
        </div>

        {resolvedWorkspaces.map((workspace) => {
          const workspaceProjects = projects.filter((project) => project.workspaceId === workspace.id);
          const workspaceName = displayName(workspace.name, DEFAULT_WORKSPACE_NAME);
          const projectsId = `workspace-projects-${workspace.id}`;
          const expanded = !collapsedWorkspaceIds[workspace.id];
          return (
            <div className="kv-kun-writing-sidebar__workspace kv-kun-writing-sidebar__workspace--global" key={workspace.id}>
              <WorkspaceRootContextLink
                active={workspace.id === resolvedActiveWorkspaceId}
                expanded={expanded}
                href="/projects"
                name={workspaceName}
                onToggle={() => setCollapsedWorkspaceIds((current) => ({
                  ...current,
                  [workspace.id]: !current[workspace.id],
                }))}
                projectCount={workspaceProjects.length}
                projectsId={projectsId}
                workspaceId={workspace.id}
                workspaces={resolvedWorkspaces}
              />

              <div
                id={projectsId}
                className={`kv-kun-writing-sidebar__workspace-projects${expanded ? "" : " is-collapsed"}`}
                aria-label={`${workspaceName} 下的项目`}
                aria-hidden={!expanded}
                role="group"
                hidden={!expanded}
              >
                <div className="kv-kun-writing-sidebar__files">
                  {workspaceProjects.map((project) => (
                    <WorkspaceProjectContextLink
                      key={project.id}
                      href={`/projects/${project.id}`}
                      label={displayName(project.name, "未命名项目")}
                      projectId={project.id}
                      workspaceId={workspace.id}
                      workspaces={resolvedWorkspaces}
                    />
                  ))}
                  {workspaceProjects.length === 0 ? (
                    <Link href="/projects#create-project" className="kv-kun-writing-sidebar__file kv-kun-writing-sidebar__file--empty">
                      <span aria-hidden="true">＋</span>
                      <span>创建第一个项目</span>
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <div className="kv-kun-writing-sidebar__footer">
        <Link href="/settings/ai" className="kv-kun-writing-sidebar__footer-link">
          <MixerHorizontalIcon aria-hidden="true" />
          <span>设置</span>
        </Link>
      </div>
    </aside>
  );
}
