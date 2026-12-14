import { NextResponse } from "next/server";

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";

import {
  buildSingleProjectAssetExport,
  getProjectAssetTypeDirectory,
  getProjectAssetTypeItems,
  importProjectAssets,
  type ProjectAssetType,
} from "../../../../../lib/project-asset-transfer";
import { assertSafeZipArchive } from "../../../../../lib/archive-safety";
import { getStorage } from "../../../../../lib/storage";
import { encodeDispositionFilename } from "../../../../../lib/download-filename";

interface ProjectAssetsRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

function normalizeType(value: string | null): ProjectAssetType | null {
  if (value === "characters" || value === "locations" || value === "writingStyles") {
    return value;
  }

  if (value === "styles") {
    return "writingStyles";
  }

  return null;
}

function safeFileName(value: string) {
  return (value.trim() || "project")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

function isFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== "undefined" && value instanceof File;
}

function isZipFile(file: File) {
  return (
    file.name.toLowerCase().endsWith(".zip") ||
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed"
  );
}

function parseJsonPayload(text: string, fileName: string) {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${fileName || "JSON 文件"} 不是有效 JSON。`);
  }
}

async function readAssetImportPayloads(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.includes("multipart/form-data")) {
    return [await request.json() as unknown];
  }

  const formData = await request.formData();
  const files = formData.getAll("assetFiles").filter(isFile);
  const payloads: unknown[] = [];

  for (const file of files) {
    if (file.size > 20 * 1024 * 1024) {
      throw new Error(`${file.name || "导入文件"} 不能超过 20MB。`);
    }

    if (isZipFile(file)) {
      const archive = new Uint8Array(await file.arrayBuffer());
      assertSafeZipArchive(archive);
      const entries = unzipSync(archive);

      for (const [entryName, entryBytes] of Object.entries(entries)) {
        if (!entryName.toLowerCase().endsWith(".json") || entryName.endsWith("manifest.json")) {
          continue;
        }

        payloads.push(parseJsonPayload(strFromU8(entryBytes), entryName));
      }

      continue;
    }

    payloads.push(parseJsonPayload(await file.text(), file.name));
  }

  return payloads;
}

export async function GET(request: Request, context: ProjectAssetsRouteContext) {
  const { projectId } = await context.params;
  const type = normalizeType(new URL(request.url).searchParams.get("type"));

  if (!type) {
    return NextResponse.json({ error: "Unsupported asset type." }, { status: 400 });
  }

  const project = await getStorage().loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const exportedAt = new Date().toISOString();
  const directory = getProjectAssetTypeDirectory(type);
  const files: Zippable = {
    "manifest.json": strToU8(
      JSON.stringify(
        {
          schema: `kaminoval.${type}.files-export.v1`,
          exportedAt,
          project: {
            id: project.id,
            name: project.name,
          },
          type,
          fileLayout: `${directory}/<name>--<id>.json`,
          itemCount: getProjectAssetTypeItems(project, type).length,
        },
        null,
        2,
      ),
    ),
  };

  for (const item of getProjectAssetTypeItems(project, type)) {
    const fileName = `${safeFileName(item.name || item.id)}--${safeFileName(item.id)}.json`;
    files[`${directory}/${fileName}`] = strToU8(
      JSON.stringify(
        buildSingleProjectAssetExport({
          exportedAt,
          item,
          project,
          type,
        }),
        null,
        2,
      ),
    );
  }

  return new Response(zipSync(files, { level: 0 }), {
    headers: {
      "Content-Disposition": encodeDispositionFilename(`${safeFileName(project.name)}-${type}-files.zip`),
      "Content-Type": "application/zip",
    },
  });
}

export async function POST(request: Request, context: ProjectAssetsRouteContext) {
  const { projectId } = await context.params;
  const type = normalizeType(new URL(request.url).searchParams.get("type"));

  if (!type) {
    return NextResponse.json({ error: "Unsupported asset type." }, { status: 400 });
  }

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  let payloads: unknown[];

  try {
    payloads = await readAssetImportPayloads(request);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid import file." },
      { status: 400 },
    );
  }

  const { count } = importProjectAssets(project, type, { payloads });

  if (count === 0) {
    return NextResponse.json({ error: "No importable records found." }, { status: 400 });
  }

  await storage.saveProject(project);

  return NextResponse.json({ count, type });
}
