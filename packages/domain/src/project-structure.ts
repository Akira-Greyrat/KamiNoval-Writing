import type { Chapter } from "./models/chapter";
import type { ProjectData } from "./models/project";
import type { Scene } from "./models/scene";
import { normalizeSnowflakeData } from "./models/snowflake";

function defaultChapterId(index: number) {
  return `chapter_${index + 1}`;
}

export function getChapterDisplayTitle(
  chapter: Pick<Chapter, "title"> | null | undefined,
  index: number,
) {
  const title = chapter?.title?.trim();

  return title && title.length > 0 ? title : `第${index + 1}章`;
}

function createFallbackChapter(index: number): Chapter {
  return {
    id: defaultChapterId(index),
    title: `第${index + 1}章`,
    summary: "",
    sceneIds: [],
  };
}

function buildBaseChapters(project: ProjectData): Chapter[] {
  const existingChapters = project.chapters ?? [];
  const sections = project.snowflake.stage6SynopsisSections;

  if (sections.length > 0) {
    return sections.map((section, index) => {
      const existingChapter =
        existingChapters.find(
          (entry) => entry.sourceStage6SectionId === section.id,
        ) ?? existingChapters[index];

      return {
        id: existingChapter?.id ?? `chapter_${section.id}`,
        title: section.title || existingChapter?.title || `第${index + 1}章`,
        summary: section.summary || existingChapter?.summary || "",
        sourceStage6SectionId: section.id,
        sceneIds: [],
      };
    });
  }

  if (existingChapters.length > 0) {
    return existingChapters.map((chapter, index) => ({
      ...chapter,
      title: chapter.title || `第${index + 1}章`,
      summary: chapter.summary ?? "",
      sceneIds: [],
    }));
  }

  // A blank project must remain blank. The old fallback made every newly
  // created project look as if it already owned a first chapter, even before
  // the author had planned an act or generated prose. Scenes still need a
  // chapter container when recovering older, scene-only project data.
  return project.scenes.length > 0 ? [createFallbackChapter(0)] : [];
}

function resolveSceneChapterId(
  scene: Scene,
  index: number,
  project: ProjectData,
  chapters: Chapter[],
) {
  const existingChapterId = scene.chapterId?.trim();

  if (
    existingChapterId &&
    chapters.some((chapter) => chapter.id === existingChapterId)
  ) {
    return existingChapterId;
  }

  const chapterBySectionId = new Map(
    chapters
      .filter((chapter) => chapter.sourceStage6SectionId)
      .map((chapter) => [chapter.sourceStage6SectionId as string, chapter.id]),
  );
  const stage7Card = project.snowflake.stage7SceneList[index];

  if (stage7Card?.sourceStage6SectionId) {
    const chapterId = chapterBySectionId.get(stage7Card.sourceStage6SectionId);

    if (chapterId) {
      return chapterId;
    }
  }

  return chapters[0]?.id ?? createFallbackChapter(0).id;
}

export function normalizeProjectStructure(project: ProjectData): ProjectData {
  const projectWithSnowflake = {
    ...project,
    novelAgentResults: project.novelAgentResults.map((result) => ({
      ...result,
      options: result.options.map((option) => ({
        ...option,
        longLineChanges: option.longLineChanges?.slice(0, 8),
      })),
    })),
    snowflake: normalizeSnowflakeData(project.snowflake),
  };
  const chapters = buildBaseChapters(projectWithSnowflake);
  const chapterIndex = new Map(
    chapters.map((chapter) => [chapter.id, chapter]),
  );
  const scenes = projectWithSnowflake.scenes.map((scene, index) => {
    const chapterId = resolveSceneChapterId(
      scene,
      index,
      projectWithSnowflake,
      chapters,
    );
    const chapter = chapterIndex.get(chapterId);

    if (chapter && !chapter.sceneIds.includes(scene.id)) {
      chapter.sceneIds.push(scene.id);
    }

    return {
      ...scene,
      chapterId,
    };
  });

  return {
    ...projectWithSnowflake,
    chapters,
    scenes,
  };
}
