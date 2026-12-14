import { projectDataSchema, type ProjectData } from "@kaminoval/domain";

import { safeArchiveSegment } from "./file-names";

export interface ProjectProseTextArtifact {
  filename: string;
  text: string;
}

function normalizeLineEndings(value: string) {
  return value.replace(/\r\n?|\n/gu, "\r\n");
}

function chapterHeading(title: string, chapterNumber: number) {
  const normalizedTitle = title.trim();

  if (/^第\s*(?:\d+|[一二三四五六七八九十百千万两]+)\s*章(?:[：:]\s*|\s+)/u.test(normalizedTitle)) {
    return normalizedTitle;
  }

  return normalizedTitle
    ? `第 ${chapterNumber} 章：${normalizedTitle}`
    : `第 ${chapterNumber} 章`;
}

export function exportProjectProseText(
  project: ProjectData,
): ProjectProseTextArtifact {
  const validatedProject = projectDataSchema.parse(project);
  const chapters = validatedProject.chapters.flatMap((chapter, index) => {
    const content = chapter.content?.trim();

    if (!content) {
      return [];
    }

    const title = chapterHeading(chapter.title, index + 1);
    return [`${title}\r\n\r\n${normalizeLineEndings(content)}`];
  });
  const text = chapters.join("\r\n\r\n\r\n");

  return {
    filename: `${safeArchiveSegment(validatedProject.name, validatedProject.id)}-正文.txt`,
    text: `\uFEFF${text}${text ? "\r\n" : ""}`,
  };
}
