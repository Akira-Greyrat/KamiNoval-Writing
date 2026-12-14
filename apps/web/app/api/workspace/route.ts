import { NextResponse } from "next/server";

import { createEmptyWorkspace } from "@kaminoval/domain";
import { createId } from "@kaminoval/common";

import { getStorage } from "../../../lib/storage";

function normalizeWorkspaceName(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 96) : "";
}

function normalizeDirectoryPath(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

async function ensureWorkspaces() {
  const storage = getStorage();
  const registry = await storage.loadWorkspaceRegistry();

  if (registry) {
    return { storage, registry };
  }

  const workspace = createEmptyWorkspace();
  await storage.saveWorkspaceConfig(workspace);
  return {
    storage,
    registry: {
      activeWorkspaceId: workspace.id,
      workspaces: [workspace],
    },
  };
}

function serialize(registry: { activeWorkspaceId: string; workspaces: Array<{ id: string; name: string }> }) {
  return {
    activeWorkspaceId: registry.activeWorkspaceId,
    workspaces: registry.workspaces.map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
    })),
  };
}

export async function GET() {
  try {
    const { registry } = await ensureWorkspaces();
    return NextResponse.json(serialize(registry));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "读取工作区失败。" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json().catch(() => ({}))) as { name?: unknown; directoryPath?: unknown };
    const name = normalizeWorkspaceName(payload.name);
    const directoryPath = normalizeDirectoryPath(payload.directoryPath);
    if (!name) {
      return NextResponse.json({ error: "工作区名称不能为空。" }, { status: 400 });
    }
    if (!directoryPath) {
      return NextResponse.json({ error: "请选择工作区文件夹。" }, { status: 400 });
    }

    const { storage } = await ensureWorkspaces();
    const workspace = createEmptyWorkspace({ id: createId("workspace"), name, directoryPath });
    await storage.saveWorkspaceConfig(workspace);
    await storage.setActiveWorkspaceId(workspace.id);
    const registry = await storage.loadWorkspaceRegistry();
    return NextResponse.json({ workspace: { id: workspace.id, name: workspace.name, directoryPath: workspace.directoryPath }, ...serialize(registry!) }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "创建工作区失败。" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const payload = (await request.json().catch(() => ({}))) as {
      activeWorkspaceId?: unknown;
      id?: unknown;
      name?: unknown;
      sourceWorkspaceId?: unknown;
      targetWorkspaceId?: unknown;
    };
    const { storage, registry } = await ensureWorkspaces();

    if (typeof payload.activeWorkspaceId === "string") {
      await storage.setActiveWorkspaceId(payload.activeWorkspaceId);
      const nextRegistry = await storage.loadWorkspaceRegistry();
      return NextResponse.json(serialize(nextRegistry!));
    }

    const sourceWorkspaceId = typeof payload.sourceWorkspaceId === "string"
      ? payload.sourceWorkspaceId.trim()
      : "";
    const targetWorkspaceId = typeof payload.targetWorkspaceId === "string"
      ? payload.targetWorkspaceId.trim()
      : "";

    if (sourceWorkspaceId || targetWorkspaceId) {
      if (!sourceWorkspaceId || !targetWorkspaceId || sourceWorkspaceId === targetWorkspaceId) {
        return NextResponse.json({ error: "请选择不同的源工作区和目标工作区。" }, { status: 400 });
      }
      if (!registry.workspaces.some((workspace) => workspace.id === sourceWorkspaceId)) {
        return NextResponse.json({ error: "源工作区不存在。" }, { status: 404 });
      }
      if (!registry.workspaces.some((workspace) => workspace.id === targetWorkspaceId)) {
        return NextResponse.json({ error: "目标工作区不存在。" }, { status: 404 });
      }

      const projects = (await storage.listProjects()).filter((project) => project.workspaceId === sourceWorkspaceId);
      await Promise.all(projects.map(async (item) => {
        const project = await storage.loadProject(item.id);
        if (project) {
          project.workspaceId = targetWorkspaceId;
          project.modifiedAt = new Date().toISOString();
          await storage.saveProject(project);
        }
      }));
      const nextRegistry = await storage.loadWorkspaceRegistry();
      return NextResponse.json({ movedProjectCount: projects.length, ...serialize(nextRegistry!) });
    }

    const name = normalizeWorkspaceName(payload.name);
    const workspaceId = typeof payload.id === "string" && payload.id.trim()
      ? payload.id
      : registry.activeWorkspaceId;
    const workspace = registry.workspaces.find((item) => item.id === workspaceId);

    if (!workspace) {
      return NextResponse.json({ error: "工作区不存在。" }, { status: 404 });
    }
    if (!name) {
      return NextResponse.json({ error: "工作区名称不能为空。" }, { status: 400 });
    }

    await storage.saveWorkspaceConfig({ ...workspace, name });
    const nextRegistry = await storage.loadWorkspaceRegistry();
    return NextResponse.json({ workspace: { id: workspace.id, name }, ...serialize(nextRegistry!) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "保存工作区失败。" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId")?.trim() ?? "";
    const { storage, registry } = await ensureWorkspaces();

    if (!workspaceId || !registry.workspaces.some((workspace) => workspace.id === workspaceId)) {
      return NextResponse.json({ error: "工作区不存在。" }, { status: 404 });
    }
    if (registry.workspaces.length <= 1) {
      return NextResponse.json({ error: "至少需要保留一个工作区。" }, { status: 400 });
    }

    await storage.deleteWorkspaceConfig(workspaceId);
    const nextRegistry = await storage.loadWorkspaceRegistry();
    return NextResponse.json({ removedFromApp: true, ...serialize(nextRegistry!) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "删除工作区失败。" }, { status: 400 });
  }
}
