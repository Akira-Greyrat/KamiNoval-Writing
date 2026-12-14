import { notFound } from "next/navigation";

import { WorkbenchShell } from "@kaminoval/ui";

import { loadProjectForRender } from "../../../../lib/project-loader";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { MarketClient } from "./market-client";

interface MarketPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function MarketPage({ params }: MarketPageProps) {
  const { projectId } = await params;
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun kv-market-workbench"
      eyebrow="本地资源"
      leftRail={<KunProjectSidebar activeArea="market" project={project} />}
      title="故事资源库"
      variant="control"
    >
      <MarketClient projectId={project.id} />
    </WorkbenchShell>
  );
}
