import { notFound, redirect } from "next/navigation";

import type { ProjectWorkspaceItem } from "@kaminoval/domain";
import { WorkbenchShell } from "@kaminoval/ui";

import { getStorage } from "../../../lib/storage";
import { InspirationCardBoard } from "./inspiration-card-board";
import { KunProjectSidebar } from "./kun-project-sidebar";
import { ResearchWorkspace } from "./research-workspace";
import { TrashItemList } from "./trash-item-list";

type ProjectShelfRoute = "notes" | "research" | "trash";

interface ProjectShelfPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams?: Promise<{
    demo?: string;
    edit?: string;
    item?: string;
  }>;
  shelf: ProjectShelfRoute;
}

interface BinderEntry {
  body: string;
  href: string;
  id: string;
  label: string;
  meta: string;
  sourceType?: ProjectWorkspaceItem["sourceType"];
  tags?: string[];
  title: string;
  type: string;
  workspaceItem?: ProjectWorkspaceItem;
}

const shelfCopy: Record<
  ProjectShelfRoute,
  {
    eyebrow: string;
    title: string;
    description: string;
    emptyTitle: string;
    emptyDescription: string;
  }
> = {
  notes: {
    eyebrow: "Notes",
    title: "灵感笔记",
    description: "收纳临时想法、句子碎片、对白和还没想明白的设想。",
    emptyTitle: "还没有笔记",
    emptyDescription: "可以先记下一句对白、一个画面或尚未命名的念头。",
  },
  research: {
    eyebrow: "Research",
    title: "研究资料",
    description: "集中管理写作参考、世界观资料、角色索引、地点索引和场景线索。",
    emptyTitle: "资料库正在整理",
    emptyDescription: "导入本地 Markdown 或 TXT，也可以从角色、地点和场景索引进入。",
  },
  trash: {
    eyebrow: "Trash",
    title: "废纸篓",
    description: "暂存被移除但可能还会找回的草稿、设定和片段。",
    emptyTitle: "废纸篓为空",
    emptyDescription: "删除的角色、地点和归档条目会先进入这里，可恢复或永久删除。",
  },
};

async function restoreWorkspaceItemsAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const itemIds = Array.from(
    new Set(
      formData
        .getAll("itemId")
        .map((value) => String(value).trim())
        .filter(Boolean),
    ),
  );
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const now = new Date().toISOString();

  for (const itemId of itemIds) {
    const itemIndex = project.workspaceItems.findIndex((entry) => entry.id === itemId);
    const item = project.workspaceItems[itemIndex];

    if (!item || item.kind !== "trash") {
      continue;
    }

    if (item.restoreData?.type === "character") {
      const restoredCharacter = item.restoreData.character;

      if (!project.characters.some((character) => character.id === restoredCharacter.id)) {
        project.characters.unshift(restoredCharacter);
      }

      project.scenes = project.scenes.map((scene) => {
        const sceneCharacters = item.restoreData?.type === "character"
          ? item.restoreData.sceneCharacters
              .filter((entry) => entry.sceneId === scene.id)
              .map((entry) => entry.character)
          : [];
        const missingCharacters = sceneCharacters.filter(
          (entry) => !scene.characters.some((sceneCharacter) => sceneCharacter.characterId === entry.characterId),
        );

        return missingCharacters.length > 0
          ? {
              ...scene,
              characters: [...scene.characters, ...missingCharacters],
            }
          : scene;
      });

      project.workspaceItems.splice(itemIndex, 1);
      continue;
    }

    if (item.restoreData?.type === "location") {
      const restoredLocation = item.restoreData.location;
      const relatedSceneIds = new Set(item.restoreData.sceneIds);

      if (!project.locations.some((location) => location.id === restoredLocation.id)) {
        project.locations.unshift(restoredLocation);
      }

      project.scenes = project.scenes.map((scene) =>
        relatedSceneIds.has(scene.id) && !scene.locationId
          ? {
              ...scene,
              locationId: restoredLocation.id,
            }
          : scene,
      );

      project.workspaceItems.splice(itemIndex, 1);
      continue;
    }

    item.kind = item.archivedFromKind ?? "note";
    item.archivedFromKind = undefined;
    item.modifiedAt = now;
  }
  project.modifiedAt = now;

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/trash`);
}

async function deleteWorkspaceItemsAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const itemIds = new Set(
    formData
      .getAll("itemId")
      .map((value) => String(value).trim())
      .filter(Boolean),
  );
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  project.workspaceItems = project.workspaceItems.filter((entry) => !itemIds.has(entry.id));
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/trash`);
}

function summarize(value: string, fallback: string, max = 100) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > max ? `${normalized.slice(0, max - 3)}...` : normalized;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "未知时间";
  }

  return date.toLocaleDateString("zh-CN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const LEGACY_INSPIRATION_SEED_TITLES = new Set([
  "雨夜的钟塔",
  "修理室里的时间",
  "关于名字的对话",
  "第十三响",
]);

function isLegacyInspirationSeed(item: { body: string; title: string }) {
  return LEGACY_INSPIRATION_SEED_TITLES.has(item.title.trim());
}

export async function ProjectShelfPage({ params, searchParams, shelf }: ProjectShelfPageProps) {
  const { projectId } = await params;
  const { edit: requestedEdit, item: requestedItemId } = searchParams ? await searchParams : {};
  const project = await getStorage().loadProject(projectId);

  if (!project) {
    notFound();
  }

  const copy = shelfCopy[shelf];
  // These cards were installed as an old demo payload. Do not delete the
  // records from disk, but never present them as a user's inspiration.
  const noteItems = project.workspaceItems.filter(
    (item) => item.kind === "note" && !isLegacyInspirationSeed(item),
  );
  const researchWorkspaceItems = project.workspaceItems.filter(
    (item) =>
      item.kind === "research" &&
      item.id !== "research-built-in-jump-cut" &&
      item.id !== "research-built-in-rhythm",
  );
  const trashItems = project.workspaceItems.filter((item) => item.kind === "trash");

  const noteEntries: BinderEntry[] = noteItems.map((item) => ({
    body: item.body,
    href: `/projects/${project.id}/notes?item=${item.id}`,
    id: item.id,
    label: "笔记",
    meta: formatDate(item.modifiedAt),
    sourceType: item.sourceType,
    tags: item.tags,
    title: item.title || "未命名笔记",
    type: "Note",
    workspaceItem: item,
  }));

  const researchEntries: BinderEntry[] = researchWorkspaceItems.map((item) => ({
      body: item.body,
      href: `/projects/${project.id}/research?item=${item.id}`,
      id: item.id,
      label: "资料",
      meta: formatDate(item.modifiedAt),
      sourceType: item.sourceType,
      title: item.title || "未命名资料",
      type: "Research",
      workspaceItem: item,
    }));

  const trashEntries: BinderEntry[] = trashItems.map((item) => ({
    body: item.body,
    href: `/projects/${project.id}/trash?item=${item.id}`,
    id: item.id,
    label: item.archivedFromKind === "research" ? "资料" : "笔记",
    meta: formatDate(item.modifiedAt),
    sourceType: item.sourceType,
    title: item.title || "废纸篓条目",
    type: "Trash",
    workspaceItem: item,
  }));

  const entries = shelf === "notes"
    ? noteEntries
    : shelf === "research"
      ? researchEntries
      : trashEntries;
  const selectedEntry =
    entries.find((entry) => entry.id === requestedItemId) ??
    entries.find((entry) => entry.workspaceItem) ??
    entries[0] ??
    null;

  return (
    <WorkbenchShell
      className={`kv-project-workbench kv-project-workbench--shelf kv-project-workbench--kun${
        shelf === "research" || shelf === "notes" ? " kv-project-workbench--reader" : ""
      }`}
      description=""
      eyebrow={copy.eyebrow}
      leftRail={
        <KunProjectSidebar
          activeArea={shelf}
          activeWorkspaceItemId={
            selectedEntry && requestedItemId && selectedEntry.id === requestedItemId
              ? selectedEntry.id
              : null
          }
          project={project}
        />
      }
      tabTitle={selectedEntry?.title || copy.title}
      title={`${project.name} · ${copy.title}`}
      variant="detail"
    >
      <div className={`kv-shelf-workspace kv-shelf-workspace--${shelf}`}>
        {shelf === "notes" ? (
          <InspirationCardBoard
            entries={entries.map((entry) => ({
              body: entry.body,
              href: entry.href,
              id: entry.id,
              kind: entry.workspaceItem?.kind === "note" ? "note" : undefined,
              meta: entry.meta,
              projectId: project.id,
              tags: entry.tags,
              title: entry.title,
            }))}
            projectId={project.id}
          />
        ) : shelf === "trash" ? (
          <TrashItemList
            deleteAction={deleteWorkspaceItemsAction}
            emptyDescription={copy.emptyDescription}
            emptyTitle={copy.emptyTitle}
            items={entries
              .filter((entry) => entry.workspaceItem)
              .map((entry) => ({
                body: entry.body,
                id: entry.workspaceItem!.id,
                label: entry.label,
                meta: entry.meta,
                title: entry.title,
              }))}
            projectId={project.id}
            restoreAction={restoreWorkspaceItemsAction}
          />
        ) : shelf === "research" ? (
          <ResearchWorkspace
            initialEditing={requestedEdit === "1"}
            projectId={project.id}
            item={selectedEntry?.workspaceItem ? {
              body: selectedEntry.workspaceItem.body,
              id: selectedEntry.workspaceItem.id,
              modifiedAt: selectedEntry.workspaceItem.modifiedAt,
              title: selectedEntry.workspaceItem.title,
            } : null}
          />
        ) : selectedEntry ? (
          <div className="kv-shelf-focus">
            <div className="kv-shelf-focus__header">
              <div>
                <h3>{selectedEntry.title}</h3>
                <p>{selectedEntry.meta} · {selectedEntry.type}</p>
              </div>
            </div>
            <p className="kv-shelf-focus__body">{summarize(selectedEntry.body, "这里还没有正文内容。", 1400)}</p>
          </div>
        ) : null}
      </div>
    </WorkbenchShell>
  );
}
