import { NextResponse } from "next/server";

import { projectCanvasDocumentSchema } from "@kaminoval/domain";

import { getStorage } from "../../../../../lib/storage";

const MAX_CANVAS_PAYLOAD_BYTES = 12 * 1024 * 1024;

export async function PUT(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_CANVAS_PAYLOAD_BYTES) {
    return NextResponse.json(
      { error: "画布数据超过 12 MB，请移除过大的嵌入资源后重试。" },
      { status: 413 },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { canvasDocument?: unknown }
    | null;
  const parsed = projectCanvasDocumentSchema.safeParse(body?.canvasDocument);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "画布数据格式无效。", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const canvasDocument = {
    ...parsed.data,
    modifiedAt: new Date().toISOString(),
  };
  await storage.saveProject({
    ...project,
    canvasDocument,
    modifiedAt: canvasDocument.modifiedAt,
  });

  return NextResponse.json({ canvasDocument });
}
