import { NextResponse } from "next/server";

import {
  isLocalProjectFileStorage,
  type WorkspaceItemCollectionKey,
} from "@kaminoval/storage";

import { getStorage } from "../../../../../../lib/storage";

interface WorkspaceCollectionRouteContext {
  params: Promise<{
    collection: string;
    projectId: string;
  }>;
}

const collectionMap: Record<string, WorkspaceItemCollectionKey> = {
  note: "notes",
  research: "research",
  trash: "trash",
};

export async function GET(
  _request: Request,
  context: WorkspaceCollectionRouteContext,
) {
  const { collection, projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  const collectionKey = collectionMap[collection];

  if (!collectionKey) {
    return NextResponse.json({ error: "不支持的条目集合。" }, { status: 400 });
  }

  if (!isLocalProjectFileStorage(storage)) {
    return NextResponse.json(
      { error: "当前存储后端不支持打开本地文件夹。" },
      { status: 501 },
    );
  }

  return NextResponse.json({
    directoryPath: await storage.getWorkspaceItemCollectionDirectoryPath(projectId, collectionKey),
    kind: collection,
  });
}
