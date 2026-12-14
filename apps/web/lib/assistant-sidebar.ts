export const ASSISTANT_SIDEBAR_EVENT = "kv:assistant-sidebar";
export const ASSISTANT_SIDEBAR_STATE_EVENT = "kv:assistant-sidebar:state";
export const ASSISTANT_TRACE_EVENT = "kv:assistant-trace";
export const LEFT_SIDEBAR_EVENT = "kv:left-sidebar";
export const LEFT_SIDEBAR_STATE_EVENT = "kv:left-sidebar:state";
export const ASSISTANT_SIDEBAR_STORAGE_KEY = "kaminoval:assistant-sidebar-open";
export const LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY =
  "kun.layout.leftSidebarCollapsed";
export const LEGACY_LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY =
  "kaminoval.kunWorkbench.leftCollapsed";

export interface AssistantSidebarEventDetail {
  open?: boolean;
  toggle?: boolean;
}

export interface AssistantTraceEventDetail {
  content?: string;
  meta?: string;
  phase: "done" | "error" | "start" | "step";
  step?: string;
  steps?: string[];
  title?: string;
  traceId: string;
  userPrompt?: string;
}

export interface SnowflakeAssistantRouteContext {
  assistantSessionEndpoint: string;
  suggestedPrompt: string;
  scope: "snowflake";
  stageOrder: number;
  title: string;
}

function normalizeSnowflakeRouteStage(value: string | null | undefined) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return 1;
  }

  return Math.max(1, Math.min(7, Math.trunc(parsed)));
}

export function buildSnowflakeStageAdvicePrompt(stageOrder: number) {
  const normalizedStage = normalizeSnowflakeRouteStage(String(stageOrder));

  return [
    `请为雪花步骤第 ${normalizedStage} 阶段给出 3-5 个可选推进方案。`,
    "请自动结合项目角色档案、角色关系、地点/世界观、文风档案与已完成雪花步骤。",
    "每个方案请包含：核心选择、为什么符合已有设定、可能风险、下一步用户需要确认什么。",
  ].join("\n");
}

export function resolveSnowflakeAssistantRouteContext(
  pathname: string,
  searchParams: URLSearchParams | string,
): SnowflakeAssistantRouteContext | null {
  const projectId = readProjectIdFromPathname(pathname);

  if (!projectId || pathname !== `/projects/${projectId}/snowflake`) {
    return null;
  }

  const params =
    typeof searchParams === "string"
      ? new URLSearchParams(searchParams)
      : searchParams;
  const stageOrder = normalizeSnowflakeRouteStage(
    params.get("stage") ?? params.get("stageOrder"),
  );
  const encodedProjectId = encodeURIComponent(projectId);

  return {
    assistantSessionEndpoint: `/api/projects/${encodedProjectId}/writing-assistant/session?scope=snowflake&stage=${stageOrder}`,
    suggestedPrompt: buildSnowflakeStageAdvicePrompt(stageOrder),
    scope: "snowflake",
    stageOrder,
    title: `雪花步骤 · 第 ${stageOrder} 阶段`,
  };
}

export function readAssistantSidebarStoredOpen(fallback = false) {
  if (typeof window === "undefined") {
    return fallback;
  }

  const raw = window.localStorage.getItem(ASSISTANT_SIDEBAR_STORAGE_KEY);

  if (raw === "1") {
    return true;
  }

  if (raw === "0") {
    return false;
  }

  return fallback;
}

export function persistAssistantSidebarOpen(open: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(ASSISTANT_SIDEBAR_STORAGE_KEY, open ? "1" : "0");
}

export function readLeftSidebarStoredOpen(fallback = true) {
  if (typeof window === "undefined") {
    return fallback;
  }

  for (const key of [
    LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY,
    LEGACY_LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY,
  ]) {
    const raw = window.localStorage.getItem(key);

    if (raw === "1") {
      return false;
    }

    if (raw === "0") {
      return true;
    }
  }

  return fallback;
}

export function persistLeftSidebarOpen(open: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  const collapsed = open ? "0" : "1";
  window.localStorage.setItem(LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed);
  window.localStorage.setItem(
    LEGACY_LEFT_SIDEBAR_COLLAPSED_STORAGE_KEY,
    collapsed,
  );
}

export function dispatchAssistantSidebarEvent(
  detail: AssistantSidebarEventDetail,
) {
  if (typeof detail.open === "boolean") {
    persistAssistantSidebarOpen(detail.open);
  }

  window.dispatchEvent(new CustomEvent(ASSISTANT_SIDEBAR_EVENT, { detail }));
}

export function dispatchAssistantTraceEvent(detail: AssistantTraceEventDetail) {
  window.dispatchEvent(new CustomEvent(ASSISTANT_TRACE_EVENT, { detail }));
}

export function dispatchAssistantSidebarState(open: boolean) {
  persistAssistantSidebarOpen(open);
  window.dispatchEvent(
    new CustomEvent(ASSISTANT_SIDEBAR_STATE_EVENT, { detail: { open } }),
  );
}

export function dispatchLeftSidebarEvent(detail: AssistantSidebarEventDetail) {
  if (typeof detail.open === "boolean") {
    persistLeftSidebarOpen(detail.open);
  }

  window.dispatchEvent(new CustomEvent(LEFT_SIDEBAR_EVENT, { detail }));
}

export function dispatchLeftSidebarState(open: boolean) {
  persistLeftSidebarOpen(open);
  window.dispatchEvent(
    new CustomEvent(LEFT_SIDEBAR_STATE_EVENT, { detail: { open } }),
  );
}

export function readProjectIdFromPathname(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/([^/]+)/u);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}
