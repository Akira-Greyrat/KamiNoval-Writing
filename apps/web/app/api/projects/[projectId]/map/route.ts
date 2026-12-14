import { NextResponse } from "next/server";

import { narrativeMapDocumentSchema } from "@kaminoval/domain";

import { getStorage } from "../../../../../lib/storage";

interface MapRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function PUT(request: Request, context: MapRouteContext) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "地图文档格式无效。" }, { status: 400 });
  }

  const root =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as { mapDocument?: unknown })
      : null;
  const parsed = narrativeMapDocumentSchema.safeParse(root?.mapDocument);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "地图文档格式无效。" },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const mapDocument = {
    ...parsed.data,
    modifiedAt: now,
  };
  project.worldbuilding.mapDocument = mapDocument;
  project.worldbuilding.mapImagePath = mapDocument.imagePath;
  project.worldbuilding.modifiedAt = now;
  project.modifiedAt = now;
  await storage.saveProject(project);

  return NextResponse.json({ mapDocument });
}
