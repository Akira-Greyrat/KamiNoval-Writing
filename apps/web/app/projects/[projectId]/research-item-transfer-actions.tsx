"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface ResearchItemTransferActionsProps {
  body: string;
  itemId: string;
  projectId: string;
  title: string;
}

type TransferState = "idle" | "busy" | "error" | "success";

function safeFileName(title: string) {
  const normalized = title.trim().replace(/[\\/:*?\"<>|]+/g, "-").slice(0, 80);
  return `${normalized || "研究资料"}.md`;
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function importedBody(currentBody: string, importedContent: string, fileName: string) {
  const content = importedContent.trim();

  if (!currentBody.trim()) {
    return content;
  }

  return `${currentBody.trim()}\n\n---\n\n导入资料｜${fileName}\n\n${content}`;
}

export function ResearchItemTransferActions({
  body,
  itemId,
  projectId,
  title,
}: ResearchItemTransferActionsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [state, setState] = useState<TransferState>("idle");
  const [message, setMessage] = useState("可导入 TXT / Markdown；导入内容会追加到当前资料，不会覆盖原有正文。");

  async function appendImportedContent(fileName: string, content: string) {
    setState("busy");
    setMessage("正在导入资料...");

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(itemId)}`,
        {
          body: JSON.stringify({
            body: importedBody(body, content, fileName),
          }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        },
      );
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "导入失败。");
      }

      setState("success");
      setMessage("已追加到当前资料页。");
      router.refresh();
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "导入失败。");
    }
  }

  async function importFile() {
    const host = window.kamiDesktop;

    if (!host?.importTextFile) {
      inputRef.current?.click();
      return;
    }

    setState("busy");
    setMessage("正在打开本地文件...");

    try {
      const result = await host.importTextFile({ title: `导入到：${title}` });

      if (!result) {
        setState("idle");
        setMessage("已取消导入。");
        return;
      }

      await appendImportedContent(result.fileName, result.content);
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "读取本地资料失败。");
    }
  }

  async function exportFile() {
    const fileName = safeFileName(title);
    const markdown = `# ${title}\n\n${body.trim()}\n`;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });

    setState("busy");
    setMessage("正在导出资料...");

    try {
      if (window.kamiDesktop) {
        const targetPath = await window.kamiDesktop.pickProjectExportTarget({
          defaultPath: fileName,
          title: `导出：${title}`,
        });

        if (targetPath === null) {
          setState("idle");
          setMessage("已取消导出。");
          return;
        }

        const saved = await window.kamiDesktop.saveProjectExportFile({
          blob,
          fileName,
          projectId,
          targetPath: targetPath || undefined,
        });
        setState("success");
        setMessage(`已导出到：${saved.filePath}`);
        return;
      }

      download(blob, fileName);
      setState("success");
      setMessage("已交给浏览器下载，保存位置由浏览器下载目录决定。");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "导出失败。");
    }
  }

  return (
    <div className="kv-research-transfer" aria-label="资料导入导出">
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,.markdown,text/plain,text/markdown"
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) {
            void file.text().then((content) => appendImportedContent(file.name, content));
          }
        }}
      />
      <div className="kv-research-transfer__actions">
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={() => void importFile()}
          disabled={state === "busy"}
        >
          导入资料
        </button>
        <button
          type="button"
          className="kv-desktop-action-fill kv-desktop-action-fill--light"
          onClick={() => void exportFile()}
          disabled={state === "busy"}
        >
          导出资料
        </button>
      </div>
      <p className={`kv-research-transfer__status kv-research-transfer__status--${state}`} role="status">
        {message}
      </p>
    </div>
  );
}
