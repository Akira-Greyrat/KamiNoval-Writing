import { projectDataSchema, type ProjectData } from "@kaminoval/domain";
import { strToU8, type Zippable, zipSync } from "fflate";

import { buildProjectExportEntries } from "./entries";
import { createArchiveFilename } from "./file-names";

export interface ProjectZipArtifact {
  filename: string;
  bytes: Uint8Array;
}

function setZipTreeNode(tree: Zippable, path: string, content: string): void {
  const segments = path.split("/").filter(Boolean);

  if (segments.length === 0) {
    return;
  }

  let current: Zippable = tree;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]!;
    const isLeaf = index === segments.length - 1;

    if (isLeaf) {
      current[segment] = strToU8(content);
      return;
    }

    const existing = current[segment];

    if (!existing || existing instanceof Uint8Array) {
      const nextNode: Zippable = {};
      current[segment] = nextNode;
      current = nextNode;
      continue;
    }

    current = existing as Zippable;
  }
}

function buildZipTree(project: ProjectData): Zippable {
  const tree: Zippable = {
    characters: {},
    locations: {},
    scenes: {},
  };

  for (const entry of buildProjectExportEntries(project)) {
    if (entry.path.endsWith("/")) {
      continue;
    }

    setZipTreeNode(tree, entry.path, entry.content);
  }

  return tree;
}

export function exportProjectZip(project: ProjectData): ProjectZipArtifact {
  const validatedProject = projectDataSchema.parse(project);

  return {
    filename: createArchiveFilename(validatedProject.name, validatedProject.id),
    bytes: zipSync(buildZipTree(validatedProject), { level: 0 }),
  };
}
