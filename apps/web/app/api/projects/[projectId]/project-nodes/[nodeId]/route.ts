import path from "node:path";

import { NextResponse } from "next/server";

import type { ProjectData } from "@kaminoval/domain";
import {
  isLocalProjectFileStorage,
  type ProjectCollectionKey,
} from "@kaminoval/storage";

import {
  createChapterTrashItem,
  createCharacterTrashItem,
  createLocationTrashItem,
} from "../../../../../../lib/project-trash";
import { getStorage } from "../../../../../../lib/storage";

type ProjectNodeKind = "chapter" | "character" | "location" | "writing-style";

interface ProjectNodeRouteContext {
  params: Promise<{
    nodeId: string;
    projectId: string;
  }>;
}

function parseKind(request: Request): ProjectNodeKind | null {
  const kind = new URL(request.url).searchParams.get("kind");

  if (
    kind === "chapter" ||
    kind === "character" ||
    kind === "location" ||
    kind === "writing-style"
  ) {
    return kind;
  }

  return null;
}

function collectionForKind(kind: ProjectNodeKind): ProjectCollectionKey {
  if (kind === "chapter") {
    return "chapters";
  }

  if (kind === "character") {
    return "characters";
  }

  if (kind === "writing-style") {
    return "writingStyles";
  }

  return "locations";
}

function labelForKind(kind: ProjectNodeKind) {
  if (kind === "chapter") {
    return "Chapter";
  }

  if (kind === "character") {
    return "Character";
  }

  if (kind === "writing-style") {
    return "Writing style";
  }

  return "Location";
}

function titleForNode(project: ProjectData, kind: ProjectNodeKind, nodeId: string) {
  if (kind === "chapter") {
    return project.chapters.find((chapter) => chapter.id === nodeId)?.title ?? "Untitled chapter";
  }

  if (kind === "character") {
    return project.characters.find((character) => character.id === nodeId)?.name ?? "Untitled character";
  }

  if (kind === "writing-style") {
    return project.writingStyles.find((style) => style.id === nodeId)?.name ?? "Untitled writing style";
  }

  return project.locations.find((location) => location.id === nodeId)?.name ?? "Untitled location";
}

export async function GET(request: Request, context: ProjectNodeRouteContext) {
  const kind = parseKind(request);

  if (!kind) {
    return NextResponse.json({ error: "Missing valid node kind." }, { status: 400 });
  }

  const { nodeId, projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const exists =
    kind === "chapter"
      ? project.chapters.some((chapter) => chapter.id === nodeId)
      : kind === "character"
        ? project.characters.some((character) => character.id === nodeId)
        : kind === "writing-style"
          ? project.writingStyles.some((style) => style.id === nodeId)
          : project.locations.some((location) => location.id === nodeId);

  if (!exists) {
    return NextResponse.json({ error: "Node file not found." }, { status: 404 });
  }

  if (!isLocalProjectFileStorage(storage)) {
    return NextResponse.json(
      { error: "The current storage backend cannot open local file paths." },
      { status: 501 },
    );
  }

  const filePath = await storage.getProjectCollectionItemFilePath(
    projectId,
    collectionForKind(kind),
    nodeId,
  );

  return NextResponse.json({
    directoryPath: path.dirname(filePath),
    filePath,
    id: nodeId,
    kind,
    label: labelForKind(kind),
    title: titleForNode(project, kind, nodeId),
  });
}

export async function PATCH(request: Request, context: ProjectNodeRouteContext) {
  const kind = parseKind(request);

  if (!kind) {
    return NextResponse.json({ error: "Missing valid node kind." }, { status: 400 });
  }

  const { nodeId, projectId } = await context.params;
  const payload = (await request.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";

  if (!name || name.length > 96) {
    return NextResponse.json({ error: "名称应为 1 至 96 个字符。" }, { status: 400 });
  }

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  if (kind === "chapter") {
    const chapter = project.chapters.find((entry) => entry.id === nodeId);
    if (!chapter) return NextResponse.json({ error: "Chapter not found." }, { status: 404 });
    chapter.title = name;
  } else if (kind === "character") {
    const character = project.characters.find((entry) => entry.id === nodeId);
    if (!character) return NextResponse.json({ error: "Character not found." }, { status: 404 });
    character.name = name;
  } else if (kind === "location") {
    const location = project.locations.find((entry) => entry.id === nodeId);
    if (!location) return NextResponse.json({ error: "Location not found." }, { status: 404 });
    location.name = name;
  } else {
    const style = project.writingStyles.find((entry) => entry.id === nodeId);
    if (!style) return NextResponse.json({ error: "Writing style not found." }, { status: 404 });
    style.name = name;
    style.modifiedAt = new Date().toISOString();
  }

  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);

  return NextResponse.json({ id: nodeId, kind, name });
}

export async function DELETE(request: Request, context: ProjectNodeRouteContext) {
  const kind = parseKind(request);

  if (!kind) {
    return NextResponse.json({ error: "Missing valid node kind." }, { status: 400 });
  }

  const { nodeId, projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const deletedAt = new Date().toISOString();

  if (kind === "character") {
    const deletedCharacter = project.characters.find((character) => character.id === nodeId);

    if (!deletedCharacter) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const sceneCharacters = project.scenes.flatMap((scene) =>
      scene.characters
        .filter((character) => character.characterId === nodeId)
        .map((character) => ({
          character,
          sceneId: scene.id,
        })),
    );

    project.workspaceItems.unshift(
      createCharacterTrashItem(deletedCharacter, deletedAt, sceneCharacters),
    );
    project.characters = project.characters.filter((character) => character.id !== nodeId);
    project.scenes = project.scenes.map((scene) => ({
      ...scene,
      characters: scene.characters.filter((character) => character.characterId !== nodeId),
    }));
    project.snowflake.stage3CharacterSummaries = project.snowflake.stage3CharacterSummaries.map(
      (entry) => (entry.linkedCharacterId === nodeId ? { ...entry, linkedCharacterId: undefined } : entry),
    );
    project.modifiedAt = deletedAt;

    await storage.saveProject(project);
    return NextResponse.json({ id: nodeId, kind, movedToTrash: true });
  }

  if (kind === "location") {
    const deletedLocation = project.locations.find((location) => location.id === nodeId);

    if (!deletedLocation) {
      return NextResponse.json({ error: "Location not found." }, { status: 404 });
    }

    const sceneIds = project.scenes
      .filter((scene) => scene.locationId === nodeId)
      .map((scene) => scene.id);

    project.workspaceItems.unshift(createLocationTrashItem(deletedLocation, deletedAt, sceneIds));
    project.locations = project.locations.filter((location) => location.id !== nodeId);
    project.scenes = project.scenes.map((scene) =>
      scene.locationId === nodeId
        ? {
            ...scene,
            locationId: "",
          }
        : scene,
    );
    project.modifiedAt = deletedAt;

    await storage.saveProject(project);
    return NextResponse.json({ id: nodeId, kind, movedToTrash: true });
  }

  if (kind === "writing-style") {
    const exists = project.writingStyles.some((style) => style.id === nodeId);

    if (!exists) {
      return NextResponse.json({ error: "Writing style not found." }, { status: 404 });
    }

    project.writingStyles = project.writingStyles.filter((style) => style.id !== nodeId);
    if (project.activeWritingStyleId === nodeId) {
      project.activeWritingStyleId = undefined;
    }
    project.modifiedAt = deletedAt;
    await storage.saveProject(project);
    return NextResponse.json({ id: nodeId, kind, deleted: true });
  }

  const chapter = project.chapters.find((entry) => entry.id === nodeId);

  if (!chapter) {
    return NextResponse.json({ error: "Chapter not found." }, { status: 404 });
  }

  const sceneIds = new Set(chapter.sceneIds);
  const chapterScenes = project.scenes.filter(
    (scene) => scene.chapterId === nodeId || sceneIds.has(scene.id),
  );

  project.workspaceItems.unshift(createChapterTrashItem(chapter, deletedAt, chapterScenes));
  project.chapters = project.chapters.filter((entry) => entry.id !== nodeId);
  project.scenes = project.scenes.filter((scene) => scene.chapterId !== nodeId && !sceneIds.has(scene.id));
  project.modifiedAt = deletedAt;

  await storage.saveProject(project);
  return NextResponse.json({ id: nodeId, kind, movedToTrash: true });
}
