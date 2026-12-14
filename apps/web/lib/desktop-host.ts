import type { KamiRuntimeState } from "./desktop-runtime";
import type { SupportedAiProvider } from "@kaminoval/providers";

export interface KamiDesktopHost {
  close: () => Promise<void>;
  fetchAiModels: () => Promise<KamiAiModelCatalogResult>;
  getAiRuntimeStatus: () => Promise<KamiAiRuntimeStatus>;
  getInfo: () => Promise<KamiRuntimeState>;
  getProjectDataDir: (projectId: string) => Promise<KamiProjectDataDirResult>;
  getWorkspaceDirectory: (
    workspaceId: string,
  ) => Promise<KamiWorkspaceDirectoryResult>;
  getProjectNodePath: (
    projectId: string,
    kind: "chapter" | "character" | "location" | "writing-style",
    nodeId: string,
  ) => Promise<KamiProjectNodePathResult>;
  getProjectWorkspaceItemPath: (
    projectId: string,
    itemId: string,
  ) => Promise<KamiProjectWorkspaceItemPathResult>;
  getProjectWorkspaceCollectionPath: (
    projectId: string,
    kind: "note" | "research" | "trash",
  ) => Promise<KamiProjectWorkspaceCollectionPathResult>;
  getRuntimeStatus: () => Promise<KamiWebRuntimeStatus>;
  minimize: () => Promise<void>;
  openPath: (path: string) => Promise<void>;
  openProjectDataDir: (projectId: string) => Promise<void>;
  openWorkspaceDirectory: (workspaceId: string) => Promise<void>;
  openProjectNodeDir: (
    projectId: string,
    kind: "chapter" | "character" | "location" | "writing-style",
    nodeId: string,
  ) => Promise<void>;
  openProjectWorkspaceItemDir: (
    projectId: string,
    itemId: string,
  ) => Promise<void>;
  openProjectWorkspaceCollectionDir: (
    projectId: string,
    kind: "note" | "research" | "trash",
  ) => Promise<void>;
  openTutorial: () => Promise<void>;
  openUrl: (url: string | URL) => Promise<void>;
  importTextFile: (
    options?: KamiDesktopTextFilePickerOptions,
  ) => Promise<KamiDesktopTextFileImportResult | null>;
  pickProjectExportTarget: (
    options: KamiDesktopProjectExportPickerOptions,
  ) => Promise<string | null | undefined>;
  pickDirectory: (
    options?: KamiDesktopDirectoryPickerOptions,
  ) => Promise<string | null>;
  probeAiProvider: () => Promise<KamiAiProviderProbeResult>;
  quit: () => Promise<void>;
  restartRuntime: () => Promise<KamiWebRuntimeStatus>;
  saveProjectExportFile: (
    input: KamiProjectExportFileInput,
  ) => Promise<KamiProjectExportFileResult>;
  saveProjectImageAsset: (
    input: KamiProjectImageAssetInput,
  ) => Promise<KamiProjectImageAssetResult>;
  runtimeRequest: <TResponse = unknown>(
    path: string,
    method?: "DELETE" | "GET" | "PATCH" | "POST" | "PUT",
    body?: unknown,
  ) => Promise<TResponse>;
  runtime: KamiRuntimeState;
  setOpenAtLogin: (enabled: boolean) => Promise<void>;
  toggleMaximize: () => Promise<void>;
}

export interface KamiAiProviderProbeResult {
  error?: string;
  latencyMs?: number;
  model: string;
  ok: boolean;
  provider: SupportedAiProvider;
  sample?: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  } | null;
}

export interface KamiAiModelCatalogItem {
  contextWindowTokens?: number;
  id: string;
  label: string;
  provider: SupportedAiProvider;
  source: "fallback" | "remote";
  supportsReasoning: boolean;
  supportsSkillInvocation: boolean;
}

export interface KamiAiModelCatalogResult {
  activeModel: string;
  activeModelProfile?: KamiAiModelCatalogItem | null;
  activeProvider: SupportedAiProvider;
  catalog: {
    configured: boolean;
    error?: string;
    models: KamiAiModelCatalogItem[];
    provider: SupportedAiProvider;
    source: "fallback" | "remote";
  };
  requestedProvider: SupportedAiProvider;
}

export interface KamiAiRuntimeStatus {
  activeModel: string;
  activeModelProfile?: KamiAiModelCatalogItem | null;
  activeProvider: SupportedAiProvider;
  defaults: {
    maxTokens: number;
    temperature: number;
  };
  hasActiveApiKey: boolean;
  providers: Record<
    SupportedAiProvider,
    { configured: boolean; streaming: boolean }
  >;
  runtimeBoundary: "local-next-sidecar";
  supportedModels: KamiAiModelCatalogItem[];
  supportedProviders: SupportedAiProvider[];
}

export interface KamiProjectImageAssetInput {
  entityId: string;
  file: File;
  projectId: string;
  scope: "characters" | "locations" | "worldbuilding";
}

export interface KamiProjectImageAssetResult {
  filePath: string;
  publicPath: string;
}

export interface KamiProjectDataDirResult {
  path: string;
}

export interface KamiWorkspaceDirectoryResult {
  directoryPath: string;
}

export interface KamiProjectWorkspaceItemPathResult {
  directoryPath: string;
  filePath: string;
}

export interface KamiProjectWorkspaceCollectionPathResult {
  directoryPath: string;
  kind: "note" | "research" | "trash";
}

export interface KamiProjectNodePathResult {
  directoryPath: string;
  filePath: string;
}

export interface KamiProjectExportFileInput {
  blob: Blob;
  fileName: string;
  projectId: string;
  targetPath?: string;
}

export interface KamiProjectExportFileResult {
  directoryPath: string;
  filePath: string;
}

export interface KamiDesktopDirectoryPickerOptions {
  defaultPath?: string;
  title?: string;
}

export interface KamiDesktopTextFilePickerOptions {
  defaultPath?: string;
  title?: string;
}

export interface KamiDesktopProjectExportPickerOptions {
  defaultPath: string;
  title?: string;
}

export interface KamiDesktopTextFileImportResult {
  content: string;
  fileName: string;
  filePath: string;
}

export interface KamiWebRuntimeStatus {
  assetsRoot?: string | null;
  dataDir: string;
  launcher: "pnpm" | "shell-sidecar" | string;
  processId?: number | null;
  ready: boolean;
  startedAtMillis?: number | string | null;
  supervised: boolean;
  url: string;
}

declare global {
  interface Window {
    kamiDesktop?: KamiDesktopHost;
  }
}

async function getCurrentTauriWindow() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

const allowedRuntimeRequests = [
  { method: "GET", pattern: /^\/api\/settings\/local$/ },
  { method: "PATCH", pattern: /^\/api\/settings\/local$/ },
  { method: "GET", pattern: /^\/api\/settings\/ai\/models(?:\?.*)?$/ },
  { method: "GET", pattern: /^\/api\/settings\/ai\/status$/ },
  { method: "POST", pattern: /^\/api\/settings\/ai\/probe$/ },
  { method: "GET", pattern: /^\/api\/projects\/[^/]+\/data-dir$/ },
  { method: "GET", pattern: /^\/api\/workspace\/[^/]+\/directory$/ },
  {
    method: "GET",
    pattern: /^\/api\/projects\/[^/]+\/project-nodes\/[^/]+(?:\?.*)?$/,
  },
  { method: "PATCH", pattern: /^\/api\/projects\/[^/]+$/ },
  {
    method: "PATCH",
    pattern: /^\/api\/projects\/[^/]+\/project-nodes\/[^/]+(?:\?.*)?$/,
  },
  {
    method: "DELETE",
    pattern: /^\/api\/projects\/[^/]+\/project-nodes\/[^/]+(?:\?.*)?$/,
  },
  { method: "POST", pattern: /^\/api\/projects\/[^/]+\/novel-agent$/ },
  {
    method: "POST",
    pattern: /^\/api\/projects\/[^/]+\/novel-agent\/[^/]+\/artifact-patches$/,
  },
  {
    method: "GET",
    pattern: /^\/api\/projects\/[^/]+\/workspace-items\/[^/]+$/,
  },
  {
    method: "PATCH",
    pattern: /^\/api\/projects\/[^/]+\/workspace-items\/[^/]+$/,
  },
  {
    method: "DELETE",
    pattern: /^\/api\/projects\/[^/]+\/workspace-items\/[^/]+$/,
  },
  {
    method: "GET",
    pattern:
      /^\/api\/projects\/[^/]+\/workspace-collections\/(?:note|research|trash)$/,
  },
] as const;
const safeExternalUrlProtocols = new Set(["http:", "https:", "mailto:"]);
const trustedDesktopPaths = new Set<string>();

function trustDesktopPath(path: string | null | undefined) {
  const trimmed = path?.trim();

  if (trimmed) {
    trustedDesktopPaths.add(trimmed);
  }
}

function assertTrustedDesktopPath(path: string) {
  const trimmed = path.trim();

  if (!trimmed || !trustedDesktopPaths.has(trimmed)) {
    throw new Error(
      "Desktop path opening is limited to paths returned by KamiNoval desktop commands.",
    );
  }

  return trimmed;
}

function assertSafeExternalUrl(value: string | URL) {
  const parsed = value instanceof URL ? value : new URL(value);

  if (!safeExternalUrlProtocols.has(parsed.protocol)) {
    throw new Error(
      `Desktop external URL protocol is not allowed: ${parsed.protocol}`,
    );
  }

  return parsed.toString();
}

function normalizeRuntimeRequestPath(path: string) {
  try {
    const url = new URL(path, window.location.origin);

    if (url.origin !== window.location.origin) {
      throw new Error(
        "Desktop runtime requests must stay inside the local KamiNoval runtime.",
      );
    }

    return `${url.pathname}${url.search}`;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }

    throw new Error("Invalid desktop runtime request path.");
  }
}

function assertAllowedRuntimeRequest(
  path: string,
  method: "DELETE" | "GET" | "PATCH" | "POST" | "PUT",
) {
  const normalizedPath = normalizeRuntimeRequestPath(path);
  const allowed = allowedRuntimeRequests.some(
    (request) =>
      request.method === method && request.pattern.test(normalizedPath),
  );

  if (!allowed) {
    throw new Error(
      `Desktop runtime request is not allowed: ${method} ${normalizedPath}`,
    );
  }

  return normalizedPath;
}

export function installKamiDesktopHost(runtime: KamiRuntimeState) {
  if (typeof window === "undefined") {
    return;
  }

  if (!runtime.isDesktop) {
    delete window.kamiDesktop;
    return;
  }

  window.kamiDesktop = {
    runtime,
    async fetchAiModels() {
      return await window.kamiDesktop!.runtimeRequest<KamiAiModelCatalogResult>(
        "/api/settings/ai/models",
      );
    },
    async close() {
      await (await getCurrentTauriWindow()).close();
    },
    async getInfo() {
      return runtime;
    },
    async getAiRuntimeStatus() {
      return await window.kamiDesktop!.runtimeRequest<KamiAiRuntimeStatus>(
        "/api/settings/ai/status",
      );
    },
    async getProjectDataDir(projectId: string) {
      const result =
        await window.kamiDesktop!.runtimeRequest<KamiProjectDataDirResult>(
          `/api/projects/${encodeURIComponent(projectId)}/data-dir`,
        );
      trustDesktopPath(result.path);
      return result;
    },
    async getWorkspaceDirectory(workspaceId: string) {
      const result =
        await window.kamiDesktop!.runtimeRequest<KamiWorkspaceDirectoryResult>(
          `/api/workspace/${encodeURIComponent(workspaceId)}/directory`,
        );
      trustDesktopPath(result.directoryPath);
      return result;
    },
    async getProjectNodePath(
      projectId: string,
      kind: "chapter" | "character" | "location" | "writing-style",
      nodeId: string,
    ) {
      const result =
        await window.kamiDesktop!.runtimeRequest<KamiProjectNodePathResult>(
          `/api/projects/${encodeURIComponent(projectId)}/project-nodes/${encodeURIComponent(nodeId)}?kind=${encodeURIComponent(kind)}`,
        );
      trustDesktopPath(result.directoryPath);
      trustDesktopPath(result.filePath);
      return result;
    },
    async getProjectWorkspaceItemPath(projectId: string, itemId: string) {
      const result =
        await window.kamiDesktop!.runtimeRequest<KamiProjectWorkspaceItemPathResult>(
          `/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(itemId)}`,
        );
      trustDesktopPath(result.directoryPath);
      trustDesktopPath(result.filePath);
      return result;
    },
    async getProjectWorkspaceCollectionPath(
      projectId: string,
      kind: "note" | "research" | "trash",
    ) {
      const result =
        await window.kamiDesktop!.runtimeRequest<KamiProjectWorkspaceCollectionPathResult>(
          `/api/projects/${encodeURIComponent(projectId)}/workspace-collections/${kind}`,
        );
      trustDesktopPath(result.directoryPath);
      return result;
    },
    async getRuntimeStatus() {
      const { invoke } = await import("@tauri-apps/api/core");
      const status = await invoke<KamiWebRuntimeStatus>("web_runtime_status");
      trustDesktopPath(status.dataDir);
      trustDesktopPath(status.assetsRoot);
      return status;
    },
    async minimize() {
      await (await getCurrentTauriWindow()).minimize();
    },
    async openPath(path: string) {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_path_in_file_manager", {
        path: assertTrustedDesktopPath(path),
      });
    },
    async openProjectDataDir(projectId: string) {
      const result = await window.kamiDesktop?.getProjectDataDir(projectId);

      if (!result) {
        throw new Error("KamiNoval desktop host is not available.");
      }

      await window.kamiDesktop!.openPath(result.path);
    },
    async openWorkspaceDirectory(workspaceId: string) {
      const result =
        await window.kamiDesktop!.getWorkspaceDirectory(workspaceId);
      await window.kamiDesktop!.openPath(result.directoryPath);
    },
    async openProjectNodeDir(
      projectId: string,
      kind: "chapter" | "character" | "location" | "writing-style",
      nodeId: string,
    ) {
      const result = await window.kamiDesktop!.getProjectNodePath(
        projectId,
        kind,
        nodeId,
      );
      await window.kamiDesktop!.openPath(result.directoryPath);
    },
    async openProjectWorkspaceItemDir(projectId: string, itemId: string) {
      const result = await window.kamiDesktop!.getProjectWorkspaceItemPath(
        projectId,
        itemId,
      );
      await window.kamiDesktop!.openPath(result.directoryPath);
    },
    async openProjectWorkspaceCollectionDir(
      projectId: string,
      kind: "note" | "research" | "trash",
    ) {
      const result =
        await window.kamiDesktop!.getProjectWorkspaceCollectionPath(
          projectId,
          kind,
        );
      await window.kamiDesktop!.openPath(result.directoryPath);
    },
    async openTutorial() {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_novel_writing_tutorial");
    },
    async openUrl(url: string | URL) {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(assertSafeExternalUrl(url));
    },
    async importTextFile(options: KamiDesktopTextFilePickerOptions = {}) {
      const { invoke } = await import("@tauri-apps/api/core");
      const { open } = await import("@tauri-apps/plugin-dialog");
      const result = await open({
        defaultPath: options.defaultPath,
        directory: false,
        filters: [
          {
            name: "Text and Markdown",
            extensions: ["txt", "md", "markdown"],
          },
        ],
        multiple: false,
        title: options.title ?? "导入研究资料",
      });

      if (typeof result !== "string") {
        return null;
      }

      const importedFile = await invoke<KamiDesktopTextFileImportResult>(
        "read_text_file",
        {
          path: result,
        },
      );
      trustDesktopPath(importedFile.filePath);
      return importedFile;
    },
    async pickProjectExportTarget(
      options: KamiDesktopProjectExportPickerOptions,
    ) {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const extension = options.defaultPath
        .split(/[\\/]/u)
        .pop()
        ?.split(".")
        .pop()
        ?.toLowerCase();
      const allowedExtension = [
        "json",
        "md",
        "markdown",
        "txt",
        "zip",
      ].includes(extension ?? "")
        ? extension === "markdown"
          ? "md"
          : extension!
        : "zip";
      const filterName =
        allowedExtension === "zip"
          ? "ZIP 项目档案"
          : allowedExtension === "json"
            ? "JSON 档案"
            : "文本或 Markdown";
      const result = await save({
        defaultPath: options.defaultPath,
        filters: [{ name: filterName, extensions: [allowedExtension] }],
        title: options.title ?? "保存文件",
      });

      return typeof result === "string" ? result : null;
    },
    async pickDirectory(options: KamiDesktopDirectoryPickerOptions = {}) {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const result = await open({
        defaultPath: options.defaultPath,
        directory: true,
        multiple: false,
        title: options.title ?? "选择文件夹",
      });

      if (typeof result !== "string") {
        return null;
      }

      trustDesktopPath(result);
      return result;
    },
    async probeAiProvider() {
      return await window.kamiDesktop!.runtimeRequest<KamiAiProviderProbeResult>(
        "/api/settings/ai/probe",
        "POST",
      );
    },
    async quit() {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("quit_app");
    },
    async restartRuntime() {
      const { invoke } = await import("@tauri-apps/api/core");
      const status = await invoke<KamiWebRuntimeStatus>("restart_web_runtime");
      trustDesktopPath(status.dataDir);
      trustDesktopPath(status.assetsRoot);
      return status;
    },
    async saveProjectExportFile(input: KamiProjectExportFileInput) {
      const { invoke } = await import("@tauri-apps/api/core");
      const result = await invoke<KamiProjectExportFileResult>(
        "save_project_export_file",
        {
          dataBase64: await blobToBase64(input.blob),
          fileName: input.fileName,
          projectId: input.projectId,
          targetPath: input.targetPath,
        },
      );
      trustDesktopPath(result.directoryPath);
      trustDesktopPath(result.filePath);
      return result;
    },
    async saveProjectImageAsset(input: KamiProjectImageAssetInput) {
      const { invoke } = await import("@tauri-apps/api/core");
      const result = await invoke<KamiProjectImageAssetResult>(
        "save_project_image_asset",
        {
          dataBase64: await blobToBase64(input.file),
          entityId: input.entityId,
          fileName: input.file.name,
          mimeType: input.file.type,
          projectId: input.projectId,
          scope: input.scope,
        },
      );
      trustDesktopPath(result.filePath);
      return result;
    },
    async setOpenAtLogin(enabled: boolean) {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("set_open_at_login", { enabled });
    },
    async runtimeRequest<TResponse = unknown>(
      path: string,
      method: "DELETE" | "GET" | "PATCH" | "POST" | "PUT" = "GET",
      body?: unknown,
    ) {
      const requestPath = assertAllowedRuntimeRequest(path, method);
      const response = await fetch(requestPath, {
        method,
        headers:
          body === undefined
            ? undefined
            : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

      if (!response.ok) {
        const contentType = response.headers.get("content-type") ?? "";

        if (contentType.includes("application/json")) {
          const payload = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(
            payload?.error ||
              `KamiNoval runtime request failed: ${response.status} ${response.statusText}`,
          );
        }

        const text = await response.text().catch(() => "");
        throw new Error(
          text.trim() ||
            `KamiNoval runtime request failed: ${response.status} ${response.statusText}`,
        );
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        return (await response.text()) as TResponse;
      }

      return (await response.json()) as TResponse;
    },
    async toggleMaximize() {
      await (await getCurrentTauriWindow()).toggleMaximize();
    },
  };
}

async function blobToBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}
