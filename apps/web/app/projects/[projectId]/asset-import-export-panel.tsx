"use client";

import { useRef, useState } from "react";

import { readJsonResponse } from "../../../lib/response-json";
import { readDownloadFilename } from "../../../lib/download-filename";
import { saveAssetDownload } from "../../../lib/save-asset-download";

type AssetType = "characters" | "locations" | "writingStyles";

interface AssetImportExportPanelProps {
  label: string;
  projectId: string;
  type: AssetType;
}

type StatusKind = "idle" | "busy" | "error" | "success";

export function AssetImportExportPanel({
  label,
  projectId,
  type,
}: AssetImportExportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: StatusKind; message: string }>({
    kind: "idle",
    message: "支持 ZIP 或多个 JSON 导入；导出时每条档案一个文件。",
  });

  async function exportAssets() {
    setStatus({ kind: "busy", message: `正在导出${label}...` });

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/assets?type=${encodeURIComponent(type)}`,
        {
          cache: "no-store",
        },
      );

      if (!response.ok) {
        const payload = await readJsonResponse<{ error?: string }>(
          response,
          "导出失败。",
        );
        throw new Error(payload?.error ?? "导出失败。");
      }

      const blob = await response.blob();
      const message = await saveAssetDownload(
        blob,
        readDownloadFilename(response.headers.get("Content-Disposition"), `${type}.zip`),
        projectId,
        `导出全部${label}`,
      );
      setStatus({ kind: "success", message });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "导出失败。",
      });
    }
  }

  async function importAssets(files: FileList) {
    setStatus({ kind: "busy", message: `正在导入${label}...` });

    try {
      const formData = new FormData();

      Array.from(files).forEach((file) => {
        formData.append("assetFiles", file);
      });

      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/assets?type=${encodeURIComponent(type)}`,
        {
          body: formData,
          method: "POST",
        },
      );
      const result = await readJsonResponse<{ count?: number; error?: string }>(
        response,
        "导入失败。",
      );

      if (!response.ok) {
        throw new Error(result.error ?? "导入失败。");
      }

      setStatus({
        kind: "success",
        message: `已导入 ${result.count ?? 0} 条${label}。`,
      });
      window.location.reload();
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "导入失败。",
      });
    } finally {
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="kv-asset-transfer">
      <input
        ref={inputRef}
        type="file"
        accept="application/json,application/zip,.json,.zip"
        multiple
        className="sr-only"
        onChange={(event) => {
          const files = event.currentTarget.files;

          if (files?.length) {
            void importAssets(files);
          }
        }}
      />
      <div className="kv-asset-transfer__actions">
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={exportAssets}
          disabled={status.kind === "busy"}
          title={`导出当前项目的${label}档案 ZIP；ZIP 中每一条档案对应一个独立 JSON 文件。`}
        >
          导出全部{label}
        </button>
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={() => inputRef.current?.click()}
          disabled={status.kind === "busy"}
          title={`导入 ${label} ZIP 或一个/多个 JSON 档案，成功后会刷新当前列表。`}
        >
          导入{label}
        </button>
      </div>
      <p
        className={`kv-asset-transfer__status kv-asset-transfer__status--${status.kind}`}
      >
        {status.message}
      </p>
    </div>
  );
}
