import { NextResponse } from "next/server";

import { isLocalProjectFileStorage } from "@kaminoval/storage";

import { getStorage } from "../../../../../lib/storage";

interface ProjectDataDirectoryRouteContext {
  params: Promise<{ projectId: string }>;
}

export async function GET(
  _request: Request,
  context: ProjectDataDirectoryRouteContext,
) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  if (!isLocalProjectFileStorage(storage)) {
    return NextResponse.json({ error: "当前存储后端不支持本地文件路径。" }, { status: 501 });
  }

  return NextResponse.json({
    path: await storage.getProjectDataDirectoryPath(projectId),
  });
}
