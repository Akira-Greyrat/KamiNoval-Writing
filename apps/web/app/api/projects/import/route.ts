import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";
import { normalizeProjectStructure, projectDataSchema, type ProjectData } from "@kaminoval/domain";
import { strFromU8, unzipSync } from "fflate";

import { getStorage } from "../../../../lib/storage";

function isFile(value: FormDataEntryValue | null): value is File {
  return typeof File !== "undefined" && value instanceof File;
}

async function normalizeImportedProject(project: ProjectData) {
  const storage = getStorage();
  const existingProject = await storage.loadProject(project.id);

  if (!existingProject) {
    return {
      ...project,
      modifiedAt: new Date().toISOString(),
    };
  }

  const now = new Date().toISOString();

  return {
    ...project,
    id: createId("project"),
    name: `${project.name || "未命名项目"}（导入）`,
    createdAt: now,
    modifiedAt: now,
  };
}

function isZipArchive(file: File) {
  return (
    file.name.toLowerCase().endsWith(".zip") ||
    file.type === "application/zip" ||
    file.type === "application/x-zip-compressed"
  );
}

async function readProjectPayload(file: File) {
  if (!isZipArchive(file)) {
    throw new Error("请选择一个项目 ZIP 档案。");
  }

  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const projectEntry = Object.entries(files).find(([name]) => name.endsWith("project.json"));

  if (!projectEntry) {
    throw new Error("ZIP 档案中没有找到 project.json。");
  }

  return JSON.parse(strFromU8(projectEntry[1])) as unknown;
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("projectFile");

  if (!isFile(file) || !isZipArchive(file)) {
    return NextResponse.json({ error: "请选择一个项目 ZIP 档案。" }, { status: 400 });
    }

    if (file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "项目文件不能超过 20MB。" }, { status: 400 });
    }

    const rawProject = await readProjectPayload(file);
    const project = normalizeProjectStructure(projectDataSchema.parse(rawProject));
    const importedProject = await normalizeImportedProject(project);

    await getStorage().saveProject(importedProject);

    return NextResponse.json({
      id: importedProject.id,
      name: importedProject.name,
      redirectTo: `/projects/${importedProject.id}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "导入项目失败。";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
