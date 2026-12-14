import { NextResponse } from "next/server";

import type { ProjectCanvasMediaAsset } from "@kaminoval/domain";

import {
  downloadRemoteProjectImageAsset,
  storeProjectImageAsset,
} from "../../../../../../lib/project-asset-upload";
import { getStorage } from "../../../../../../lib/storage";

interface CanvasMediaRouteContext {
  params: Promise<{ projectId: string }>;
}

export async function POST(
  request: Request,
  context: CanvasMediaRouteContext,
) {
  const { projectId } = await context.params;
  const project = await getStorage().loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    const entityId = `canvas_media_${Date.now().toString(36)}`;
    const contentType = request.headers.get("content-type") ?? "";
    let publicPath: string | null = null;
    let fileSize: number | undefined;
    let mimeType = "image/*";
    let name = "网络图片";
    let source: ProjectCanvasMediaAsset["source"] = "remote";

    if (contentType.includes("application/json")) {
      const payload = (await request.json().catch(() => null)) as
        | { url?: unknown }
        | null;
      const url = typeof payload?.url === "string" ? payload.url.trim() : "";

      if (!url) {
        return NextResponse.json(
          { error: "请输入有效的网络图片地址。" },
          { status: 400 },
        );
      }

      publicPath = await downloadRemoteProjectImageAsset({
        entityId,
        projectId,
        scope: "canvas",
        url,
      });
      try {
        name = decodeURIComponent(
          new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "网络图片",
        );
      } catch {
        name = "网络图片";
      }
    } else {
      const formData = await request.formData();
      const file = formData.get("image");
      publicPath = await storeProjectImageAsset({
        entityId,
        file,
        projectId,
        scope: "canvas",
      });
      if (file instanceof File) {
        fileSize = file.size;
        mimeType = file.type || "image/*";
        name = file.name || "本地图片";
        source = "local";
      }
    }

    if (!publicPath) {
      return NextResponse.json(
        { error: "图片无法读取，或格式、大小不受支持。" },
        { status: 400 },
      );
    }

    const createdAt = new Date().toISOString();
    const media: ProjectCanvasMediaAsset = {
      createdAt,
      fileSize,
      id: entityId,
      mimeType,
      name: name.slice(0, 180),
      publicPath,
      source,
    };
    const canvasDocument = {
      ...project.canvasDocument,
      media: [media, ...project.canvasDocument.media],
      modifiedAt: createdAt,
    };
    await getStorage().saveProject({
      ...project,
      canvasDocument,
      modifiedAt: createdAt,
    });

    return NextResponse.json({ media, publicPath });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "保存画布图片失败。",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: CanvasMediaRouteContext,
) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const payload = (await request.json().catch(() => null)) as
    | { mediaId?: unknown }
    | null;
  const mediaId =
    typeof payload?.mediaId === "string" ? payload.mediaId.trim() : "";

  if (!mediaId) {
    return NextResponse.json({ error: "缺少媒体编号。" }, { status: 400 });
  }

  const media = project.canvasDocument.media.find((item) => item.id === mediaId);
  if (!media) {
    return NextResponse.json({ error: "媒体不存在。" }, { status: 404 });
  }

  const modifiedAt = new Date().toISOString();
  const canvasDocument = {
    ...project.canvasDocument,
    media: project.canvasDocument.media.filter((item) => item.id !== mediaId),
    modifiedAt,
  };
  await storage.saveProject({
    ...project,
    canvasDocument,
    modifiedAt,
  });

  return NextResponse.json({ canvasDocument, removedMediaId: mediaId });
}
