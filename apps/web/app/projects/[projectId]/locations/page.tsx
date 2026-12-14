import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createId } from "@kaminoval/common";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { getProjectProgressLabel } from "../../../../lib/project-summary";
import { parseDesktopImagePath, storeProjectImageAsset } from "../../../../lib/project-asset-upload";
import { createLocationTrashItem } from "../../../../lib/project-trash";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { AssetImportExportPanel } from "../asset-import-export-panel";
import { ExportLocationButton } from "./export-location-button";
import { ImageUploadButton } from "../image-upload-button";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { ProjectNodeContextLink } from "../workspace-item-context-link";

interface LocationListPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    locationId?: string;
  }>;
}

const primaryButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--dark inline-flex items-center justify-center rounded-[12px] bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500";
const secondaryButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--light inline-flex items-center justify-center rounded-[12px] border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-white";
const dangerButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--danger inline-flex items-center justify-center rounded-[12px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50";
const editorInputClassName =
  "w-full rounded-[12px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

function summarize(value: string, fallback: string) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}

function initials(value: string, fallback: string) {
  return (value.trim() || fallback).slice(0, 1);
}

function parseCommaSeparated(value: string) {
  return value
    .split(/[,\n]/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function createEmptyLocation() {
  return {
    id: createId("location"),
    name: "新地点",
    imagePath: "",
    description: "",
    atmosphere: "",
    visualTags: [],
    connectedTo: [],
  };
}

async function createLocationAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const location = createEmptyLocation();
  project.locations.unshift(location);
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/locations?locationId=${location.id}`);
}

async function saveLocationAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const location = project.locations.find((entry) => entry.id === locationId);

  if (!location) {
    notFound();
  }

  location.name = String(formData.get("name") ?? "").trim() || "新地点";
  const desktopImagePath = parseDesktopImagePath(formData.get("desktopImagePath"));
  const uploadedImagePath =
    desktopImagePath ??
    (await storeProjectImageAsset({
      entityId: location.id,
      file: formData.get("image"),
      projectId,
      scope: "locations",
    }));

  if (uploadedImagePath) {
    location.imagePath = uploadedImagePath;
  }

  location.atmosphere = String(formData.get("atmosphere") ?? "").trim();
  location.description = String(formData.get("description") ?? "").trim();
  location.visualTags = parseCommaSeparated(String(formData.get("visualTags") ?? ""));
  location.connectedTo = parseCommaSeparated(String(formData.get("connectedTo") ?? ""));
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/locations?locationId=${location.id}`);
}

async function deleteLocationAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const deletedAt = new Date().toISOString();
  const deletedLocation = project.locations.find((location) => location.id === locationId);
  const remainingLocations = project.locations.filter((location) => location.id !== locationId);

  if (deletedLocation) {
    const sceneIds = project.scenes
      .filter((scene) => scene.locationId === locationId)
      .map((scene) => scene.id);
    project.workspaceItems.unshift(createLocationTrashItem(deletedLocation, deletedAt, sceneIds));
  }

  project.locations = remainingLocations;
  project.scenes = project.scenes.map((scene) =>
    scene.locationId === locationId
      ? {
          ...scene,
          locationId: "",
        }
      : scene,
  );
  project.modifiedAt = deletedAt;

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/locations`);
}

export default async function LocationListPage({ params, searchParams }: LocationListPageProps) {
  const { projectId } = await params;
  const { locationId: requestedLocationId } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const selectedLocation = requestedLocationId
    ? project.locations.find((entry) => entry.id === requestedLocationId) ?? null
    : null;

  if (requestedLocationId && !selectedLocation) {
    notFound();
  }

  const currentStageLabel = getProjectProgressLabel(project.snowflake.currentStage);
  const relatedScenes = selectedLocation
    ? project.scenes.filter((scene) => scene.locationId === selectedLocation.id)
    : [];
  const locationById = new Map(project.locations.map((location) => [location.id, location]));
  const connectedLocationNames = selectedLocation
    ? selectedLocation.connectedTo.map((locationId) => locationById.get(locationId)?.name || locationId)
    : [];

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="地点档案"
      leftRail={
        <KunProjectSidebar activeArea="locations" activeLocationId={selectedLocation?.id} project={project} />
      }
      tabTitle={selectedLocation?.name || "地点档案"}
      title={`${project.name} · 地点`}
      variant="detail"
    >
      <div className="kv-entity-page">
        {!selectedLocation ? (
          <GlassPanel className="kv-entity-library-shell">
            <div className="kv-entity-page__header">
              <div>
                <SectionLabel>地点目录</SectionLabel>
                <h2>地点档案</h2>
                <p>用卡片维护场景空间、氛围和视觉标签，点击卡片进入详情。</p>
              </div>
              <form action={createLocationAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <button type="submit" className={primaryButtonClassName}>
                  新建地点
                </button>
              </form>
            </div>

            <div className="kv-entity-page__utility-row">
              <AssetImportExportPanel label="地点" projectId={project.id} type="locations" />
            </div>

            {project.locations.length > 0 ? (
              <div className="kv-entity-card-grid" aria-label="地点列表">
                {project.locations.map((location) => {
                  const relatedSceneCount = project.scenes.filter((scene) => scene.locationId === location.id).length;

                  return (
                    <ProjectNodeContextLink
                      key={location.id}
                      href={`/projects/${project.id}/locations?locationId=${location.id}`}
                      kind="location"
                      label={location.name || "新地点"}
                      nodeId={location.id}
                      projectId={project.id}
                      className="kv-entity-card kv-entity-card--location"
                    >
                      <span className="kv-entity-card__image" aria-hidden="true">
                        {location.imagePath?.trim() ? (
                          <img src={location.imagePath} alt="" />
                        ) : (
                          <strong>{initials(location.name, "地")}</strong>
                        )}
                      </span>
                      <span className="kv-entity-card__copy">
                        <strong>{location.name || "新地点"}</strong>
                        <em>{summarize(location.atmosphere, location.description || "等待补充地点氛围。")}</em>
                      </span>
                      <span className="kv-entity-card__meta">
                        {relatedSceneCount > 0 ? <span>{relatedSceneCount} 场景</span> : null}
                        {location.visualTags.slice(0, 2).map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </span>
                    </ProjectNodeContextLink>
                  );
                })}
              </div>
            ) : (
              <div className="kv-entity-empty">
                <strong>还没有地点</strong>
                <p>先建立一处核心场地，再把它挂到篇章画布里。</p>
              </div>
            )}
          </GlassPanel>
        ) : (
          <div key={selectedLocation.id} className="kv-entity-detail">
            <section className="kv-entity-hero kv-entity-hero--location">
              <div className="kv-entity-hero__media">
                {selectedLocation.imagePath?.trim() ? (
                  <img src={selectedLocation.imagePath} alt={selectedLocation.name || "地点图片"} />
                ) : (
                  <strong>{initials(selectedLocation.name, "地")}</strong>
                )}
                <ImageUploadButton
                  entityId={selectedLocation.id}
                  formId="kv-location-editor-form"
                  label="上传"
                  projectId={project.id}
                  scope="locations"
                  title="上传地点图片"
                />
              </div>
              <div className="kv-entity-hero__copy">
                <SectionLabel>{selectedLocation.atmosphere.trim() ? "主舞台气质" : "待补氛围"}</SectionLabel>
                <h2>{selectedLocation.name || "新地点"}</h2>
                <p>{summarize(selectedLocation.description, selectedLocation.atmosphere || "补充地点氛围、空间描写和视觉标签。")}</p>
                <div className="kv-entity-hero__chips">
                  <span>{currentStageLabel}</span>
                  {relatedScenes.length > 0 ? <span>{relatedScenes.length} 个关联场景</span> : null}
                  {selectedLocation.visualTags.slice(0, 3).map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                <div className="kv-entity-hero__facts">
                  <span>
                    <b>{relatedScenes.length}</b>
                    场景
                  </span>
                  <span>
                    <b>{selectedLocation.visualTags.length}</b>
                    标签
                  </span>
                  <span>
                    <b>{selectedLocation.connectedTo.length}</b>
                    连接
                  </span>
                </div>
              </div>
            </section>

            <div className="kv-entity-detail__grid">
              <form id="kv-location-editor-form" action={saveLocationAction} className="kv-entity-form">
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="locationId" value={selectedLocation.id} />

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>基础档案</SectionLabel>
                  <div className="kv-entity-form__grid">
                    <label>
                      <span>地点名</span>
                      <input name="name" defaultValue={selectedLocation.name} className={editorInputClassName} />
                    </label>
                    <label>
                      <span>地点氛围</span>
                      <textarea
                        name="atmosphere"
                        rows={3}
                        defaultValue={selectedLocation.atmosphere}
                        className={editorInputClassName}
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>地点描述</span>
                      <textarea
                        name="description"
                        rows={4}
                        defaultValue={selectedLocation.description}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>视觉标签</span>
                      <textarea
                        name="visualTags"
                        rows={2}
                        defaultValue={selectedLocation.visualTags.join(", ")}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>关联节点</span>
                      <textarea
                        name="connectedTo"
                        rows={2}
                        defaultValue={selectedLocation.connectedTo.join(", ")}
                        className={editorInputClassName}
                      />
                    </label>
                  </div>
                  <div className="kv-entity-form__actions">
                    <button type="submit" className={primaryButtonClassName}>
                      保存地点
                    </button>
                    <ExportLocationButton location={selectedLocation} projectId={project.id} projectName={project.name} className={secondaryButtonClassName} />
                    <button
                      type="submit"
                      formAction={deleteLocationAction}
                      className={dangerButtonClassName}
                    >
                      删除地点
                    </button>
                  </div>
                </GlassPanel>
              </form>

              <aside className="kv-entity-aside">
                <GlassPanel className="kv-entity-panel kv-entity-panel--compact">
                  <SectionLabel>空间索引</SectionLabel>
                  <div className="kv-location-intel">
                    <div>
                      <span>视觉标签</span>
                      <p>{selectedLocation.visualTags.length > 0 ? selectedLocation.visualTags.join(" / ") : "还没有视觉标签。"}</p>
                    </div>
                    <div>
                      <span>连接节点</span>
                      <p>{connectedLocationNames.length > 0 ? connectedLocationNames.join(" / ") : "还没有连接到其他地点。"}</p>
                    </div>
                    <div>
                      <span>场景用途</span>
                      <p>{relatedScenes[0]?.title || "还没有正式场景使用这个地点。"}</p>
                    </div>
                  </div>
                </GlassPanel>

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>关联场景</SectionLabel>
                  <div className="kv-entity-related-list">
                    {relatedScenes.length > 0 ? (
                      relatedScenes.slice(0, 6).map((scene) => (
                        <Link
                          key={scene.id}
                          href={`/projects/${project.id}/scenes?chapter=${scene.chapterId}&scene=${scene.id}`}
                        >
                          <strong>{scene.title || "未命名场景"}</strong>
                          <span>{summarize(scene.context, "等待补充这个地点在场景中的作用。")}</span>
                        </Link>
                      ))
                    ) : (
                      <p>这个地点还没有挂到正式场景。</p>
                    )}
                  </div>
                </GlassPanel>
              </aside>
            </div>
          </div>
        )}
      </div>
    </WorkbenchShell>
  );
}
