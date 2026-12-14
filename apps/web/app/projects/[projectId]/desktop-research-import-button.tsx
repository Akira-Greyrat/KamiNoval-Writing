"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface DesktopResearchImportButtonProps {
  projectId: string;
}

type ImportState = "idle" | "importing" | "success" | "error";

function titleFromFileName(fileName: string) {
  return fileName.replace(/\.(txt|md|markdown)$/i, "").trim() || "导入资料";
}

async function saveResearchItem(projectId: string, fileName: string, content: string) {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/workspace-items`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      body: content,
      kind: "research",
      sourceTitle: fileName,
      title: titleFromFileName(fileName),
    }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "导入失败。");
  }
}

export function DesktopResearchImportButton({ projectId }: DesktopResearchImportButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [state, setState] = useState<ImportState>("idle");
  const [message, setMessage] = useState("支持 TXT / Markdown，导入后会成为项目 Research 条目。");

  async function importContent(fileName: string, content: string) {
    setState("importing");
    setMessage("正在导入资料...");

    try {
      await saveResearchItem(projectId, fileName, content);
      setState("success");
      setMessage("已导入 Research。");
      router.refresh();
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "导入失败。");
    }
  }

  async function handleImportClick() {
    const host = window.kamiDesktop;

    if (!host?.importTextFile) {
      fileInputRef.current?.click();
      return;
    }

    setState("importing");
    setMessage("正在打开本地文件...");

    try {
      const result = await host.importTextFile({
        title: "导入研究资料",
      });

      if (!result) {
        setState("idle");
        setMessage("已取消导入。");
        return;
      }

      await importContent(result.fileName, result.content);
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "读取本地资料失败。");
    }
  }

  async function handleFileInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";

    if (!file) {
      return;
    }

    await importContent(file.name, await file.text());
  }

  return (
    <div className="kv-shelf-import-card">
      <div>
        <span>Local Import</span>
        <strong>导入本地资料</strong>
        <p>{message}</p>
      </div>
      <button
        type="button"
        className="kv-desktop-action-fill kv-desktop-action-fill--light"
        onClick={() => void handleImportClick()}
        disabled={state === "importing"}
      >
        {state === "importing" ? "导入中" : "选择文件"}
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.markdown,text/plain,text/markdown"
        className="sr-only"
        onChange={(event) => void handleFileInputChange(event)}
      />
    </div>
  );
}
