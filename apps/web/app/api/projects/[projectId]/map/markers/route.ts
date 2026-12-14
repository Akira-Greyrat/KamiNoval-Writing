import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";
import {
  narrativeMapPointSchema,
  type NarrativeMapMarker,
} from "@kaminoval/domain";

import { getStorage } from "../../../../../../lib/storage";

interface MapMarkersRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

interface MarkerPayload {
  markerId?: unknown;
  label?: unknown;
  linkedLocationId?: unknown;
  position?: unknown;
}

function asRecord(value: unknown): MarkerPayload | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as MarkerPayload)
    : null;
}

function normalizeLabel(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function normalizeLocationId(value: unknown) {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : undefined;
}

async function readPayload(request: Request) {
  try {
    return asRecord((await request.json()) as unknown);
  } catch {
    return null;
  }
}

function validateLinkedLocation(
  linkedLocationId: string | undefined,
  locations: { id: string }[],
) {
  return (
    !linkedLocationId ||
    locations.some((location) => location.id === linkedLocationId)
  );
}

async function loadProject(projectId: string) {
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  return { project, storage };
}

async function persistMap(
  project: NonNullable<Awaited<ReturnType<ReturnType<typeof getStorage>["loadProject"]>>>,
  storage: ReturnType<typeof getStorage>,
) {
  const now = new Date().toISOString();
  project.worldbuilding.mapDocument.modifiedAt = now;
  project.worldbuilding.modifiedAt = now;
  project.modifiedAt = now;
  await storage.saveProject(project);
}

export async function POST(
  request: Request,
  context: MapMarkersRouteContext,
) {
  const { projectId } = await context.params;
  const { project, storage } = await loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const payload = await readPayload(request);
  const position = narrativeMapPointSchema.safeParse(payload?.position);
  const linkedLocationId = normalizeLocationId(payload?.linkedLocationId);

  if (!payload || !position.success) {
    return NextResponse.json(
      { error: "标记位置无效，请在地图范围内重试。" },
      { status: 400 },
    );
  }

  if (!validateLinkedLocation(linkedLocationId, project.locations)) {
    return NextResponse.json(
      { error: "关联的地点档案不存在。" },
      { status: 400 },
    );
  }

  const linkedLocation = linkedLocationId
    ? project.locations.find((location) => location.id === linkedLocationId)
    : undefined;
  const marker: NarrativeMapMarker = {
    id: createId("map_marker"),
    label:
      normalizeLabel(payload.label) ||
      linkedLocation?.name.trim() ||
      "未命名地点",
    position: position.data,
    ...(linkedLocationId ? { linkedLocationId } : {}),
  };

  project.worldbuilding.mapDocument.markers.push(marker);
  await persistMap(project, storage);

  return NextResponse.json({
    marker,
    modifiedAt: project.worldbuilding.mapDocument.modifiedAt,
  });
}

export async function PATCH(
  request: Request,
  context: MapMarkersRouteContext,
) {
  const { projectId } = await context.params;
  const { project, storage } = await loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const payload = await readPayload(request);
  const markerId =
    typeof payload?.markerId === "string" ? payload.markerId.trim() : "";
  const markerIndex =
    project.worldbuilding.mapDocument.markers.findIndex(
      (marker) => marker.id === markerId,
    );

  if (!payload || !markerId || markerIndex < 0) {
    return NextResponse.json({ error: "地图标记不存在。" }, { status: 404 });
  }

  const current = project.worldbuilding.mapDocument.markers[markerIndex]!;
  const position =
    payload.position === undefined
      ? { success: true as const, data: current.position }
      : narrativeMapPointSchema.safeParse(payload.position);
  const linkedLocationId =
    payload.linkedLocationId === undefined
      ? current.linkedLocationId
      : normalizeLocationId(payload.linkedLocationId);

  if (!position.success) {
    return NextResponse.json(
      { error: "标记位置无效，请在地图范围内重试。" },
      { status: 400 },
    );
  }

  if (!validateLinkedLocation(linkedLocationId, project.locations)) {
    return NextResponse.json(
      { error: "关联的地点档案不存在。" },
      { status: 400 },
    );
  }

  const label =
    payload.label === undefined ? current.label : normalizeLabel(payload.label);

  if (!label) {
    return NextResponse.json({ error: "标记名称不能为空。" }, { status: 400 });
  }

  const marker: NarrativeMapMarker = {
    ...current,
    label,
    position: position.data,
    ...(linkedLocationId ? { linkedLocationId } : {}),
  };

  if (!linkedLocationId) {
    delete marker.linkedLocationId;
  }

  project.worldbuilding.mapDocument.markers[markerIndex] = marker;
  await persistMap(project, storage);

  return NextResponse.json({
    marker,
    modifiedAt: project.worldbuilding.mapDocument.modifiedAt,
  });
}

export async function DELETE(
  request: Request,
  context: MapMarkersRouteContext,
) {
  const { projectId } = await context.params;
  const { project, storage } = await loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const payload = await readPayload(request);
  const markerId =
    typeof payload?.markerId === "string" ? payload.markerId.trim() : "";
  const nextMarkers = project.worldbuilding.mapDocument.markers.filter(
    (marker) => marker.id !== markerId,
  );

  if (!markerId || nextMarkers.length === project.worldbuilding.mapDocument.markers.length) {
    return NextResponse.json({ error: "地图标记不存在。" }, { status: 404 });
  }

  project.worldbuilding.mapDocument.markers = nextMarkers;
  await persistMap(project, storage);

  return NextResponse.json({
    markerId,
    modifiedAt: project.worldbuilding.mapDocument.modifiedAt,
  });
}
