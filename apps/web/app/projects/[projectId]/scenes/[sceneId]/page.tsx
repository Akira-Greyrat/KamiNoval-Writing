import { notFound, redirect } from "next/navigation";

import { loadProjectForRender } from "../../../../../lib/project-loader";

interface SceneDetailRedirectPageProps {
  params: Promise<{
    projectId: string;
    sceneId: string;
  }>;
}

export default async function SceneDetailRedirectPage({
  params,
}: SceneDetailRedirectPageProps) {
  const { projectId, sceneId } = await params;
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const scene = project.scenes.find((entry) => entry.id === sceneId);

  if (!scene) {
    notFound();
  }

  const search = new URLSearchParams();

  if (scene.chapterId) {
    search.set("chapter", scene.chapterId);
  }

  search.set("scene", sceneId);

  redirect(`/projects/${projectId}/scenes?${search.toString()}`);
}
