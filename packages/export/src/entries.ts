import { projectDataSchema, type Character, type Location, type ProjectData } from "@kaminoval/domain";

import {
  allocateUniquePath,
  createEntityMarkdownFilename,
  safeArchiveSegment,
} from "./file-names";
import {
  renderCharacterMarkdown,
  renderLocationMarkdown,
  renderProjectReadme,
  renderSceneMarkdown,
} from "./markdown";
import { orderProjectScenes } from "./scene-order";

export interface ProjectExportEntry {
  path: string;
  content: string;
}

interface EntityEntry {
  title: string;
  path: string;
  content: string;
}

function createCharacterEntries(characters: Character[], usedPaths: Set<string>): EntityEntry[] {
  return characters.map((character) => {
    const path = allocateUniquePath(
      `characters/${createEntityMarkdownFilename(character.name, character.id)}`,
      usedPaths,
    );

    return {
      title: character.name || character.id,
      path,
      content: renderCharacterMarkdown(character),
    };
  });
}

function createLocationEntries(locations: Location[], usedPaths: Set<string>): EntityEntry[] {
  return locations.map((location) => {
    const path = allocateUniquePath(
      `locations/${createEntityMarkdownFilename(location.name, location.id)}`,
      usedPaths,
    );

    return {
      title: location.name || location.id,
      path,
      content: renderLocationMarkdown(location),
    };
  });
}

function createSceneEntries(project: ProjectData, usedPaths: Set<string>): EntityEntry[] {
  const orderedScenes = orderProjectScenes(project.scenes, project.narrative.sceneOrder);

  return orderedScenes.map((scene, index) => {
    const prefix = String(index + 1).padStart(3, "0");
    const safeTitle = safeArchiveSegment(scene.title, scene.id);
    const safeSceneId = safeArchiveSegment(scene.id, `scene-${index + 1}`);
    const path = allocateUniquePath(
      `scenes/${prefix}-${safeTitle}--${safeSceneId}.md`,
      usedPaths,
    );

    return {
      title: scene.title || scene.id,
      path,
      content: renderSceneMarkdown(scene),
    };
  });
}

export function buildProjectExportEntries(project: ProjectData): ProjectExportEntry[] {
  const validatedProject = projectDataSchema.parse(project);
  const usedPaths = new Set<string>(["README.md", "project.json"]);
  const characterEntries = createCharacterEntries(validatedProject.characters, usedPaths);
  const locationEntries = createLocationEntries(validatedProject.locations, usedPaths);
  const sceneEntries = createSceneEntries(validatedProject, usedPaths);
  const readme = renderProjectReadme(validatedProject, {
    characterEntries,
    locationEntries,
    sceneEntries,
  });

  return [
    { path: "README.md", content: readme },
    { path: "project.json", content: `${JSON.stringify(validatedProject, null, 2)}\n` },
    { path: "characters/", content: "" },
    ...characterEntries.map(({ path, content }) => ({ path, content })),
    { path: "locations/", content: "" },
    ...locationEntries.map(({ path, content }) => ({ path, content })),
    { path: "scenes/", content: "" },
    ...sceneEntries.map(({ path, content }) => ({ path, content })),
  ];
}
