import { notFound } from "next/navigation";

import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { loadProjectForRender } from "../../../../lib/project-loader";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { CharacterForceGraph } from "./character-force-graph";

interface CharacterRelationsPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    characterId?: string;
  }>;
}

export default async function CharacterRelationsPage({
  params,
  searchParams,
}: CharacterRelationsPageProps) {
  const { projectId } = await params;
  const { characterId } = await searchParams;
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const initialCharacterId = characterId
    ? project.characters.some((character) => character.id === characterId)
      ? characterId
      : undefined
    : undefined;

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="关系星图"
      leftRail={
        <KunProjectSidebar
          activeArea="relations"
          activeCharacterId={initialCharacterId}
          project={project}
        />
      }
      title={`${project.name} · 角色关系星图`}
      variant="detail"
    >
      <div className="kv-relation-page">
        <GlassPanel className="kv-relation-page__panel">
          <div className="kv-relation-page__header">
            <div>
              <SectionLabel>Relationship Atlas</SectionLabel>
              <h2>角色关系星图</h2>
              <p>拖拽节点拉开人物张力，锁定中心角色后只保留直接相关人物，让亲缘、敌对与暧昧关系在同一张动态星图里浮现。</p>
            </div>
            <div className="kv-relation-page__legend" aria-label="关系线型说明">
              <span className="kv-relation-page__legend-item kv-relation-page__legend-item--family">
                亲人
              </span>
              <span className="kv-relation-page__legend-item kv-relation-page__legend-item--hostile">
                敌对
              </span>
              <span className="kv-relation-page__legend-item kv-relation-page__legend-item--ambiguous">
                暧昧
              </span>
            </div>
          </div>
          <CharacterForceGraph
            characters={project.characters}
            initialCharacterId={initialCharacterId}
            projectId={project.id}
          />
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}
