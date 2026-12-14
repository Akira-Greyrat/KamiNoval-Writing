"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { AiModelCapabilitySnapshot } from "@kaminoval/providers";
import {
  ASSISTANT_TRACE_EVENT,
  type AssistantTraceEventDetail,
} from "../../../../lib/assistant-sidebar";
import type { WritingAssistantSkillId } from "../../../../lib/ai/skill-registry";
import { resolveLocalBooleanSetting } from "../../../../lib/local-settings-defaults";
import type {
  AssistantAppliedUpdate,
  AssistantMessage,
} from "./writing-assistant-panel";

interface WritingAssistantResult {
  appliedUpdates?: AssistantAppliedUpdate[];
  capabilities?: AiModelCapabilitySnapshot;
  error?: string;
  model?: string;
  projectUpdated?: boolean;
  provider?: string;
  reply?: string;
  streamed?: boolean;
}

interface WritingAssistantRequestBody {
  assistantMessages?: Array<{
    content: string;
    createdAt?: string;
    id: string;
    meta?: string;
    role: "assistant" | "error" | "user";
  }>;
  assistantModel?: string;
  assistantProvider?: string;
  characters: string;
  context: string;
  locationId: string;
  prompt: string;
  richContent: string;
  sceneId: string;
  skillId?: WritingAssistantSkillId;
  scope?: "project" | "scene" | "snowflake";
  stageId?: string;
  stageOrder?: number;
  title: string;
}

interface UseWritingAssistantOptions {
  assistantEndpoint: string;
  assistantSessionEndpoint?: string;
  buildRequestBody: (
    prompt: string,
    options?: { skillId?: WritingAssistantSkillId },
  ) => WritingAssistantRequestBody;
  onOpenChange?: (open: boolean) => void;
  onProjectUpdated?: () => void;
}

interface WritingAssistantSessionResult {
  messages?: AssistantMessage[];
  sessionId?: string;
  sessions?: AssistantConversationSession[];
}

export interface AssistantConversationSession {
  createdAt: string;
  id: string;
  messageCount: number;
  title: string;
  updatedAt: string;
}

function createLocalId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createStreamingEndpoint(endpoint: string) {
  const url = new URL(endpoint, window.location.origin);
  url.searchParams.set("stream", "1");

  return `${url.pathname}${url.search}`;
}

async function shouldNotifyTurnComplete() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }

  try {
    const response = await fetch("/api/settings/local", { cache: "no-store" });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json()) as {
      settings?: Record<string, unknown>;
    };

    return resolveLocalBooleanSetting(payload.settings, "turnCompleteNotification");
  } catch {
    return false;
  }
}

async function notifyAssistantTurnComplete() {
  if (!(await shouldNotifyTurnComplete())) {
    return;
  }

  try {
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }

    if (Notification.permission === "granted") {
      new Notification("写作助手已完成回复", {
        body: "AI 回复已经生成完成，可以回到写作台继续处理。",
      });
    }
  } catch {
    // Notifications are a convenience feature; generation should never depend on them.
  }
}

function appendAssistantDelta(
  messages: AssistantMessage[],
  messageId: string,
  delta: string,
  meta?: string,
) {
  const existingIndex = messages.findIndex(
    (message) => message.id === messageId,
  );

  if (existingIndex === -1) {
    return [
      ...messages,
      {
        content: delta,
        id: messageId,
        meta,
        role: "assistant" as const,
      },
    ];
  }

  return messages.map((message, index) =>
    index === existingIndex
      ? {
          ...message,
          content: `${message.content}${delta}`,
          meta: meta ?? message.meta,
        }
      : message,
  );
}

function finalizeAssistantMessage(
  messages: AssistantMessage[],
  messageId: string,
  content: string,
  meta?: string,
) {
  const existingIndex = messages.findIndex(
    (message) => message.id === messageId,
  );

  if (existingIndex === -1) {
    return [
      ...messages,
      {
        content,
        id: messageId,
        meta,
        role: "assistant" as const,
      },
    ];
  }

  return messages.map((message, index) =>
    index === existingIndex
      ? {
          ...message,
          content,
          meta: meta ?? message.meta,
        }
      : message,
  );
}

function createThinkingTrace(title = "思考过程", steps?: string[]) {
  return {
    status: "pending" as const,
    steps:
      steps && steps.length > 0
        ? steps
        : [
            "读取当前项目与会话上下文。",
            "识别用户意图并组织回答结构。",
            "生成可直接使用的回复。",
          ],
    title,
  };
}

function appendThinkingStep(
  messages: AssistantMessage[],
  messageId: string,
  step: string,
) {
  return messages.map((message) => {
    if (message.id !== messageId || !message.thinking) {
      return message;
    }

    if (message.thinking.steps.includes(step)) {
      return message;
    }

    return {
      ...message,
      thinking: {
        ...message.thinking,
        steps: [...message.thinking.steps, step],
      },
    };
  });
}

function finishThinkingTrace(
  messages: AssistantMessage[],
  messageId: string,
  status: "done" | "error",
  finalStep: string,
) {
  return messages.map((message) => {
    if (message.id !== messageId || !message.thinking) {
      return message;
    }

    const steps = message.thinking.steps.includes(finalStep)
      ? message.thinking.steps
      : [...message.thinking.steps, finalStep];

    return {
      ...message,
      thinking: {
        ...message.thinking,
        status,
        steps,
      },
    };
  });
}

function completeAssistantMessage(
  messages: AssistantMessage[],
  messageId: string,
  input: {
    appliedUpdates?: AssistantAppliedUpdate[];
    content: string;
    finalStep: string;
    meta?: string;
    status: "done" | "error";
  },
) {
  const finalizedMessages = finalizeAssistantMessage(
    messages,
    messageId,
    input.content,
    input.meta,
  ).map((message) =>
    message.id === messageId && input.appliedUpdates?.length
      ? { ...message, appliedUpdates: input.appliedUpdates }
      : message,
  );

  return finishThinkingTrace(
    finalizedMessages,
    messageId,
    input.status,
    input.finalStep,
  );
}

function createRequestHistory(messages: AssistantMessage[]) {
  return messages
    .filter(
      (message) =>
        (message.role === "assistant" ||
          message.role === "error" ||
          message.role === "user") &&
        message.content.trim(),
    )
    .slice(-60)
    .map((message) => ({
      content: message.content,
      id: message.id,
      meta: message.meta,
      role: message.role,
    }));
}

export function useWritingAssistant({
  assistantEndpoint,
  assistantSessionEndpoint,
  buildRequestBody,
  onOpenChange,
  onProjectUpdated,
}: UseWritingAssistantOptions) {
  const abortRef = useRef<AbortController | null>(null);
  const activeAssistantMessageIdRef = useRef<string | null>(null);
  const sessionLoadRef = useRef(0);
  const sessionCacheRef = useRef(
    new Map<
      string,
      Pick<WritingAssistantSessionResult, "messages" | "sessionId" | "sessions">
    >(),
  );
  const thinkingTimersRef = useRef<number[]>([]);

  const [assistantPrompt, setAssistantPrompt] = useState("");
  const [assistantMessages, setAssistantMessages] = useState<
    AssistantMessage[]
  >([]);
  const [assistantCapabilities, setAssistantCapabilities] =
    useState<AiModelCapabilitySnapshot | null>(null);
  const [assistantSessions, setAssistantSessions] = useState<
    AssistantConversationSession[]
  >([]);
  const [activeAssistantSessionId, setActiveAssistantSessionId] = useState<string | null>(null);
  const [isAssistantPending, setIsAssistantPending] = useState(false);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);

  const activeSessionEndpoint = useMemo(() => {
    if (!assistantSessionEndpoint || !activeAssistantSessionId) {
      return assistantSessionEndpoint;
    }

    const url = new URL(assistantSessionEndpoint, window.location.origin);
    url.searchParams.set("sessionId", activeAssistantSessionId);
    return `${url.pathname}${url.search}`;
  }, [activeAssistantSessionId, assistantSessionEndpoint]);

  const latestAssistantReply = useMemo(
    () =>
      [...assistantMessages]
        .reverse()
        .find((message) => message.role === "assistant"),
    [assistantMessages],
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearThinkingTimers();
    };
  }, []);

  function clearThinkingTimers() {
    for (const timer of thinkingTimersRef.current) {
      window.clearTimeout(timer);
    }

    thinkingTimersRef.current = [];
  }

  function scheduleThinkingSteps(messageId: string, steps: Array<[number, string]>) {
    clearThinkingTimers();
    thinkingTimersRef.current = steps.map(([delay, step]) =>
      window.setTimeout(() => {
        setAssistantMessages((current) => appendThinkingStep(current, messageId, step));
      }, delay),
    );
  }

  useEffect(() => {
    if (!activeSessionEndpoint) {
      setAssistantMessages([]);
      setAssistantSessions([]);
      setActiveAssistantSessionId(null);
      setIsSessionHydrated(true);
      return;
    }

    const cachedSession = sessionCacheRef.current.get(activeSessionEndpoint);

    // Keep the last confirmed project conversation visible while a route such as
    // Settings is loading. Navigation aborts are normal and must not look like
    // a blank, newly-created conversation.
    if (cachedSession) {
      setAssistantMessages(Array.isArray(cachedSession.messages) ? cachedSession.messages : []);
      setAssistantSessions(Array.isArray(cachedSession.sessions) ? cachedSession.sessions : []);
      setIsSessionHydrated(true);
    } else {
      setIsSessionHydrated(false);
    }

    const loadId = sessionLoadRef.current + 1;
    sessionLoadRef.current = loadId;

    const controller = new AbortController();

    fetch(activeSessionEndpoint, {
      headers: {
        Accept: "application/json",
      },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          return { messages: [] } satisfies WritingAssistantSessionResult;
        }

        return (await response.json()) as WritingAssistantSessionResult;
      })
      .then((payload) => {
        if (sessionLoadRef.current !== loadId) {
          return;
        }

        sessionCacheRef.current.set(activeSessionEndpoint, payload);
        setAssistantMessages(
          Array.isArray(payload.messages) ? payload.messages : [],
        );
        setAssistantSessions(Array.isArray(payload.sessions) ? payload.sessions : []);
        if (payload.sessionId && payload.sessionId !== activeAssistantSessionId) {
          setActiveAssistantSessionId(payload.sessionId);
        }
        setIsSessionHydrated(true);
      })
      .catch((error: unknown) => {
        // Cleanup aborts happen during ordinary route changes. Preserve the
        // existing project-scoped session instead of replacing it with [] .
        if (
          sessionLoadRef.current !== loadId ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }

        setIsSessionHydrated(true);
      });

    return () => {
      controller.abort();
    };
  }, [activeAssistantSessionId, activeSessionEndpoint]);

  async function persistAssistantMessages(messages: AssistantMessage[]) {
    if (!activeSessionEndpoint) {
      return;
    }

    await fetch(activeSessionEndpoint, {
      body: JSON.stringify({
        messages,
        ...(activeAssistantSessionId ? { sessionId: activeAssistantSessionId } : {}),
      }),
      headers: {
        "Content-Type": "application/json",
      },
      method: "PUT",
    }).catch(() => undefined);
  }

  useEffect(() => {
    if (!activeSessionEndpoint || !isSessionHydrated || isAssistantPending) {
      return;
    }

    sessionCacheRef.current.set(activeSessionEndpoint, {
      messages: assistantMessages,
      sessionId: activeAssistantSessionId ?? undefined,
      sessions: assistantSessions,
    });

    const persistTimer = window.setTimeout(() => {
      void persistAssistantMessages(assistantMessages);
    }, 350);

    return () => {
      window.clearTimeout(persistTimer);
    };
  }, [
    activeAssistantSessionId,
    assistantMessages,
    assistantSessions,
    activeSessionEndpoint,
    isAssistantPending,
    isSessionHydrated,
  ]);

  useEffect(() => {
    const onAssistantTrace = (event: Event) => {
      const detail = (event as CustomEvent<AssistantTraceEventDetail>).detail;

      if (!detail?.traceId) {
        return;
      }

      const messageId = `assistant-trace-${detail.traceId}`;

      onOpenChange?.(true);

      if (detail.phase === "start") {
        setAssistantMessages((current) => [
          ...current,
          ...(detail.userPrompt
            ? [
                {
                  content: detail.userPrompt,
                  id: createLocalId("user"),
                  role: "user" as const,
                },
              ]
            : []),
          {
            content: detail.content ?? "",
            id: messageId,
            meta: detail.meta,
            role: "assistant" as const,
            thinking: createThinkingTrace(detail.title, detail.steps),
          },
        ]);
        return;
      }

      if (detail.phase === "step" && detail.step) {
        setAssistantMessages((current) =>
          appendThinkingStep(current, messageId, detail.step!),
        );
        return;
      }

      if (detail.phase === "done") {
        setAssistantMessages((current) =>
          finishThinkingTrace(
            finalizeAssistantMessage(
              current,
              messageId,
              detail.content?.trim() || "任务已完成。",
              detail.meta,
            ),
            messageId,
            "done",
            "任务完成，结果已写入项目。",
          ),
        );
        return;
      }

      if (detail.phase === "error") {
        setAssistantMessages((current) =>
          finishThinkingTrace(
            finalizeAssistantMessage(
              current,
              messageId,
              detail.content?.trim() || "任务失败。",
              detail.meta,
            ),
            messageId,
            "error",
            "任务中断，请查看错误信息。",
          ),
        );
      }
    };

    window.addEventListener(ASSISTANT_TRACE_EVENT, onAssistantTrace);

    return () => {
      window.removeEventListener(ASSISTANT_TRACE_EVENT, onAssistantTrace);
    };
  }, [onOpenChange]);

  async function requestAssistant(
    prompt: string,
    signal: AbortSignal,
    options?: {
      skillId?: WritingAssistantSkillId;
    },
    handlers?: {
      onDelta?: (delta: string, meta?: string) => void;
      onMeta?: (meta: {
        capabilities?: AiModelCapabilitySnapshot;
        model?: string;
        provider?: string;
      }) => void;
      onStep?: (step: string) => void;
    },
  ): Promise<WritingAssistantResult> {
    const requestBody = buildRequestBody(prompt, options);
    requestBody.assistantMessages = createRequestHistory(assistantMessages);

    const response = await fetch(createStreamingEndpoint(assistantEndpoint), {
      body: JSON.stringify(requestBody),
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
      },
      method: "POST",
      signal,
    });

    if (
      response.headers.get("content-type")?.includes("text/event-stream") &&
      response.body
    ) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let appliedUpdates: AssistantAppliedUpdate[] | undefined;
      let capabilities: AiModelCapabilitySnapshot | undefined;
      let model: string | undefined;
      let projectUpdated = false;
      let provider: string | undefined;
      let reply = "";

      function handleEvent(rawEvent: string) {
        const dataLine = rawEvent
          .split("\n")
          .find((line) => line.startsWith("data:"));

        if (!dataLine) {
          return;
        }

        const payload = JSON.parse(
          dataLine.slice(5).trim(),
        ) as WritingAssistantResult & {
          delta?: string;
          projectUpdated?: boolean;
          step?: string;
          text?: string;
          type?: "delta" | "done" | "error" | "meta" | "step";
        };

        if (payload.type === "meta") {
          capabilities = payload.capabilities;
          model = payload.model;
          provider = payload.provider;
          handlers?.onMeta?.({ capabilities, model, provider });
          return;
        }

        if (payload.type === "delta") {
          const delta = payload.delta ?? "";
          reply += delta;
          handlers?.onDelta?.(
            delta,
            provider && model ? `${provider} · ${model}` : undefined,
          );
          return;
        }

        if (payload.type === "step" && payload.step) {
          handlers?.onStep?.(payload.step);
          return;
        }

        if (payload.type === "done") {
          appliedUpdates = payload.appliedUpdates;
          capabilities = payload.capabilities ?? capabilities;
          model = payload.model ?? model;
          projectUpdated = payload.projectUpdated === true;
          provider = payload.provider ?? provider;
          reply = payload.text ?? payload.reply ?? reply;
          return;
        }

        if (payload.type === "error") {
          throw new Error(payload.error || "AI assistant is unavailable.");
        }
      }

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          handleEvent(event);
        }
      }

      if (buffer.trim()) {
        handleEvent(buffer);
      }

      return {
        appliedUpdates,
        capabilities,
        model,
        projectUpdated,
        provider,
        reply,
        streamed: true,
      };
    }

    const payload = (await response.json()) as WritingAssistantResult;

    if (!response.ok) {
      return {
        error: payload.error || "AI 助手暂时不可用。",
      };
    }

    return payload;
  }

  type AssistantPromptSubmission =
    | string
    | {
        displayPrompt?: string;
        prompt: string;
        skillId?: WritingAssistantSkillId;
      };

  function submitAssistantPrompt(nextPrompt?: AssistantPromptSubmission) {
    const resolvedPrompt =
      typeof nextPrompt === "string"
        ? nextPrompt.trim()
        : (nextPrompt?.prompt ?? assistantPrompt).trim();
    const visiblePrompt =
      typeof nextPrompt === "object"
        ? (nextPrompt.displayPrompt ?? resolvedPrompt).trim()
        : resolvedPrompt;
    const skillId =
      typeof nextPrompt === "object" ? nextPrompt.skillId : undefined;

    if (!resolvedPrompt || isAssistantPending) {
      return;
    }

    const controller = new AbortController();
    const assistantMessageId = createLocalId("assistant");
    abortRef.current = controller;
    activeAssistantMessageIdRef.current = assistantMessageId;
    onOpenChange?.(true);
    setAssistantPrompt("");
    setIsAssistantPending(true);
    setAssistantMessages((current) => [
      ...current,
      {
        content: visiblePrompt || resolvedPrompt,
        id: createLocalId("user"),
        role: "user",
      },
      {
        content: "",
        id: assistantMessageId,
        role: "assistant",
        thinking: createThinkingTrace(),
      },
    ]);
    scheduleThinkingSteps(assistantMessageId, [
      [600, "加载项目资料、当前页面内容与历史对话。"],
      [1800, "调用写作模型并等待首批输出。"],
      [4200, "持续接收回复；如涉及项目档案，准备结构化写入。"],
    ]);

    let hasReceivedDelta = false;

    void requestAssistant(
      resolvedPrompt,
      controller.signal,
      skillId ? { skillId } : undefined,
      {
        onDelta: (delta, meta) => {
          if (!hasReceivedDelta && delta) {
            hasReceivedDelta = true;
            setAssistantMessages((current) =>
              appendThinkingStep(current, assistantMessageId, "开始接收回复正文。"),
            );
          }
          setAssistantMessages((current) =>
            appendAssistantDelta(current, assistantMessageId, delta, meta),
          );
        },
        onMeta: (meta) => {
          setAssistantCapabilities(meta.capabilities ?? null);
          if (meta.provider || meta.model) {
            setAssistantMessages((current) =>
              appendThinkingStep(
                current,
                assistantMessageId,
                `已连接模型${meta.provider && meta.model ? `：${meta.provider} · ${meta.model}` : "。"}。`,
              ),
            );
          }

          if (!meta.provider || !meta.model) {
            return;
          }

          setAssistantMessages((current) => {
            const existing = current.find(
              (message) => message.id === assistantMessageId,
            );

            if (!existing) {
              return current;
            }

            return finalizeAssistantMessage(
              current,
              assistantMessageId,
              existing.content,
              `${meta.provider} · ${meta.model}`,
            );
          });
        },
        onStep: (step) => {
          setAssistantMessages((current) =>
            appendThinkingStep(current, assistantMessageId, step),
          );
        },
      },
    )
      .then((result) => {
        if (result.capabilities) {
          setAssistantCapabilities(result.capabilities);
        }

        const resultMeta =
          result.provider && result.model
            ? `${result.provider} · ${result.model}`
            : undefined;

        if (result.streamed && !result.error) {
          setAssistantMessages((current) =>
            completeAssistantMessage(
              current,
              assistantMessageId,
              {
                content: result.reply?.trim() || "AI 没有返回内容。",
                appliedUpdates: result.appliedUpdates,
                finalStep: result.projectUpdated
                  ? "回复生成完成，项目更新已写入。"
                  : "回复生成完成。",
                meta: resultMeta,
                status: "done",
              },
            ),
          );
          if (result.projectUpdated) {
            onProjectUpdated?.();
          }

          void notifyAssistantTurnComplete();
          return;
        }

        if (result.error) {
          setAssistantMessages((current) =>
            finishThinkingTrace(
              [
                ...current,
                {
                  content: result.error || "AI assistant is unavailable.",
                  id: createLocalId("error"),
                  role: "error",
                },
              ],
              assistantMessageId,
              "error",
              "回复生成失败。",
            ),
          );
        }

        if (!result.error) {
          setAssistantMessages((current) =>
            completeAssistantMessage(
              current,
              assistantMessageId,
              {
                content: result.reply?.trim() || "AI 没有返回内容。",
                appliedUpdates: result.appliedUpdates,
                finalStep: result.projectUpdated
                  ? "回复生成完成，项目更新已写入。"
                  : "回复生成完成。",
                meta: resultMeta,
                status: "done",
              },
            ),
          );

          if (result.projectUpdated) {
            onProjectUpdated?.();
          }

          void notifyAssistantTurnComplete();
        }
      })
      .catch((error) => {
        setAssistantMessages((current) => [
          ...finishThinkingTrace(
            current,
            assistantMessageId,
            "error",
            controller.signal.aborted ? "用户已停止生成。" : "回复生成失败。",
          ),
          {
            content: controller.signal.aborted
              ? "已停止生成。"
              : error instanceof Error
                ? error.message
                : "AI 助手暂时不可用。",
            id: createLocalId("error"),
            role: "error",
          },
        ]);
      })
      .finally(() => {
        clearThinkingTimers();
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        if (activeAssistantMessageIdRef.current === assistantMessageId) {
          activeAssistantMessageIdRef.current = null;
        }

        setIsAssistantPending(false);
      });
  }

  function stopAssistant() {
    const activeMessageId = activeAssistantMessageIdRef.current;
    clearThinkingTimers();
    abortRef.current?.abort();
    abortRef.current = null;
    activeAssistantMessageIdRef.current = null;
    if (activeMessageId) {
      setAssistantMessages((current) =>
        finishThinkingTrace(current, activeMessageId, "error", "用户已停止生成。"),
      );
    }
    setIsAssistantPending(false);
  }

  function clearAssistantMessages() {
    setAssistantMessages([]);
    setAssistantPrompt("");
  }

  async function createAssistantSession() {
    if (!assistantSessionEndpoint || isAssistantPending) {
      return;
    }

    const response = await fetch(assistantSessionEndpoint, {
      body: JSON.stringify({ action: "create", scope: "project" }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }).catch(() => null);
    if (!response?.ok) {
      return;
    }

    const payload = (await response.json()) as WritingAssistantSessionResult;
    setAssistantMessages([]);
    setAssistantPrompt("");
    setAssistantSessions(Array.isArray(payload.sessions) ? payload.sessions : []);
    setActiveAssistantSessionId(payload.sessionId ?? null);
  }

  async function archiveAssistantSession() {
    if (!assistantSessionEndpoint || !activeAssistantSessionId || isAssistantPending) {
      return;
    }

    await persistAssistantMessages(assistantMessages);
    const response = await fetch(assistantSessionEndpoint, {
      body: JSON.stringify({
        action: "archive",
        scope: "project",
        sessionId: activeAssistantSessionId,
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }).catch(() => null);
    if (!response?.ok) {
      return;
    }

    const payload = (await response.json()) as WritingAssistantSessionResult;
    setAssistantMessages([]);
    setAssistantPrompt("");
    setAssistantSessions(Array.isArray(payload.sessions) ? payload.sessions : []);
    setActiveAssistantSessionId(payload.sessionId ?? null);
  }

  return {
    assistantCapabilities,
    activeAssistantSessionId,
    assistantMessages,
    assistantPrompt,
    assistantSessions,
    archiveAssistantSession,
    clearAssistantMessages,
    createAssistantSession,
    isAssistantPending,
    latestAssistantReply,
    setAssistantPrompt,
    setActiveAssistantSessionId,
    stopAssistant,
    submitAssistantPrompt,
  };
}
