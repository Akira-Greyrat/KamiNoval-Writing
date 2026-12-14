import { NextResponse } from "next/server";

import { stripChapterOrdinalPrefix } from "../../../../../../../lib/chapter-display";
import { getStorage } from "../../../../../../../lib/storage";

interface RenameSceneTitlePayload {
  chapterId?: string;
  title?: string;
}

function normalizeSceneTitle(value: string | undefined) {
  const normalized = value?.trim() ?? "";

  if (!normalized) {
    return "未命名草稿";
  }

  return normalized.length > 120 ? normalized.slice(0, 120) : normalized;
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ projectId: string; sceneId: string }> },
) {
  const { projectId, sceneId } = await context.params;
  const payload = (await request.json().catch(() => ({}))) as RenameSceneTitlePayload;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const scene = project.scenes.find((entry) => entry.id === sceneId);

  if (!scene) {
    return NextResponse.json({ error: "Scene not found." }, { status: 404 });
  }

  const title = normalizeSceneTitle(stripChapterOrdinalPrefix(payload.title ?? "") || payload.title);
  scene.title = title;
  const chapterId = payload.chapterId?.trim() || scene.chapterId?.trim() || "";
  const chapter = chapterId
    ? project.chapters.find((entry) => entry.id === chapterId)
    : null;

  if (chapter && scene.granularity === "chapter") {
    chapter.title = title;
  }

  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);

  return NextResponse.json({
    sceneId: scene.id,
    title,
  });
}
