"use client";

import { useState } from "react";
import type { Character, Location } from "@kaminoval/domain";
import { buildSingleProjectAssetExport } from "../../../lib/project-asset-transfer";
import { saveAssetDownload } from "../../../lib/save-asset-download";

export function ExportSingleAssetButton({
  item,
  type,
  className,
  projectId,
  projectName,
}: {
  item: Character | Location;
  type: "characters" | "locations";
  className?: string;
  projectId: string;
  projectName: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const label = type === "characters" ? "角色" : "地点";
  async function exportAsset() {
    setBusy(true);
    setMessage("");
    try {
      const payload = buildSingleProjectAssetExport({
        item,
        type,
        project: { id: projectId, name: projectName },
        exportedAt: new Date().toISOString(),
      });
      const fileName = `${(item.name.trim() || "archive").replace(/[\\/:*?"<>|]/gu, "-").slice(0, 80)}.${type === "characters" ? "character" : "location"}.json`;
      setMessage(
        await saveAssetDownload(
          new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json;charset=utf-8",
          }),
          fileName,
          projectId,
          `导出${label}`,
        ),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `导出${label}失败。`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={() => void exportAsset()}
        title={`导出当前已保存的${label}档案；修改后请先保存。`}
      >
        {busy ? "正在导出" : `导出${label}`}
      </button>
      {message ? <span role="status">{message}</span> : null}
    </>
  );
}
