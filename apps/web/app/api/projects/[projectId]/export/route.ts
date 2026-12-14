import { NextResponse } from "next/server";

import { exportProjectProseText, exportProjectZip } from "@kaminoval/export";

import { getStorage } from "../../../../../lib/storage";

interface ProjectExportRouteProps {
  params: Promise<{
    projectId: string;
  }>;
}

function encodeDispositionFilename(filename: string) {
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET(request: Request, { params }: ProjectExportRouteProps) {
  const { projectId } = await params;
  const project = await getStorage().loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  if (new URL(request.url).searchParams.get("format") === "txt") {
    const artifact = exportProjectProseText(project);

    return new NextResponse(artifact.text, {
      headers: {
        "Content-Disposition": encodeDispositionFilename(artifact.filename),
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  const artifact = exportProjectZip(project);

  return new NextResponse(artifact.bytes, {
    headers: {
      "Content-Disposition": encodeDispositionFilename(artifact.filename),
      "Content-Type": "application/zip",
    },
  });
}
