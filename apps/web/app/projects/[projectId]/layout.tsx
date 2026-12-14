import type { ReactNode } from "react";
import { normalizeProjectTheme } from "@kaminoval/domain";
import { notFound } from "next/navigation";

import { loadProjectForRender } from "../../../lib/project-loader";
import { ProjectThemeScope } from "./project-theme-scope";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  return (
    <ProjectThemeScope projectId={projectId} theme={normalizeProjectTheme(project.theme)}>
      {children}
    </ProjectThemeScope>
  );
}
