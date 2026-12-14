"use client";

import { useRef, useState } from "react";

interface WorldbuildingImportExportPanelProps {
  projectId: string;
  projectName: string;
}

type StatusKind = "idle" | "busy" | "error" | "success";

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function getFileName(disposition: string | null, fallback: string) {
  const utf8Match = disposition?.match(/filename\*=UTF-8''([^;]+)/u);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = disposition?.match(/filename="([^"]+)"/u);
  return plainMatch?.[1] ?? fallback;
}

function defaultFileName(projectName: string) {
  const safeName = projectName.trim().replace(/[\\/:*?\"<>|]+/g, "-").slice(0, 80) || "项目";
  return `${safeName}-worldbuilding.json`;
}

export function WorldbuildingImportExportPanel({
  projectId,
  projectName,
}: WorldbuildingImportExportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: StatusKind; message: string }>({
    kind: "idle",
    message: "导出为独立 JSON；导入会替换当前项目的整套世界观设定。",
  });

  async function exportWorldbuilding() {
    setStatus({ kind: "busy", message: "正在整理世界观档案..." });

    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/worldbuilding`, {
        cache: "no-store",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "导出世界观失败。" );
      }

      const blob = await response.blob();
      const fileName = getFileName(
        response.headers.get("Content-Disposition"),
        defaultFileName(projectName),
      );

      if (window.kamiDesktop) {
        const targetPath = await window.kamiDesktop.pickProjectExportTarget({
          defaultPath: fileName,
          title: "导出世界观",
        });

        if (targetPath === null) {
          setStatus({ kind: "idle", message: "已取消导出。" });
          return;
        }

        const saved = await window.kamiDesktop.saveProjectExportFile({
          blob,
          fileName,
          projectId,
          targetPath: targetPath || undefined,
        });
        setStatus({ kind: "success", message: `已保存到：${saved.filePath}` });
      } else {
        downloadBlob(blob, fileName);
        setStatus({ kind: "success", message: "已交给浏览器下载，保存位置由浏览器下载目录决定。" });
      }
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "导出世界观失败。",
      });
    }
  }

  async function importWorldbuilding(file: File) {
    setStatus({ kind: "busy", message: "正在导入世界观设定..." });

    try {
      const formData = new FormData();
      formData.set("worldbuildingFile", file);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/worldbuilding`, {
        body: formData,
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "导入世界观失败。" );
      }

      setStatus({ kind: "success", message: "世界观已导入，正在刷新页面..." });
      window.location.reload();
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "导入世界观失败。",
      });
    } finally {
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="kv-asset-transfer kv-world-transfer">
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) {
            void importWorldbuilding(file);
          }
        }}
      />
      <div className="kv-asset-transfer__actions">
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={() => void exportWorldbuilding()}
          disabled={status.kind === "busy"}
        >
          导出世界观
        </button>
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={() => inputRef.current?.click()}
          disabled={status.kind === "busy"}
        >
          导入世界观
        </button>
      </div>
      <p className={`kv-asset-transfer__status kv-asset-transfer__status--${status.kind}`} role="status">
        {status.message}
      </p>
    </div>
  );
}
