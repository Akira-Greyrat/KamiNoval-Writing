import { NextResponse } from "next/server";

import { loadEffectiveAiSettings } from "../../../../../../lib/effective-ai-settings";
import { loadLocalAppSettings } from "../../../../../../lib/local-app-settings";
import { extractWritingStyleProfile } from "../../../../../../lib/project-ai-assets";
import { getStorage } from "../../../../../../lib/storage";

interface StyleExtractRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

export async function POST(
  request: Request,
  context: StyleExtractRouteContext,
) {
  try {
    const { projectId } = await context.params;
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a text file." },
        { status: 400 },
      );
    }

    const text = await file.text();
    const [ai, localSettings] = await Promise.all([
      loadEffectiveAiSettings(storage),
      loadLocalAppSettings(),
    ]);
    const style = await extractWritingStyleProfile({
      ai,
      fileName: file.name,
      locale:
        typeof localSettings.locale === "string"
          ? localSettings.locale
          : undefined,
      project,
      text,
    });
    const now = new Date().toISOString();

    project.writingStyles.unshift(style);
    project.activeWritingStyleId ??= style.id;
    project.modifiedAt = now;
    await storage.saveProject(project);

    return NextResponse.json({
      id: style.id,
      name: style.name,
      redirectTo: `/projects/${project.id}/styles?styleId=${style.id}`,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to extract style.",
      },
      { status: 500 },
    );
  }
}
