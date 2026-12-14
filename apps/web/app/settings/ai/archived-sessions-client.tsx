"use client";

import { useCallback, useEffect, useState } from "react";

import { SettingsSelect } from "@/components/ui/settings-controls";

import { KamiNovalConfirmDialog } from "../../kaminoval-confirm-dialog";

interface ProjectOption {
  id: string;
  name: string;
}

interface ArchivedSession {
  archivedAt?: string;
  createdAt: string;
  id: string;
  messageCount: number;
  title: string;
  updatedAt: string;
}

interface ArchivedSessionsClientProps {
  projects: ProjectOption[];
}

function formatDate(value?: string) {
  if (!value) {
    return "未知时间";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  }).format(date);
}

export function ArchivedSessionsClient({ projects }: ArchivedSessionsClientProps) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [sessions, setSessions] = useState<ArchivedSession[]>([]);
  const [state, setState] = useState<"busy" | "error" | "idle">("idle");
  const [message, setMessage] = useState("选择项目后可恢复或永久删除其归档会话。");
  const [pendingDeleteSessionId, setPendingDeleteSessionId] = useState<string | null>(null);
  const projectOptions = projects.map((project) => ({
    label: project.name || "未命名项目",
    value: project.id,
  }));

  const refresh = useCallback(async () => {
    if (!projectId) {
      setSessions([]);
      return;
    }

    setState("busy");
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/writing-assistant/session?scope=project&view=archived`,
        { cache: "no-store" },
      );
      const payload = (await response.json()) as {
        error?: string;
        sessions?: ArchivedSession[];
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "读取归档会话失败。");
      }

      setSessions(Array.isArray(payload.sessions) ? payload.sessions : []);
      setMessage("归档会话已更新。");
      setState("idle");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "读取归档会话失败。");
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateSession(action: "delete" | "restore", sessionId: string) {
    setState("busy");
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/writing-assistant/session`,
        {
          body: JSON.stringify({ action, sessionId }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      const payload = (await response.json()) as {
        error?: string;
        sessions?: ArchivedSession[];
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "更新归档会话失败。");
      }

      setSessions(Array.isArray(payload.sessions) ? payload.sessions : []);
      setMessage(action === "restore" ? "会话已恢复到当前项目。" : "归档会话已永久删除。");
      setState("idle");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "更新归档会话失败。");
    }
  }

  return (
    <div className="kv-settings-archive">
      <div className="kv-settings-archive__toolbar">
        <label className="kv-settings-field">
          <span>项目</span>
          <SettingsSelect
            ariaLabel="选择要查看归档会话的项目"
            disabled={state === "busy" || projectOptions.length === 0}
            onValueChange={setProjectId}
            options={projectOptions}
            value={projectId}
          />
        </label>
        <button className="kv-settings-archive__refresh" type="button" onClick={() => void refresh()} disabled={state === "busy"}>
          {state === "busy" ? "读取中" : "刷新"}
        </button>
      </div>

      {sessions.length ? (
        <div className="kv-settings-archive__list">
          {sessions.map((session) => (
            <article key={session.id} className="kv-settings-archive__item">
              <div>
                <strong>{session.title}</strong>
                <p>{session.messageCount} 条消息 · 归档于 {formatDate(session.archivedAt)}</p>
              </div>
              <div className="kv-settings-archive__actions">
                <button type="button" disabled={state === "busy"} onClick={() => void updateSession("restore", session.id)}>
                  恢复
                </button>
                <button
                  type="button"
                  className="kv-settings-archive__delete"
                  disabled={state === "busy"}
                  onClick={() => setPendingDeleteSessionId(session.id)}
                >
                  永久删除
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="kv-settings-empty-line">当前项目没有已归档对话。</p>
      )}

      <p className={state === "error" ? "kv-settings-local-status kv-settings-local-status--error" : "kv-settings-local-status"}>
        {message}
      </p>
      <KamiNovalConfirmDialog
        open={pendingDeleteSessionId !== null}
        title="永久删除归档会话？"
        description="删除后无法恢复该会话及其中的消息。"
        confirmLabel="永久删除"
        onCancel={() => setPendingDeleteSessionId(null)}
        onConfirm={() => {
          const sessionId = pendingDeleteSessionId;
          setPendingDeleteSessionId(null);
          if (sessionId) {
            void updateSession("delete", sessionId);
          }
        }}
      />
    </div>
  );
}
