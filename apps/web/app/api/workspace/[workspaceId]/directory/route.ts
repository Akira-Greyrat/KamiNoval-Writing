import { NextResponse } from "next/server";

import { getStorage } from "../../../../../lib/storage";

type Context = {
  params: Promise<{
    workspaceId: string;
  }>;
};

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: Context) {
  try {
    const { workspaceId } = await context.params;
    const registry = await getStorage().loadWorkspaceRegistry();
    const workspace = registry?.workspaces.find((item) => item.id === workspaceId);
    const directoryPath = workspace?.directoryPath.trim();

    if (!directoryPath) {
      return NextResponse.json({ error: "工作区目录不存在。" }, { status: 404 });
    }

    return NextResponse.json({ directoryPath });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取工作区目录失败。" },
      { status: 500 },
    );
  }
}
