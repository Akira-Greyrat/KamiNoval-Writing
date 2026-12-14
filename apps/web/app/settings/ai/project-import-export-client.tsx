"use client";

import { useMemo, useRef, useState } from "react";

import { SettingsSelect } from "@/components/ui/settings-controls";

import { readJsonResponse } from "../../../lib/response-json";

interface SettingsProjectListItem {
  id: string;
  name: string;
  description: string;
  modifiedAt: string;
}

interface ProjectImportExportClientProps {
  projects: SettingsProjectListItem[];
}

type ActionState =
  | { kind: "idle"; message: string }
  | { kind: "busy"; message: string }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

type ProjectExportFormat = "txt" | "zip";

function getFileNameFromDisposition(value: string | null, fallback: string) {
  const utf8Match = value?.match(/filename\*=UTF-8''([^;]+)/);

  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = value?.match(/filename="([^"]+)"/);
  return plainMatch?.[1] ?? fallback;
}

function createDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function readDefaultWorkspaceRoot() {
  try {
    const response = await fetch("/api/settings/local", { cache: "no-store" });
    const payload = (await response.json()) as {
      settings?: { workspaceRoot?: unknown };
    };

    return typeof payload.settings?.workspaceRoot === "string"
      ? payload.settings.workspaceRoot.trim()
      : "";
  } catch {
    return "";
  }
}

function buildExportDefaultPath(workspaceRoot: string, fileName: string) {
  if (!workspaceRoot) {
    return fileName;
  }

  return `${workspaceRoot.replace(/[\\/]+$/, "")}\\${fileName}`;
}

export function ProjectImportExportClient({
  projects,
}: ProjectImportExportClientProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    projects[0]?.id ?? "",
  );
  const [state, setState] = useState<ActionState>({
    kind: "idle",
    message: "可导出 ZIP 档案或正文 TXT；导入仅支持 ZIP。",
  });
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedProject = useMemo(
    () =>
      projects.find((project) => project.id === selectedProjectId) ??
      projects[0] ??
      null,
    [projects, selectedProjectId],
  );
  const projectOptions = useMemo(
    () =>
      projects.map((project) => ({
        label: project.name || "未命名项目",
        value: project.id,
      })),
    [projects],
  );

  async function exportSelectedProject(format: ProjectExportFormat) {
    if (!selectedProject) {
      setState({ kind: "error", message: "当前没有可导出的项目。" });
      return;
    }

    const isTextExport = format === "txt";
    setState({
      kind: "busy",
      message: isTextExport ? "正在导出正文 TXT..." : "正在打包项目档案...",
    });

    try {
      const response = await fetch(
        `/api/projects/${selectedProject.id}/export${isTextExport ? "?format=txt" : ""}`,
        {
          cache: "no-store",
        },
      );

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? `导出失败：${response.status}`);
      }

      const blob = await response.blob();
      const fileName = getFileNameFromDisposition(
        response.headers.get("Content-Disposition"),
        isTextExport
          ? `${selectedProject.name || selectedProject.id}-正文.txt`
          : `${selectedProject.name || selectedProject.id}-project.zip`,
      );

      if (window.kamiDesktop) {
        const workspaceRoot = await readDefaultWorkspaceRoot();
        const targetPath = await window.kamiDesktop.pickProjectExportTarget({
          defaultPath: buildExportDefaultPath(workspaceRoot, fileName),
          title: isTextExport ? "导出正文 TXT" : "导出项目档案",
        });

        if (targetPath === null) {
          setState({ kind: "idle", message: "已取消导出。" });
          return;
        }

        await window.kamiDesktop.saveProjectExportFile({
          blob,
          fileName,
          projectId: selectedProject.id,
          targetPath: targetPath || undefined,
        });
      } else {
        createDownload(blob, fileName);
      }

      setState({
        kind: "success",
        message: isTextExport
          ? `已导出 ${selectedProject.name || "项目"}的正文 TXT。`
          : `已导出 ${selectedProject.name || "项目"}。`,
      });
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "导出项目失败。",
      });
    }
  }

  function isZipArchive(file: File) {
    const name = file.name.toLowerCase();
    return (
      name.endsWith(".zip") ||
      file.type === "application/zip" ||
      file.type === "application/x-zip-compressed"
    );
  }

  async function importProject(file: File) {
    if (!isZipArchive(file)) {
      setState({ kind: "error", message: "请选择 ZIP 项目档案。" });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setState({ kind: "busy", message: "正在导入项目..." });

    try {
      const formData = new FormData();
      formData.set("projectFile", file);

      const response = await fetch("/api/projects/import", {
        method: "POST",
        body: formData,
      });
      const payload = await readJsonResponse<{
        error?: string;
        name?: string;
        redirectTo?: string;
      }>(response, "导入项目失败。");

      if (!response.ok || !payload.redirectTo) {
        throw new Error(payload.error ?? "导入项目失败。");
      }

      setState({
        kind: "success",
        message: `已导入 ${payload.name ?? "项目"}，正在打开...`,
      });
      window.location.assign(payload.redirectTo);
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "导入项目失败。",
      });
    } finally {
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="kv-settings-project-data">
      <input
        ref={inputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        className="kv-settings-project-data__file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];

          if (file) {
            void importProject(file);
          }
        }}
      />

      <div className="kv-settings-project-data__grid">
        <section className="kv-settings-project-data__action">
          <div className="kv-settings-project-data__heading">
            <span>导出</span>
            <h3>导出项目档案</h3>
            <p>以 ZIP 打包完整项目，或将全部已保存正文导出为 TXT。</p>
          </div>

          {projectOptions.length ? (
            <label className="kv-settings-field">
              <span>选择项目</span>
              <SettingsSelect
                ariaLabel="选择要导出的项目"
                className="kv-settings-project-data__select"
                disabled={state.kind === "busy"}
                onValueChange={setSelectedProjectId}
                options={projectOptions}
                value={selectedProjectId}
              />
            </label>
          ) : (
            <p className="kv-settings-project-data__empty">
              当前没有可导出的项目。
            </p>
          )}

          <div className="kv-settings-project-data__export-actions">
            <button
              className="kv-settings-project-data__primary kv-desktop-action-fill kv-desktop-action-fill--light"
              type="button"
              disabled={!selectedProject || state.kind === "busy"}
              onClick={() => void exportSelectedProject("zip")}
            >
              导出 ZIP
            </button>
            <button
              className="kv-settings-project-data__secondary kv-desktop-action-fill kv-desktop-action-fill--light"
              type="button"
              disabled={!selectedProject || state.kind === "busy"}
              onClick={() => void exportSelectedProject("txt")}
            >
              导出正文 TXT
            </button>
          </div>
        </section>

        <section className="kv-settings-project-data__action">
          <div className="kv-settings-project-data__heading">
            <span>导入</span>
            <h3>导入项目档案</h3>
            <p>仅支持 ZIP 项目档案；重复 ID 将自动创建副本。</p>
          </div>

          <button
            className="kv-settings-project-data__secondary kv-desktop-action-fill kv-desktop-action-fill--light"
            type="button"
            disabled={state.kind === "busy"}
            onClick={() => inputRef.current?.click()}
          >
            选择 ZIP
          </button>
          <p className="kv-settings-project-data__hint">
            导入不会覆盖现有项目。
          </p>
        </section>
      </div>

      <p
        aria-live="polite"
        className={`kv-settings-project-data__status kv-settings-project-data__status--${state.kind}`}
      >
        {state.message}
      </p>
    </div>
  );
}
