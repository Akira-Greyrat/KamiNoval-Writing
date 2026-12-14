export interface SceneLike {
  id: string;
}

export function orderProjectScenes<T extends SceneLike>(
  scenes: T[],
  sceneOrder: string[],
): T[] {
  const scenesById = new Map(scenes.map((scene) => [scene.id, scene]));
  const ordered: T[] = [];
  const seen = new Set<string>();

  for (const sceneId of sceneOrder) {
    if (seen.has(sceneId)) {
      continue;
    }

    const scene = scenesById.get(sceneId);

    if (!scene) {
      continue;
    }

    ordered.push(scene);
    seen.add(sceneId);
  }

  for (const scene of scenes) {
    if (seen.has(scene.id)) {
      continue;
    }

    ordered.push(scene);
  }

  return ordered;
}
