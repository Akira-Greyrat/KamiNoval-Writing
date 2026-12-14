"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type { WorkspaceAiProvider } from "@kaminoval/domain";

import {
  ASSISTANT_SIDEBAR_EVENT,
  dispatchAssistantSidebarState,
  readAssistantSidebarStoredOpen,
  readProjectIdFromPathname,
  resolveSnowflakeAssistantRouteContext,
} from "../lib/assistant-sidebar";
import type { WritingAssistantSkillId } from "../lib/ai/skill-registry";
import { WritingAssistantPanel } from "./projects/[projectId]/scenes/writing-assistant-panel";
import { useWritingAssistant } from "./projects/[projectId]/scenes/use-writing-assistant";

const EMPTY_CHARACTERS = "[]";
const ASSISTANT_WIDTH_STORAGE_KEY = "kaminoval:assistant-sidebar-width";
const ASSISTANT_PROJECT_STORAGE_KEY = "kaminoval:assistant-project-id";
const ASSISTANT_WIDTH_MIN = 360;
const ASSISTANT_WIDTH_MAX = 760;
const ASSISTANT_WIDTH_VIEWPORT_GUTTER = 680;

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function clampAssistantWidth(width: number) {
  if (typeof window === "undefined") {
    return Math.max(
      ASSISTANT_WIDTH_MIN,
      Math.min(ASSISTANT_WIDTH_MAX, Math.round(width)),
    );
  }

  const viewportMax = Math.max(
    ASSISTANT_WIDTH_MIN,
    Math.min(
      ASSISTANT_WIDTH_MAX,
      window.innerWidth - ASSISTANT_WIDTH_VIEWPORT_GUTTER,
    ),
  );

  return Math.max(
    ASSISTANT_WIDTH_MIN,
    Math.min(viewportMax, Math.round(width)),
  );
}

function readStoredAssistantWidth() {
  if (typeof window === "undefined") {
    return 420;
  }

  const raw = window.localStorage.getItem(ASSISTANT_WIDTH_STORAGE_KEY);
  const parsed = Number(raw);
  const responsiveDefault = Math.round(window.innerWidth * 0.28);
  const hasUserSizedWidth =
    Number.isFinite(parsed) && parsed !== 336 && parsed !== 408;
  return hasUserSizedWidth
    ? clampAssistantWidth(parsed)
    : clampAssistantWidth(responsiveDefault);
}

function readStoredAssistantProjectId() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = window.localStorage.getItem(ASSISTANT_PROJECT_STORAGE_KEY)?.trim();
  return value || null;
}

function routeTitle(pathname: string) {
  if (pathname.startsWith("/settings")) {
    return "设置";
  }

  if (pathname.startsWith("/projects")) {
    return "项目工作台";
  }

  return "KamiNoval";
}

export function GlobalAssistantSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamString = searchParams.toString();
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantOpenHydrated, setAssistantOpenHydrated] = useState(false);
  const [assistantWidth, setAssistantWidth] = useState(() =>
    readStoredAssistantWidth(),
  );
  const [assistantModel, setAssistantModel] = useState(
    "claude-sonnet-4-20250514",
  );
  const [assistantProvider, setAssistantProvider] =
    useState<WorkspaceAiProvider>("anthropic");
  const [assistantProjectId, setAssistantProjectId] = useState(() =>
    readStoredAssistantProjectId(),
  );
  const lastPreparedSnowflakePromptRef = useRef<string | null>(null);
  const projectId = useMemo(
    () => readProjectIdFromPathname(pathname || ""),
    [pathname],
  );
  const sessionProjectId = projectId ?? assistantProjectId;
  const endpoint = sessionProjectId
    ? `/api/projects/${encodeURIComponent(sessionProjectId)}/writing-assistant`
    : "/api/assistant";
  const snowflakeContext = useMemo(
    () =>
      resolveSnowflakeAssistantRouteContext(pathname || "", searchParamString),
    [pathname, searchParamString],
  );
  const assistantSessionEndpoint = sessionProjectId
    ? `/api/projects/${encodeURIComponent(sessionProjectId)}/writing-assistant/session?scope=project`
    : undefined;

  useEffect(() => {
    if (!projectId) {
      return;
    }

    setAssistantProjectId(projectId);
    window.localStorage.setItem(ASSISTANT_PROJECT_STORAGE_KEY, projectId);
  }, [projectId]);

  useEffect(() => {
    const onVisibilityChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{ open?: boolean; toggle?: boolean }>
      ).detail;

      setAssistantOpen((current) =>
        typeof detail?.open === "boolean"
          ? detail.open
          : detail?.toggle
            ? !current
            : current,
      );
    };

    window.addEventListener(ASSISTANT_SIDEBAR_EVENT, onVisibilityChange);
    return () =>
      window.removeEventListener(ASSISTANT_SIDEBAR_EVENT, onVisibilityChange);
  }, []);

  useEffect(() => {
    const syncWidth = () => {
      setAssistantWidth((current) => clampAssistantWidth(current));
    };

    syncWidth();
    window.addEventListener("resize", syncWidth);
    return () => window.removeEventListener("resize", syncWidth);
  }, []);

  useEffect(() => {
    setAssistantOpen(readAssistantSidebarStoredOpen(false));
    setAssistantOpenHydrated(true);
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      ASSISTANT_WIDTH_STORAGE_KEY,
      String(assistantWidth),
    );
    document.documentElement.style.setProperty(
      "--kv-global-assistant-width",
      `${assistantWidth}px`,
    );
    return () => {
      document.documentElement.style.removeProperty(
        "--kv-global-assistant-width",
      );
    };
  }, [assistantWidth]);

  useEffect(() => {
    if (!assistantOpenHydrated) {
      return;
    }

    dispatchAssistantSidebarState(assistantOpen);
  }, [assistantOpen, assistantOpenHydrated]);

  useEffect(() => {
    const open = assistantOpen;
    document.documentElement.dataset.kvAssistantOpen = open ? "1" : "0";
    document.body.dataset.kvAssistantOpen = open ? "1" : "0";
    document.documentElement.style.setProperty(
      "--kv-live-assistant-offset",
      open ? "var(--kv-global-assistant-width)" : "0px",
    );

    return () => {
      document.documentElement.dataset.kvAssistantOpen = "0";
      document.body.dataset.kvAssistantOpen = "0";
      document.documentElement.style.setProperty(
        "--kv-live-assistant-offset",
        "0px",
      );
    };
  }, [assistantOpen]);

  const {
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
  } = useWritingAssistant({
    assistantEndpoint: endpoint,
    assistantSessionEndpoint,
    buildRequestBody(prompt) {
      return {
        assistantModel,
        assistantProvider,
        characters: EMPTY_CHARACTERS,
        context: "",
        locationId: "",
        prompt,
        richContent: "",
        sceneId: "",
        ...(snowflakeContext
          ? {
              scope: snowflakeContext.scope,
              stageOrder: snowflakeContext.stageOrder,
            }
          : sessionProjectId
            ? {
                scope: "project" as const,
              }
            : {}),
        title: snowflakeContext?.title ?? routeTitle(pathname || ""),
      };
    },
    onOpenChange: setAssistantOpen,
    onProjectUpdated: () => router.refresh(),
  });

  useEffect(() => {
    if (!snowflakeContext) {
      lastPreparedSnowflakePromptRef.current = null;
      return;
    }

    const promptKey = `${snowflakeContext.stageOrder}:${snowflakeContext.suggestedPrompt}`;

    if (lastPreparedSnowflakePromptRef.current === promptKey) {
      return;
    }

    lastPreparedSnowflakePromptRef.current = promptKey;
    setAssistantOpen(true);
    setAssistantPrompt((currentPrompt) =>
      currentPrompt.trim() ? currentPrompt : snowflakeContext.suggestedPrompt,
    );
  }, [setAssistantPrompt, snowflakeContext]);

  function submitQuickPrompt(input: {
    prompt: string;
    skillId: WritingAssistantSkillId;
  }) {
    submitAssistantPrompt({
      prompt: input.prompt,
      skillId: input.skillId,
    });
  }

  function beginResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (!assistantOpen || event.button !== 0) {
      return;
    }

    event.preventDefault();
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const onMove = (moveEvent: PointerEvent) => {
      const nextWidth = clampAssistantWidth(
        window.innerWidth - moveEvent.clientX,
      );
      setAssistantWidth(nextWidth);
    };

    const onUp = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <aside
      className={
        assistantOpen
          ? "kv-global-assistant kv-global-assistant--open"
          : "kv-global-assistant kv-global-assistant--closed"
      }
      aria-hidden={!assistantOpen}
    >
      <div
        className="kv-global-assistant__resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整 AI 侧边栏宽度"
        aria-hidden={!assistantOpen}
        onPointerDown={beginResize}
      />
      <div className="kv-writing-assistant-rail kv-global-assistant__rail">
        <WritingAssistantPanel
          assistantCapabilities={assistantCapabilities}
          activeAssistantSessionId={activeAssistantSessionId}
          assistantMessages={assistantMessages}
          assistantModel={assistantModel}
          assistantPrompt={assistantPrompt}
          assistantSessions={assistantSessions}
          assistantProvider={assistantProvider}
          className={joinClassNames(
            "kv-global-assistant__pane",
            "kv-writing-assistant-pane--docked",
            assistantOpen
              ? "kv-writing-assistant-pane--open"
              : "kv-writing-assistant-pane--closed",
          )}
          isAssistantPending={isAssistantPending}
          latestAssistantReply={undefined}
          sceneTitle={snowflakeContext?.title ?? routeTitle(pathname || "")}
          showQuickActions
          onAssistantModelChange={setAssistantModel}
          onAssistantPromptChange={setAssistantPrompt}
          onAssistantProviderChange={(provider) => {
            setAssistantProvider(provider);
            setAssistantModel(
              provider === "deepseek"
                ? "deepseek-chat"
                : "claude-sonnet-4-20250514",
            );
          }}
          onArchiveSession={archiveAssistantSession}
          onClearMessages={clearAssistantMessages}
          onInsertLatestReply={() => undefined}
          onCreateSession={createAssistantSession}
          onQuickPrompt={submitQuickPrompt}
          onSelectSession={setActiveAssistantSessionId}
          onStopAssistant={stopAssistant}
          onSubmitPrompt={submitAssistantPrompt}
        />
      </div>
    </aside>
  );
}
