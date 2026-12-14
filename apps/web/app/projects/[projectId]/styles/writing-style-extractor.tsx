"use client";

import { useEffect, useRef, useState } from "react";

import { readJsonResponse } from "../../../../lib/response-json";
import {
  beginWritingStyleExtraction,
  finishWritingStyleExtraction,
  readWritingStyleExtractionIntent,
  subscribeToWritingStyleExtraction,
} from "../../../../lib/writing-style-extraction-state";

interface WritingStyleExtractorProps {
  projectId: string;
}

type StatusKind = "idle" | "busy" | "error" | "success";

const IDLE_STATUS = {
  kind: "idle" as const,
  message:
    "上传 TXT / Markdown / JSON 文本；系统会先建立多段统计指纹，再生成详细文风档案。",
};

export function WritingStyleExtractor({
  projectId,
}: WritingStyleExtractorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: StatusKind; message: string }>(
    IDLE_STATUS,
  );

  useEffect(() => {
    const restoreStatus = () => {
      const extracting = Boolean(readWritingStyleExtractionIntent(projectId));
      setStatus((current) =>
        extracting
          ? {
              kind: "busy",
              message: "正在分析多段样本并提取文风档案...",
            }
          : current.kind === "busy"
            ? IDLE_STATUS
            : current,
      );
    };

    restoreStatus();
    return subscribeToWritingStyleExtraction(projectId, restoreStatus);
  }, [projectId]);

  async function extract(file: File) {
    beginWritingStyleExtraction(projectId);
    setStatus({ kind: "busy", message: "正在分析多段样本并提取文风档案..." });

    try {
      const formData = new FormData();
      formData.set("file", file);

      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/styles/extract`,
        {
          body: formData,
          method: "POST",
        },
      );
      const payload = await readJsonResponse<{
        error?: string;
        name?: string;
        redirectTo?: string;
      }>(response, "文风提取失败。");

      if (!response.ok || !payload.redirectTo) {
        throw new Error(payload.error ?? "文风提取失败。");
      }

      setStatus({
        kind: "success",
        message: `已生成 ${payload.name ?? "文风档案"}。`,
      });
      window.location.assign(payload.redirectTo);
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "文风提取失败。",
      });
    } finally {
      finishWritingStyleExtraction(projectId);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="kv-ai-asset-card">
      <div>
        <strong>文风提取</strong>
        <p>
          先从开篇、中段与结尾建立统计指纹，再提取叙事距离、句式节奏、意象、对白和规避项。
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,.markdown,.json,text/plain,application/json"
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];

          if (file) {
            void extract(file);
          }
        }}
      />
      <button
        type="button"
        disabled={status.kind === "busy"}
        onClick={() => inputRef.current?.click()}
      >
        {status.kind === "busy" ? (
          <span className="kv-button-spinner" aria-hidden="true" />
        ) : null}
        {status.kind === "busy" ? "提取中..." : "上传并提取"}
      </button>
      <p
        className={`kv-ai-asset-card__status kv-ai-asset-card__status--${status.kind}`}
      >
        {status.message}
      </p>
    </div>
  );
}
