import { NextResponse } from "next/server";

import { getStorage } from "../../../../lib/storage";

interface ProjectRouteContext {
  params: Promise<{ projectId: string }>;
}

export async function PATCH(request: Request, context: ProjectRouteContext) {
  const { projectId } = await context.params;
  const payload = (await request.json().catch(() => null)) as {
    description?: unknown;
    genre?: unknown;
    name?: unknown;
    status?: unknown;
    workspaceId?: unknown;
  } | null;
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  const description = typeof payload?.description === "string" ? payload.description.trim() : undefined;
  const genre = typeof payload?.genre === "string" ? payload.genre.trim() : undefined;
  const status = typeof payload?.status === "string" ? payload.status.trim() : undefined;
  const workspaceId = typeof payload?.workspaceId === "string" ? payload.workspaceId.trim() : "";

  if ((!name || name.length > 96) && !workspaceId && description === undefined && genre === undefined && status === undefined) {
    return NextResponse.json({ error: "请提供需要更新的项目资料。" }, { status: 400 });
  }

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  if (name) {
    project.name = name;
  }
  if (description !== undefined) {
    project.description = description.slice(0, 5_000);
  }
  if (genre !== undefined) {
    project.genre = genre.slice(0, 120);
  }
  if (status === "idea" || status === "outlining" || status === "drafting" || status === "revising" || status === "completed") {
    project.status = status;
  }
  if (workspaceId) {
    const workspaces = await storage.listWorkspaceConfigs();
    if (!workspaces.some((workspace) => workspace.id === workspaceId)) {
      return NextResponse.json({ error: "目标工作区不存在。" }, { status: 400 });
    }
    project.workspaceId = workspaceId;
  }
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);

  return NextResponse.json({
    description: project.description,
    genre: project.genre,
    id: project.id,
    name: project.name,
    status: project.status,
    workspaceId: project.workspaceId,
  });
}

export async function DELETE(_request: Request, context: ProjectRouteContext) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  await storage.deleteProject(projectId);
  return NextResponse.json({ deleted: true, id: projectId });
}
