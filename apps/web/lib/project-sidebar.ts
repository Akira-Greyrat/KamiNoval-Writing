import { getChapterDisplayTitle } from "@kaminoval/domain";
import type { Chapter, Location, ProjectData } from "@kaminoval/domain";

export interface ProjectSidebarChildItem {
  active?: boolean;
  href: string;
  icon?: string;
  label: string;
  meta?: string;
}

export interface ProjectSidebarChildGroup {
  items: ProjectSidebarChildItem[];
  parentLabel: string;
}

function summarize(value: string, fallback: string) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > 32 ? `${normalized.slice(0, 29)}...` : normalized;
}

function chapterHref(project: ProjectData, chapter: Chapter) {
  const firstSceneId = chapter.sceneIds[0];

  if (firstSceneId) {
    return `/projects/${project.id}/scenes?chapter=${chapter.id}&scene=${firstSceneId}&mode=edit`;
  }

  return `/projects/${project.id}/scenes?chapter=${chapter.id}`;
}

function locationHref(projectId: string, locationId: string) {
  return `/projects/${projectId}/locations?locationId=${locationId}`;
}

function getChapterSidebarMeta(project: ProjectData, chapter: Chapter) {
  if (chapter.sceneIds.length === 0) {
    return "待补场景";
  }

  if (chapter.sceneIds.length === 1) {
    const linkedScene = project.scenes.find((scene) => scene.id === chapter.sceneIds[0]);

    if (linkedScene?.title?.trim()) {
      return summarize(linkedScene.title, "待补场景");
    }
  }

  return `${chapter.sceneIds.length} 个场景`;
}

export function getActiveChapter(
  project: ProjectData,
  requestedChapterId?: string | null,
  requestedSceneId?: string | null,
): Chapter | null {
  if (requestedChapterId) {
    const matchedChapter = project.chapters.find((chapter) => chapter.id === requestedChapterId);

    if (matchedChapter) {
      return matchedChapter;
    }
  }

  if (requestedSceneId) {
    const matchedScene = project.scenes.find((scene) => scene.id === requestedSceneId);

    if (matchedScene?.chapterId) {
      const matchedChapter = project.chapters.find((chapter) => chapter.id === matchedScene.chapterId);

      if (matchedChapter) {
        return matchedChapter;
      }
    }
  }

  return project.chapters[0] ?? null;
}

export function buildChapterSidebarGroup(
  project: ProjectData,
  activeChapterId?: string | null,
): ProjectSidebarChildGroup | null {
  if (project.chapters.length === 0) {
    return null;
  }

  return {
    items: project.chapters.map((chapter, index) => ({
      href: chapterHref(project, chapter),
      icon: `${index + 1}`,
      label: getChapterDisplayTitle(chapter, index),
      meta: getChapterSidebarMeta(project, chapter),
      active: chapter.id === activeChapterId,
    })),
    parentLabel: "篇章",
  };
}

export function buildCharacterSidebarGroup(
  project: ProjectData,
  activeCharacterId?: string | null,
): ProjectSidebarChildGroup | null {
  if (project.characters.length === 0) {
    return null;
  }

  return {
    items: project.characters.map((character) => ({
      href: `/projects/${project.id}/characters?characterId=${character.id}`,
      icon: (character.name || "角").slice(0, 1),
      label: character.name || "新角色",
      meta: summarize(character.motivation, "补充角色驱动"),
      active: character.id === activeCharacterId,
    })),
    parentLabel: "角色",
  };
}

function getRelatedSceneCount(project: ProjectData, location: Location) {
  return project.scenes.filter((scene) => scene.locationId === location.id).length;
}

export function buildLocationSidebarGroup(
  project: ProjectData,
  activeLocationId?: string | null,
): ProjectSidebarChildGroup | null {
  if (project.locations.length === 0) {
    return null;
  }

  return {
    items: project.locations.map((location) => {
      const relatedSceneCount = getRelatedSceneCount(project, location);

      return {
        href: locationHref(project.id, location.id),
        icon: "地",
        label: location.name || "新场地",
        meta:
          relatedSceneCount > 0
            ? `${relatedSceneCount} 个关联场景`
            : summarize(location.atmosphere || location.description, "补充场地氛围"),
        active: location.id === activeLocationId,
      };
    }),
    parentLabel: "场地",
  };
}

export function buildProjectSidebarGroups(
  project: ProjectData,
  options?: {
    activeChapterId?: string | null;
    activeCharacterId?: string | null;
    activeLocationId?: string | null;
  },
): ProjectSidebarChildGroup[] {
  return [
    buildChapterSidebarGroup(project, options?.activeChapterId),
    buildCharacterSidebarGroup(project, options?.activeCharacterId),
    buildLocationSidebarGroup(project, options?.activeLocationId),
  ].filter((group): group is ProjectSidebarChildGroup => Boolean(group));
}
