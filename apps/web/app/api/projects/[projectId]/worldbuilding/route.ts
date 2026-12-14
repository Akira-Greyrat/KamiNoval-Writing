import { NextResponse } from "next/server";

import {
  createDefaultNarrativeMapDocument,
  narrativeMapDocumentSchema,
  worldbuildingProfileSchema,
  type WorldbuildingProfile,
} from "@kaminoval/domain";

import { getStorage } from "../../../../../lib/storage";
import { encodeDispositionFilename } from "../../../../../lib/download-filename";

interface WorldbuildingRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

function safeFileName(value: string) {
  return (value.trim() || "project")
    .replace(/[\\/:*?\"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asTextList(value: unknown) {
  if (Array.isArray(value)) {
    return value.map(asText).filter(Boolean).slice(0, 200);
  }

  return asText(value)
    .split(/\r?\n/u)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 200);
}

function readWorldbuildingProfile(payload: unknown): Omit<WorldbuildingProfile, "modifiedAt"> | null {
  const root = asRecord(payload);
  const source = asRecord(root?.worldbuilding ?? payload);

  if (!source) {
    return null;
  }
  if (root?.schema === "kaminoval.worldbuilding.export.v1") {
    const archived = worldbuildingProfileSchema.safeParse(source);
    return archived.success ? archived.data : null;
  }

  const values = [
    source.mapImagePath,
    source.mapDocument,
    source.overview,
    source.rules,
    source.history,
    source.factions,
    source.conflicts,
    source.timeline,
    source.glossary,
    source.openQuestions,
  ];

  if (
    !asRecord(source.mapDocument) &&
    !values.some((value) =>
      Array.isArray(value) ? value.length > 0 : Boolean(asText(value)),
    )
  ) {
    return null;
  }

  const mapDocument = narrativeMapDocumentSchema.safeParse(source.mapDocument);
  if (source.mapDocument !== undefined && !mapDocument.success) return null;

  return {
    mapImagePath: asText(source.mapImagePath),
    mapDocument: mapDocument.success
      ? mapDocument.data
      : createDefaultNarrativeMapDocument(),
    overview: asText(source.overview),
    rules: asText(source.rules),
    history: asText(source.history),
    factions: asTextList(source.factions),
    conflicts: asText(source.conflicts),
    timeline: asTextList(source.timeline),
    glossary: asTextList(source.glossary),
    openQuestions: asTextList(source.openQuestions),
  };
}

export async function GET(_: Request, context: WorldbuildingRouteContext) {
  const { projectId } = await context.params;
  const project = await getStorage().loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const document = {
    schema: "kaminoval.worldbuilding.export.v1",
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: project.name,
    },
    worldbuilding: project.worldbuilding,
  };

  return new Response(JSON.stringify(document, null, 2), {
    headers: {
      "Content-Disposition": encodeDispositionFilename(`${safeFileName(project.name)}-worldbuilding.json`),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export async function POST(request: Request, context: WorldbuildingRouteContext) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("worldbuildingFile");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请选择一个世界观 JSON 文件。" }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "世界观文件不能超过 5MB。" }, { status: 400 });
    }

    let payload: unknown;
    try {
      payload = JSON.parse(await file.text()) as unknown;
    } catch {
      return NextResponse.json({ error: "该文件不是有效的 JSON。" }, { status: 400 });
    }

    const imported = readWorldbuildingProfile(payload);

    if (!imported) {
      return NextResponse.json({ error: "没有找到可导入的世界观设定。" }, { status: 400 });
    }

    const now = new Date().toISOString();
    project.worldbuilding = { ...imported, modifiedAt: now };
    project.modifiedAt = now;
    await storage.saveProject(project);

    return NextResponse.json({ modifiedAt: now, name: project.name });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "导入世界观失败。" },
      { status: 500 },
    );
  }
}
