import { notFound } from "next/navigation";

import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import {
  FeatureTour,
  type FeatureTourStep,
} from "../../../../components/feature-tour";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { CanvasEditorShell } from "./canvas-editor-shell";
import type { ProjectCanvasEntity } from "./project-canvas-editor";

interface CanvasPageProps {
  params: Promise<{ projectId: string }>;
}

const canvasTourSteps: FeatureTourStep[] = [
  {
    id: "canvas-assets",
    target: "canvas-assets",
    title: "把小说档案放进画布",
    description: "搜索人物、地点、场景、章节和文档，点击即可生成可连线、可缩放的档案卡片。",
    placement: "right",
  },
  {
    id: "canvas-toolbar",
    target: "canvas-toolbar",
    title: "便签与画布操作",
    description: "除了档案卡片，还可添加便签，并使用 Tldraw 自带的选择、绘制、连线、撤销和重做。",
    placement: "bottom",
  },
  {
    id: "canvas-board",
    target: "canvas-board",
    title: "自由组织故事材料",
    description: "滚轮缩放，空白处拖动平移。所有画布文档更改都会自动保存到当前项目。",
    placement: "top",
  },
  {
    id: "canvas-status",
    target: "canvas-status",
    title: "项目级持久化",
    description: "保存状态会显示在这里；画布只在本机项目内保存，不启用实时协作。",
    placement: "top",
  },
];

function compact(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export default async function CanvasPage({ params }: CanvasPageProps) {
  const { projectId } = await params;
  const project = await loadProjectForRender(projectId);
  if (!project) notFound();

  const entities: ProjectCanvasEntity[] = [
    ...project.characters.map((item) => ({
      id: item.id,
      label: item.name,
      type: "人物" as const,
      summary: compact(item.personality || item.motivation || item.backstory),
      href: `/projects/${project.id}/characters?characterId=${item.id}`,
      accent: "#8b5cf6",
    })),
    ...project.locations.map((item) => ({
      id: item.id,
      label: item.name,
      type: "地点" as const,
      summary: compact(item.description || item.atmosphere),
      href: `/projects/${project.id}/locations?locationId=${item.id}`,
      accent: "#0f9f8f",
    })),
    ...project.scenes.map((item) => ({
      id: item.id,
      label: item.title,
      type: "场景" as const,
      summary: compact(item.context || item.conflict),
      href: `/projects/${project.id}/scenes?scene=${item.id}&mode=edit`,
      accent: "#d97706",
    })),
    ...project.chapters.map((item) => ({
      id: item.id,
      label: item.title,
      type: "章节" as const,
      summary: compact(item.summary || item.content || ""),
      href: `/projects/${project.id}/scenes?chapter=${item.id}&mode=edit`,
      accent: "#2563eb",
    })),
    ...project.workspaceItems
      .filter((item) => item.kind !== "trash")
      .map((item) => ({
        id: item.id,
        label: item.title,
        type: "文档" as const,
        summary: compact(item.body),
        href: `/projects/${project.id}/${item.kind === "note" ? "notes" : "research"}?item=${item.id}`,
        accent: item.kind === "note" ? "#db2777" : "#475569",
      })),
  ];

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="Canvas"
      leftRail={<KunProjectSidebar activeArea="canvas" project={project} />}
      tabTitle="项目画布"
      title={`${project.name} · 项目画布`}
      variant="detail"
    >
      <div className="kv-project-canvas-page">
        <GlassPanel className="kv-project-canvas-page__panel">
          <div className="kv-project-canvas-page__header">
            <div>
              <SectionLabel>Freeform Story Board</SectionLabel>
              <h2>项目画布</h2>
              <p>用自由布局、档案卡片和连线梳理人物、地点、场景与章节之间的灵感关系。</p>
            </div>
            <FeatureTour
              featureId="canvas"
              initialState={project.onboarding}
              projectId={project.id}
              promptDescription="认识档案卡片、Tldraw 工具和项目级自动保存。"
              steps={canvasTourSteps}
              title="项目画布导览"
            />
          </div>
          <CanvasEditorShell
            entities={entities}
            initialDocument={project.canvasDocument}
            projectId={project.id}
            themeMode={project.theme.mode}
          />
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}
