import { notFound, redirect } from "next/navigation";

import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import {
  FeatureTour,
  type FeatureTourStep,
} from "../../../../components/feature-tour";
import {
  parseDesktopImagePath,
  storeProjectImageAsset,
} from "../../../../lib/project-asset-upload";
import { getStorage } from "../../../../lib/storage";
import { ImageUploadButton } from "../image-upload-button";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { NarrativeMapEditor } from "../world/narrative-map-editor";

interface ProjectMapPageProps {
  params: Promise<{ projectId: string }>;
}

const mapTourSteps: FeatureTourStep[] = [
  {
    id: "map-toolbar",
    target: "map-toolbar",
    title: "选择地图工具",
    description: "在这里切换选择、平移、地点标记、区域、文字、背景和图层。",
    placement: "top",
  },
  {
    id: "map-canvas",
    target: "map-canvas",
    title: "在地图上组织世界",
    description: "滚轮缩放；使用平移工具拖动画布。所有对象都会保存在地图原图的相对坐标中。",
    placement: "top",
  },
];

async function saveMapBackgroundAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const desktopImagePath = parseDesktopImagePath(
    formData.get("desktopImagePath"),
  );
  const uploadedPath =
    desktopImagePath ??
    (await storeProjectImageAsset({
      entityId: "world-map",
      file: formData.get("image"),
      projectId,
      scope: "worldbuilding",
    }));

  if (uploadedPath) {
    const now = new Date().toISOString();
    project.worldbuilding = {
      ...project.worldbuilding,
      mapImagePath: uploadedPath,
      mapDocument: {
        ...project.worldbuilding.mapDocument,
        imagePath: uploadedPath,
        modifiedAt: now,
      },
      modifiedAt: now,
    };
    project.modifiedAt = now;
    await storage.saveProject(project);
  }

  redirect(`/projects/${projectId}/map`);
}

export default async function ProjectMapPage({
  params,
}: ProjectMapPageProps) {
  const { projectId } = await params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const mapDocument = project.worldbuilding.mapDocument;
  const imagePath = mapDocument.imagePath || project.worldbuilding.mapImagePath;

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun kv-project-workbench--spatial"
      description=""
      eyebrow="World Map"
      leftRail={<KunProjectSidebar activeArea="map" project={project} />}
      title={`${project.name} · 世界地图`}
      variant="detail"
    >
      <div className="kv-map-page">
        <GlassPanel className="kv-map-workbench">
          <header className="kv-map-workbench__header">
            <div>
              <SectionLabel>World Map</SectionLabel>
              <h2>世界地图</h2>
              <p>在同一张底图上组织地点、区域、路线与文字线索。</p>
            </div>
            <FeatureTour
              featureId="map"
              initialState={project.onboarding}
              projectId={project.id}
              promptDescription="用一分钟认识地图工具；你可以稍后从右上角再次启动。"
              steps={mapTourSteps}
              title="世界地图导览"
            />
          </header>

          <form
            action={saveMapBackgroundAction}
            className="kv-map-workbench__form"
            id="map-background-form"
          >
            <input type="hidden" name="projectId" value={project.id} />
            <ImageUploadButton
              className="kv-world-map__upload"
              entityId="world-map"
              formId="map-background-form"
              label={imagePath ? "替换地图" : "上传地图"}
              projectId={project.id}
              scope="worldbuilding"
              title="上传世界地图（JPG、PNG、WEBP 或 GIF，最大 5MB）"
            />
          </form>

          <NarrativeMapEditor
            imagePath={imagePath}
            locations={project.locations.map((location) => ({
              id: location.id,
              name: location.name,
            }))}
            mapDocument={mapDocument}
            projectId={project.id}
            projectName={project.name}
          />
        </GlassPanel>
      </div>
    </WorkbenchShell>
  );
}
