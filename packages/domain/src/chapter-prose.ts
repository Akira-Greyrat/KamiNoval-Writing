import type { Chapter } from "./models/chapter";
import type { ProjectData } from "./models/project";
import type { Scene } from "./models/scene";

function plainTextFromRichContent(value: string | undefined) {
  return (value ?? "")
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<\/p\s*>/giu, "\n\n")
    .replace(/<[^>]+>/gu, "")
    .replace(/&nbsp;/giu, " ")
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/\r\n?/gu, "\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function sceneBody(scene: Scene) {
  return scene.context.trim() || plainTextFromRichContent(scene.richContent);
}

function scenesForChapter(project: ProjectData, chapter: Chapter) {
  const sceneById = new Map(project.scenes.map((scene) => [scene.id, scene]));
  const seen = new Set<string>();
  const scenes: Scene[] = [];

  for (const sceneId of chapter.sceneIds) {
    const scene = sceneById.get(sceneId);
    if (!scene || seen.has(scene.id)) continue;
    seen.add(scene.id);
    scenes.push(scene);
  }

  for (const scene of project.scenes) {
    if (scene.chapterId !== chapter.id || seen.has(scene.id)) continue;
    seen.add(scene.id);
    scenes.push(scene);
  }

  return scenes;
}

/**
 * Materializes the export/report chapter body from the text currently shown in
 * its ordered scene editors. Scene text remains the authoring source of truth.
 */
export function syncChapterContentFromScenes(
  project: ProjectData,
  chapterId: string,
) {
  const chapter = project.chapters.find((candidate) => candidate.id === chapterId);
  if (!chapter) return false;

  const content = scenesForChapter(project, chapter)
    .map(sceneBody)
    .filter(Boolean)
    .join("\n\n");
  const previous = chapter.content?.trim() ?? "";

  if (previous === content) return false;

  if (content) {
    chapter.content = content;
  } else {
    delete chapter.content;
  }

  return true;
}

/** Synchronizes every materialized chapter body from its scene editors. */
export function syncProjectChapterContentsFromScenes(project: ProjectData) {
  let changed = false;

  for (const chapter of project.chapters) {
    changed = syncChapterContentFromScenes(project, chapter.id) || changed;
  }

  return changed;
}
