import path from "node:path";

import { NextResponse } from "next/server";

import { isLocalProjectFileStorage } from "@kaminoval/storage";

import { getStorage } from "../../../../../../lib/storage";

interface WorkspaceItemRouteContext {
  params: Promise<{
    itemId: string;
    projectId: string;
  }>;
}

function getWorkspaceItemLabel(kind: string) {
  if (kind === "research") {
    return "研究资料";
  }

  if (kind === "trash") {
    return "废纸篓条目";
  }

  return "灵感笔记";
}

export async function GET(
  _request: Request,
  context: WorkspaceItemRouteContext,
) {
  const { itemId, projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  const item = project.workspaceItems.find((entry) => entry.id === itemId);

  if (!item) {
    return NextResponse.json({ error: "文件不存在。" }, { status: 404 });
  }

  if (!isLocalProjectFileStorage(storage)) {
    return NextResponse.json(
      { error: "当前存储后端不支持打开本地文件路径。" },
      { status: 501 },
    );
  }

  const filePath = await storage.getWorkspaceItemFilePathForProject(projectId, item);

  return NextResponse.json({
    directoryPath: path.dirname(filePath),
    filePath,
    id: item.id,
    kind: item.kind,
    label: getWorkspaceItemLabel(item.kind),
    title: item.title,
  });
}

export async function DELETE(
  _request: Request,
  context: WorkspaceItemRouteContext,
) {
  const { itemId, projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  const itemIndex = project.workspaceItems.findIndex((entry) => entry.id === itemId);
  const item = project.workspaceItems[itemIndex];

  if (!item) {
    return NextResponse.json({ error: "文件不存在。" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const remainingInSourceCollection = Math.max(
    0,
    project.workspaceItems.filter((entry) => entry.kind === item.kind).length - 1,
  );

  if (item.kind === "trash") {
    project.workspaceItems.splice(itemIndex, 1);
    project.modifiedAt = now;
    await storage.saveProject(project);

    return NextResponse.json({
      deleted: true,
      id: item.id,
      kind: "trash",
      remainingInSourceCollection,
    });
  }

  item.archivedFromKind = item.kind;
  item.kind = "trash";
  item.modifiedAt = now;
  project.modifiedAt = now;

  await storage.saveProject(project);

  return NextResponse.json({
    deleted: false,
      id: item.id,
      kind: item.kind,
      movedToTrash: true,
      remainingInSourceCollection,
    });
}

export async function PATCH(
  request: Request,
  context: WorkspaceItemRouteContext,
) {
  try {
    const { itemId, projectId } = await context.params;
    const payload = (await request.json()) as { body?: unknown; tags?: unknown; title?: unknown };
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
    }

    const item = project.workspaceItems.find((entry) => entry.id === itemId);

    if (!item) {
      return NextResponse.json({ error: "文件不存在。" }, { status: 404 });
    }

    const isEditingBody = typeof payload.body === "string";

    if (isEditingBody && item.kind === "trash") {
      return NextResponse.json({ error: "废纸篓条目不能直接编辑。" }, { status: 400 });
    }

    const body = isEditingBody ? String(payload.body).trim() : item.body;

    if (body.length > 200_000) {
      return NextResponse.json({ error: "条目内容过长，请拆分后再保存。" }, { status: 400 });
    }

    if (typeof payload.title === "string") {
      const title = payload.title.trim();
      if (title) {
        item.title = title.slice(0, 120);
      }
    }

    if (Array.isArray(payload.tags)) {
      item.tags = [...new Set(payload.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim().replace(/\s+/gu, " ").slice(0, 24)).filter(Boolean))].slice(0, 12);
    }

    const now = new Date().toISOString();
    item.body = body;
    item.modifiedAt = now;
    project.modifiedAt = now;
    await storage.saveProject(project);

    return NextResponse.json({ id: item.id, modifiedAt: item.modifiedAt, title: item.title });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "保存条目失败。" },
      { status: 500 },
    );
  }
}
