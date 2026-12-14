import { NextResponse } from "next/server";
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  SNOWFLAKE_STAGE_DEFINITIONS,
  normalizeSnowflakeStageOrder,
  type ProjectAssistantMessage,
  type ProjectAssistantSession,
  type ProjectAssistantThinkingTrace,
  type SnowflakeStageId,
  type SnowflakeStageDefinition,
} from "@kaminoval/domain";

import { getStorage } from "../../../../../../lib/storage";

interface WritingAssistantSessionPayload {
  action?: "archive" | "create" | "delete" | "restore";
  messages?: Array<Partial<ProjectAssistantMessage>>;
  sceneId?: string;
  sessionId?: string;
  scope?: "project" | "scene" | "snowflake";
  stageId?: string;
  stageOrder?: number;
}

const MAX_ASSISTANT_MESSAGES = 80;
const MAX_ASSISTANT_MESSAGE_LENGTH = 12_000;

interface DailyAssistantSessionFile {
  date: string;
  sessions: ProjectAssistantSession[];
  updatedAt: string;
  version: 1;
}

interface StoredProjectAssistantSession {
  archivedAt?: string;
  createdAt: string;
  id: string;
  messages: ProjectAssistantMessage[];
  scope: "project";
  updatedAt: string;
}

interface ProjectAssistantSessionStore {
  sessions: StoredProjectAssistantSession[];
  version: 1;
}

function createSessionId(sceneId: string) {
  return `assistant_session_${sceneId}`;
}

function createSnowflakeSessionId(stage: SnowflakeStageDefinition) {
  return `assistant_session_snowflake_${stage.id}`;
}

function createProjectSessionId() {
  return "assistant_session_project";
}

function createNewProjectSessionId() {
  return `assistant_session_project_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function previousDateKey(date = new Date()) {
  const previous = new Date(date);
  previous.setDate(previous.getDate() - 1);

  return localDateKey(previous);
}

function messageDateKey(message: ProjectAssistantMessage) {
  const date = new Date(message.createdAt);

  if (Number.isNaN(date.getTime())) {
    return localDateKey();
  }

  return localDateKey(date);
}

async function safeProjectSessionsDir(projectId: string) {
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) {
    throw new Error("Project not found.");
  }

  const targetDir = path.join(
    await storage.getProjectDataDirectoryPath(projectId),
    "session",
  );
  const projectsRoot = path.dirname(await storage.getProjectDataDirectoryPath(projectId));
  const legacyDir = path.join(projectsRoot, projectId, "session");

  if (path.resolve(legacyDir) !== path.resolve(targetDir)) {
    await migrateLegacySessionDirectory(legacyDir, targetDir);
  }

  return targetDir;
}

async function migrateLegacySessionDirectory(legacyDir: string, targetDir: string) {
  try {
    const entries = await readdir(legacyDir, { withFileTypes: true });
    await mkdir(targetDir, { recursive: true });

    for (const entry of entries) {
      if (!entry.isFile()) continue;

      const targetPath = path.join(targetDir, entry.name);
      try {
        await readFile(targetPath);
      } catch (error) {
        if (!(typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT")) {
          throw error;
        }
        await copyFile(path.join(legacyDir, entry.name), targetPath);
      }
    }

    await rm(legacyDir, { recursive: true, force: true });
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT")) {
      throw error;
    }
  }
}

async function sessionFilePath(projectId: string, dateKey: string) {
  return path.join(await safeProjectSessionsDir(projectId), `${dateKey}.json`);
}

async function projectSessionStorePath(projectId: string) {
  return path.join(await safeProjectSessionsDir(projectId), "project-sessions.json");
}

async function readDailySessionFile(
  projectId: string,
  dateKey: string,
): Promise<DailyAssistantSessionFile | null> {
  try {
    const raw = await readFile(await sessionFilePath(projectId, dateKey), "utf8");
    const parsed = JSON.parse(raw) as Partial<DailyAssistantSessionFile>;

    return {
      date: typeof parsed.date === "string" ? parsed.date : dateKey,
      sessions: Array.isArray(parsed.sessions)
        ? parsed.sessions.filter(isProjectAssistantSession)
        : [],
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
      version: 1,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return null;
    }

    throw error;
  }
}

async function writeDailySessionFile(
  projectId: string,
  file: DailyAssistantSessionFile,
) {
  const targetPath = await sessionFilePath(projectId, file.date);
  const dirPath = path.dirname(targetPath);
  const tempPath = path.join(
    dirPath,
    `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2)}.tmp`,
  );

  await mkdir(dirPath, { recursive: true });

  try {
    await writeFile(tempPath, `${JSON.stringify(file, null, 2)}\n`, "utf8");
    await rename(tempPath, targetPath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

function readSceneId(request: Request) {
  return new URL(request.url).searchParams.get("sceneId")?.trim() || "";
}

function readScope(request: Request) {
  const scope = new URL(request.url).searchParams.get("scope");

  if (scope === "snowflake" || scope === "project") {
    return scope;
  }

  return "scene";
}

function resolveSnowflakeStage(input: {
  stageId?: string;
  stageOrder?: number;
  url?: URL;
}) {
  if (input.stageId) {
    const byId = SNOWFLAKE_STAGE_DEFINITIONS.find(
      (stage) => stage.id === input.stageId,
    );

    if (byId) {
      return byId;
    }
  }

  const rawStageOrder =
    input.stageOrder ??
    Number(
      input.url?.searchParams.get("stage") ??
        input.url?.searchParams.get("stageOrder"),
    );
  const stageOrder = normalizeSnowflakeStageOrder(rawStageOrder);

  return (
    SNOWFLAKE_STAGE_DEFINITIONS.find((stage) => stage.order === stageOrder) ??
    SNOWFLAKE_STAGE_DEFINITIONS[0]
  );
}

function isProjectAssistantMessage(value: unknown): value is ProjectAssistantMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const message = value as Partial<ProjectAssistantMessage>;

  return (
    typeof message.id === "string" &&
    typeof message.content === "string" &&
    typeof message.createdAt === "string" &&
    (message.role === "assistant" ||
      message.role === "error" ||
      message.role === "user")
  );
}

function isProjectAssistantSession(value: unknown): value is ProjectAssistantSession {
  if (!value || typeof value !== "object") {
    return false;
  }

  const session = value as Partial<ProjectAssistantSession>;

  if (
    typeof session.id !== "string" ||
    typeof session.createdAt !== "string" ||
    typeof session.updatedAt !== "string" ||
    !Array.isArray(session.messages) ||
    !session.messages.every(isProjectAssistantMessage)
  ) {
    return false;
  }

  if (session.scope === "project") {
    return true;
  }

  if (session.scope === "scene") {
    return typeof (session as { sceneId?: unknown }).sceneId === "string";
  }

  if (session.scope === "snowflake") {
    const stageId = (session as { stageId?: unknown }).stageId;
    return stageId === undefined || typeof stageId === "string";
  }

  return false;
}

function sameSession(
  session: ProjectAssistantSession,
  input: {
    sceneId?: string;
    scope: "project" | "scene" | "snowflake";
    stageId?: string;
  },
) {
  if (session.scope !== input.scope) {
    return false;
  }

  if (input.scope === "project") {
    return true;
  }

  if (input.scope === "scene") {
    return session.scope === "scene" && session.sceneId === input.sceneId;
  }

  return session.scope === "snowflake" && session.stageId === input.stageId;
}

function mergeMessages(
  ...messageGroups: Array<ProjectAssistantMessage[] | undefined>
) {
  const messagesById = new Map<string, ProjectAssistantMessage>();

  for (const messages of messageGroups) {
    for (const message of messages ?? []) {
      messagesById.set(message.id, message);
    }
  }

  return [...messagesById.values()]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    .slice(-MAX_ASSISTANT_MESSAGES);
}

function isStoredProjectAssistantSession(
  value: unknown,
): value is StoredProjectAssistantSession {
  if (!isProjectAssistantSession(value) || value.scope !== "project") {
    return false;
  }

  const archivedAt = (value as { archivedAt?: unknown }).archivedAt;

  return archivedAt === undefined || typeof archivedAt === "string";
}

function sessionTitle(session: StoredProjectAssistantSession) {
  const firstPrompt = session.messages.find((message) => message.role === "user")?.content.trim();

  if (!firstPrompt) {
    return "新对话";
  }

  return firstPrompt.replace(/\s+/g, " ").slice(0, 34);
}

function summarizeProjectSession(session: StoredProjectAssistantSession) {
  return {
    archivedAt: session.archivedAt,
    createdAt: session.createdAt,
    id: session.id,
    messageCount: session.messages.length,
    title: sessionTitle(session),
    updatedAt: session.updatedAt,
  };
}

function mergeProjectSessions(
  sessions: StoredProjectAssistantSession[],
): StoredProjectAssistantSession[] {
  const byId = new Map<string, StoredProjectAssistantSession>();

  for (const session of sessions) {
    const existing = byId.get(session.id);
    if (!existing) {
      byId.set(session.id, { ...session, messages: [...session.messages] });
      continue;
    }

    byId.set(session.id, {
      archivedAt: session.archivedAt ?? existing.archivedAt,
      createdAt:
        session.createdAt.localeCompare(existing.createdAt) < 0
          ? session.createdAt
          : existing.createdAt,
      id: session.id,
      messages: mergeMessages(existing.messages, session.messages),
      scope: "project",
      updatedAt:
        session.updatedAt.localeCompare(existing.updatedAt) > 0
          ? session.updatedAt
          : existing.updatedAt,
    });
  }

  return [...byId.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

async function readProjectSessionStore(
  projectId: string,
): Promise<ProjectAssistantSessionStore | null> {
  try {
    const raw = await readFile(await projectSessionStorePath(projectId), "utf8");
    const parsed = JSON.parse(raw) as Partial<ProjectAssistantSessionStore>;

    return {
      sessions: Array.isArray(parsed.sessions)
        ? mergeProjectSessions(parsed.sessions.filter(isStoredProjectAssistantSession))
        : [],
      version: 1,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return null;
    }

    throw error;
  }
}

async function writeProjectSessionStore(
  projectId: string,
  store: ProjectAssistantSessionStore,
) {
  const targetPath = await projectSessionStorePath(projectId);
  const dirPath = path.dirname(targetPath);
  const tempPath = path.join(
    dirPath,
    `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.tmp`,
  );

  await mkdir(dirPath, { recursive: true });

  try {
    await writeFile(tempPath, `${JSON.stringify(store, null, 2)}\n`, "utf8");
    await rename(tempPath, targetPath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function readLegacyProjectSessions(
  projectId: string,
  legacySessions: ProjectAssistantSession[],
) {
  const sessions: StoredProjectAssistantSession[] = legacySessions
    .filter((session) => session.scope === "project")
    .map((session) => ({ ...session, scope: "project" }));

  try {
    const files = await readdir(await safeProjectSessionsDir(projectId));
    const dailyFiles = files.filter(
      (file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file),
    );
    const dailySessions = await Promise.all(
      dailyFiles.map((file) => readDailySessionFile(projectId, file.slice(0, -5))),
    );

    for (const file of dailySessions) {
      for (const session of file?.sessions ?? []) {
        if (session.scope === "project") {
          sessions.push({ ...session, scope: "project" });
        }
      }
    }
  } catch (error) {
    if (!(typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT")) {
      throw error;
    }
  }

  return mergeProjectSessions(sessions);
}

async function loadProjectSessionStore(
  projectId: string,
  legacySessions: ProjectAssistantSession[],
) {
  const existing = await readProjectSessionStore(projectId);
  if (existing) {
    return existing;
  }

  return {
    sessions: await readLegacyProjectSessions(projectId, legacySessions),
    version: 1 as const,
  };
}

function createEmptyProjectSession(id = createNewProjectSessionId()): StoredProjectAssistantSession {
  const now = new Date().toISOString();

  return {
    createdAt: now,
    id,
    messages: [],
    scope: "project",
    updatedAt: now,
  };
}

async function readSessionMessages(input: {
  legacySessions?: ProjectAssistantSession[];
  projectId: string;
  sceneId?: string;
  scope: "project" | "scene" | "snowflake";
  stageId?: string;
}) {
  const now = new Date();
  const yesterdayKey = previousDateKey(now);
  const todayKey = localDateKey(now);
  const [yesterdayFile, todayFile] = await Promise.all([
    readDailySessionFile(input.projectId, yesterdayKey),
    readDailySessionFile(input.projectId, todayKey),
  ]);
  const sessionFilter = (session: ProjectAssistantSession) =>
    sameSession(session, {
      sceneId: input.sceneId,
      scope: input.scope,
      stageId: input.stageId,
    });
  const yesterdaySession = yesterdayFile?.sessions.find(sessionFilter);
  const todaySession = todayFile?.sessions.find(sessionFilter);
  const legacySession =
    !yesterdaySession && !todaySession
      ? input.legacySessions?.find(sessionFilter)
      : null;
  const messages = mergeMessages(
    legacySession?.messages,
    yesterdaySession?.messages,
    todaySession?.messages,
  );

  return {
    fileDates: [yesterdayFile?.date, todayFile?.date].filter(Boolean),
    messages,
    session: todaySession ?? yesterdaySession ?? legacySession ?? null,
    updatedAt:
      todaySession?.updatedAt ??
      yesterdaySession?.updatedAt ??
      legacySession?.updatedAt ??
      null,
  };
}

async function writeTodaySession(input: {
  messages: ProjectAssistantMessage[];
  projectId: string;
  sceneId?: string;
  scope: "project" | "scene" | "snowflake";
  sessionId: string;
  stageId?: SnowflakeStageId;
}) {
  const now = new Date().toISOString();
  const date = localDateKey();
  const todayMessages = input.messages.filter(
    (message) => messageDateKey(message) === date,
  );
  const existingFile = await readDailySessionFile(input.projectId, date);
  const file: DailyAssistantSessionFile = existingFile ?? {
    date,
    sessions: [],
    updatedAt: now,
    version: 1,
  };
  const existingIndex = file.sessions.findIndex((session) =>
    sameSession(session, {
      sceneId: input.sceneId,
      scope: input.scope,
      stageId: input.stageId,
    }),
  );
  const baseSession = existingIndex >= 0 ? file.sessions[existingIndex] : null;
  const session: ProjectAssistantSession =
    input.scope === "project"
      ? {
          id: baseSession?.id ?? input.sessionId,
          scope: "project",
          messages: todayMessages,
          createdAt: baseSession?.createdAt ?? now,
          updatedAt: now,
        }
      : input.scope === "snowflake"
        ? {
            id: baseSession?.id ?? input.sessionId,
            scope: "snowflake",
            stageId: input.stageId,
            messages: todayMessages,
            createdAt: baseSession?.createdAt ?? now,
            updatedAt: now,
          }
        : {
            id: baseSession?.id ?? input.sessionId,
            scope: "scene",
            sceneId: input.sceneId ?? "",
            messages: todayMessages,
            createdAt: baseSession?.createdAt ?? now,
            updatedAt: now,
          };

  if (existingIndex >= 0) {
    file.sessions[existingIndex] = session;
  } else {
    file.sessions.push(session);
  }

  file.updatedAt = now;
  await writeDailySessionFile(input.projectId, file);

  return {
    date,
    session,
    updatedAt: now,
  };
}

function sanitizeAssistantMessages(
  messages: Array<Partial<ProjectAssistantMessage>> | undefined,
): ProjectAssistantMessage[] {
  const now = new Date().toISOString();

  return (messages ?? [])
    .filter(
      (message) =>
        message.role === "assistant" ||
        message.role === "error" ||
        message.role === "user",
    )
    .map((message, index) => ({
      id:
        typeof message.id === "string" && message.id.trim()
          ? message.id.trim()
          : `assistant_message_${Date.now()}_${index}`,
      role: message.role as ProjectAssistantMessage["role"],
      content: String(message.content ?? "").slice(
        0,
        MAX_ASSISTANT_MESSAGE_LENGTH,
      ),
      meta:
        typeof message.meta === "string" && message.meta.trim()
          ? message.meta.trim().slice(0, 120)
          : undefined,
      thinking: sanitizeThinkingTrace(message.thinking),
      createdAt:
        typeof message.createdAt === "string" && message.createdAt.trim()
          ? message.createdAt
          : now,
    }))
    .filter((message) => message.content.trim())
    .slice(-MAX_ASSISTANT_MESSAGES);
}

function sanitizeThinkingTrace(
  value: unknown,
): ProjectAssistantThinkingTrace | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const trace = value as Partial<ProjectAssistantThinkingTrace>;
  if (
    trace.status !== "done" &&
    trace.status !== "error" &&
    trace.status !== "pending"
  ) {
    return undefined;
  }

  const steps = Array.isArray(trace.steps)
    ? trace.steps
        .filter((step): step is string => typeof step === "string")
        .map((step) => step.trim().slice(0, 280))
        .filter(Boolean)
        .slice(0, 12)
    : [];
  if (!steps.length) {
    return undefined;
  }

  return {
    status: trace.status,
    steps,
    title:
      typeof trace.title === "string" && trace.title.trim()
        ? trace.title.trim().slice(0, 120)
        : undefined,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  const url = new URL(request.url);
  const scope = readScope(request);
  const sceneId = readSceneId(request);

  if (scope === "scene" && !sceneId) {
    return NextResponse.json({ error: "Missing sceneId." }, { status: 400 });
  }

  const project = await getStorage().loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  if (scope === "snowflake") {
    const stage = resolveSnowflakeStage({ url });
    const result = await readSessionMessages({
      legacySessions: project.assistantSessions,
      projectId,
      scope,
      stageId: stage.id,
    });

    return NextResponse.json({
      fileDates: result.fileDates,
      messages: result.messages,
      scope,
      sessionId: result.session?.id ?? createSnowflakeSessionId(stage),
      stageId: stage.id,
      stageOrder: stage.order,
      updatedAt: result.updatedAt,
    });
  }

  if (scope === "project") {
    const requestedSessionId = url.searchParams.get("sessionId")?.trim();
    const view = url.searchParams.get("view");
    const store = await loadProjectSessionStore(projectId, project.assistantSessions);

    if (view === "archived") {
      return NextResponse.json({
        scope,
        sessions: store.sessions
          .filter((session) => Boolean(session.archivedAt))
          .map(summarizeProjectSession),
      });
    }

    let activeSession = requestedSessionId
      ? store.sessions.find((session) => session.id === requestedSessionId)
      : store.sessions.find((session) => !session.archivedAt);

    if (!activeSession) {
      activeSession = createEmptyProjectSession(createProjectSessionId());
      store.sessions.unshift(activeSession);
      await writeProjectSessionStore(projectId, store);
    }

    return NextResponse.json({
      messages: activeSession.messages,
      scope,
      sessionId: activeSession.id,
      sessions: store.sessions
        .filter((session) => !session.archivedAt)
        .map(summarizeProjectSession),
      updatedAt: activeSession.updatedAt,
    });
  }

  const result = await readSessionMessages({
    legacySessions: project.assistantSessions,
    projectId,
    sceneId,
    scope,
  });

  return NextResponse.json({
    fileDates: result.fileDates,
    messages: result.messages,
    sceneId,
    sessionId: result.session?.id ?? createSessionId(sceneId),
    updatedAt: result.updatedAt,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  const payload = (await request
    .json()
    .catch(() => ({}))) as WritingAssistantSessionPayload;

  if (
    payload.action !== "archive" &&
    payload.action !== "create" &&
    payload.action !== "delete" &&
    payload.action !== "restore"
  ) {
    return NextResponse.json({ error: "Unsupported session action." }, { status: 400 });
  }

  const project = await getStorage().loadProject(projectId);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const store = await loadProjectSessionStore(projectId, project.assistantSessions);
  const now = new Date().toISOString();

  if (payload.action === "restore" || payload.action === "delete") {
    const sessionId = payload.sessionId?.trim();
    const sessionIndex = sessionId
      ? store.sessions.findIndex((entry) => entry.id === sessionId && entry.archivedAt)
      : -1;

    if (sessionIndex < 0) {
      return NextResponse.json({ error: "Archived session not found." }, { status: 404 });
    }

    if (payload.action === "restore") {
      const session = store.sessions[sessionIndex];
      delete session.archivedAt;
      session.updatedAt = now;
    } else {
      store.sessions.splice(sessionIndex, 1);
    }

    store.sessions = mergeProjectSessions(store.sessions);
    await writeProjectSessionStore(projectId, store);

    return NextResponse.json({
      scope: "project",
      sessions: store.sessions
        .filter((entry) => Boolean(entry.archivedAt))
        .map(summarizeProjectSession),
    });
  }

  if (payload.action === "archive") {
    const sessionId = payload.sessionId?.trim();
    const session = sessionId
      ? store.sessions.find((entry) => entry.id === sessionId)
      : undefined;

    if (session) {
      session.archivedAt = now;
      session.updatedAt = now;
    }
  }

  const session = createEmptyProjectSession();
  store.sessions.unshift(session);
  store.sessions = mergeProjectSessions(store.sessions);
  await writeProjectSessionStore(projectId, store);

  return NextResponse.json({
    messages: session.messages,
    scope: "project",
    sessionId: session.id,
    sessions: store.sessions
      .filter((entry) => !entry.archivedAt)
      .map(summarizeProjectSession),
    updatedAt: session.updatedAt,
  });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  const url = new URL(request.url);
  const urlSceneId = readSceneId(request);
  const payload = (await request
    .json()
    .catch(() => ({}))) as WritingAssistantSessionPayload;
  const scope =
    payload.scope === "snowflake" ||
    readScope(request) === "snowflake"
      ? "snowflake"
      : payload.scope === "project" || readScope(request) === "project"
        ? "project"
        : "scene";
  const sceneId = payload.sceneId?.trim() || urlSceneId;

  if (scope === "scene" && !sceneId) {
    return NextResponse.json({ error: "Missing sceneId." }, { status: 400 });
  }

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  if (scope === "snowflake") {
    const stage = resolveSnowflakeStage({
      stageId: payload.stageId,
      stageOrder: payload.stageOrder,
      url,
    });
    const messages = sanitizeAssistantMessages(payload.messages);
    const result = await writeTodaySession({
      messages,
      projectId,
      scope,
      sessionId: createSnowflakeSessionId(stage),
      stageId: stage.id,
    });

    return NextResponse.json({
      messages,
      scope,
      sessionDate: result.date,
      sessionId: result.session.id,
      stageId: stage.id,
      stageOrder: stage.order,
      updatedAt: result.updatedAt,
    });
  }

  if (scope === "project") {
    const sessionId =
      payload.sessionId?.trim() ||
      url.searchParams.get("sessionId")?.trim() ||
      createProjectSessionId();
    const store = await loadProjectSessionStore(projectId, project.assistantSessions);
    const messages = sanitizeAssistantMessages(payload.messages);
    const sessionIndex = store.sessions.findIndex((session) => session.id === sessionId);
    const existing = sessionIndex >= 0 ? store.sessions[sessionIndex] : null;
    const session: StoredProjectAssistantSession = {
      archivedAt: existing?.archivedAt,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      id: sessionId,
      messages,
      scope: "project",
      updatedAt: new Date().toISOString(),
    };

    if (sessionIndex >= 0) {
      store.sessions[sessionIndex] = session;
    } else {
      store.sessions.unshift(session);
    }
    store.sessions = mergeProjectSessions(store.sessions);
    await writeProjectSessionStore(projectId, store);

    return NextResponse.json({
      messages,
      scope,
      sessionId: session.id,
      sessions: store.sessions
        .filter((entry) => !entry.archivedAt)
        .map(summarizeProjectSession),
      updatedAt: session.updatedAt,
    });
  }

  if (!project.scenes.some((scene) => scene.id === sceneId)) {
    return NextResponse.json({ error: "Scene not found." }, { status: 404 });
  }

  const messages = sanitizeAssistantMessages(payload.messages);
  const result = await writeTodaySession({
    messages,
    projectId,
    sceneId,
    scope,
    sessionId: createSessionId(sceneId),
  });

  return NextResponse.json({
    messages,
    sceneId,
    sessionDate: result.date,
    sessionId: result.session.id,
    updatedAt: result.updatedAt,
  });
}
