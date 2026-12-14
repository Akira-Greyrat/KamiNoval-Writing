import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";

import { getStorage } from "../../../../../lib/storage";
import { DEFAULT_RESEARCH_MARKDOWN, DEFAULT_RESEARCH_TITLE } from "../../../../../lib/research-template";

interface WorkspaceItemPayload {
  body?: string;
  kind?: string;
  sourceTitle?: string;
  tags?: unknown;
  title?: string;
}

const MAX_WORKSPACE_ITEM_BODY_LENGTH = 200_000;

function normalizeTitle(title: string, fallback: string) {
  const normalized = title.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > 120 ? normalized.slice(0, 120) : normalized;
}

function normalizeTags(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim().replace(/\s+/gu, " ").slice(0, 24)).filter(Boolean))].slice(0, 12);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const { projectId } = await context.params;
    const payload = (await request.json()) as WorkspaceItemPayload;
    const kind = payload.kind?.trim();
    const requestedBody = payload.body?.trim() ?? "";
    const body = kind === "research" && !requestedBody
      ? DEFAULT_RESEARCH_MARKDOWN
      : requestedBody;
    const sourceTitle = payload.sourceTitle?.trim() ?? "";
    const tags = normalizeTags(payload.tags);

    if (kind !== "note" && kind !== "research" && kind !== "trash") {
      return NextResponse.json({ error: "不支持的项目资料类型。" }, { status: 400 });
    }

    if (body.length > MAX_WORKSPACE_ITEM_BODY_LENGTH) {
      return NextResponse.json({ error: "导入内容过长，请拆分后再导入。" }, { status: 400 });
    }

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const fallbackTitle =
      kind === "research"
        ? DEFAULT_RESEARCH_TITLE
        : kind === "trash"
          ? "未命名废纸篓条目"
          : "未命名笔记";
    const title = normalizeTitle(payload.title ?? sourceTitle, fallbackTitle);

    project.workspaceItems.unshift({
      id: createId(kind),
      kind,
      title,
      body,
      sourceType: "project",
      sourceId: project.id,
      createdAt: now,
      modifiedAt: now,
      ...(kind === "trash" ? { archivedFromKind: "note" as const } : {}),
      ...(tags.length ? { tags } : {}),
    });
    project.modifiedAt = now;

    await storage.saveProject(project);

    return NextResponse.json({
      id: project.workspaceItems[0]?.id,
      kind,
      title,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "保存项目资料失败。",
      },
      { status: 500 },
    );
  }
}
