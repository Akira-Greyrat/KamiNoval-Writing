"use client";

import { ReloadIcon } from "@radix-ui/react-icons";

import type {
  KamiAiModelCatalogResult,
  KamiAiProviderProbeResult,
  KamiAiRuntimeStatus,
  KamiWebRuntimeStatus,
} from "../lib/desktop-host";
import type { KamiRuntimeState } from "../lib/desktop-runtime";

interface DesktopRuntimePanelProps {
  aiModelCatalog: KamiAiModelCatalogResult | null;
  aiProbeResult: KamiAiProviderProbeResult | null;
  aiStatus: KamiAiRuntimeStatus | null;
  isAiModelsRefreshing: boolean;
  isAiProbing: boolean;
  isRefreshing: boolean;
  isRestarting: boolean;
  runtime: KamiRuntimeState;
  status: KamiWebRuntimeStatus | null;
  onClose: () => void;
  onFetchAiModels: () => void;
  onProbeAiProvider: () => void;
  onRefresh: () => void;
  onRestartRuntime: () => void;
}

function statusLabel(status: KamiWebRuntimeStatus | null) {
  if (!status) {
    return "等待连接";
  }

  return status.ready ? "运行中" : "启动中";
}

function valueOrFallback(value: string | undefined | null, fallback = "未提供") {
  return value?.trim() ? value : fallback;
}

function numberOrFallback(value: number | undefined | null) {
  return typeof value === "number" && Number.isFinite(value) ? value.toString() : "未托管";
}

function formatStartedAt(value: number | string | undefined | null) {
  if (value === undefined || value === null) {
    return "未托管";
  }

  const timestamp = typeof value === "string" ? Number(value) : value;

  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "未托管";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(timestamp));
}

export function DesktopRuntimePanel({
  aiModelCatalog,
  aiProbeResult,
  aiStatus,
  isAiModelsRefreshing,
  isAiProbing,
  isRefreshing,
  isRestarting,
  runtime,
  status,
  onClose,
  onFetchAiModels,
  onProbeAiProvider,
  onRefresh,
  onRestartRuntime,
}: DesktopRuntimePanelProps) {
  const runtimeUrl = status?.url ?? runtime.runtimeUrl;
  const ready = Boolean(status?.ready);
  const dataDir = status?.dataDir;
  const assetsRoot = status?.assetsRoot;

  return (
    <aside
      className="kv-desktop-runtime-panel"
      aria-label="桌面运行时状态"
      data-tauri-drag-region="false"
    >
      <div className="kv-desktop-runtime-panel__header">
        <div>
          <span>运行诊断</span>
          <strong>KamiNoval 本地服务</strong>
        </div>
        <button type="button" onClick={onClose} aria-label="关闭运行时面板">
          ×
        </button>
      </div>

      <div className="kv-desktop-runtime-panel__status">
        <span
          className={
            ready
              ? "kv-desktop-runtime-panel__status-dot kv-desktop-runtime-panel__status-dot--ready"
              : "kv-desktop-runtime-panel__status-dot"
          }
          aria-hidden="true"
        />
        <div>
          <strong>{statusLabel(status)}</strong>
          <p>{ready ? "本地服务已就绪。" : "正在等待本地服务响应。"}</p>
        </div>
      </div>

      <dl className="kv-desktop-runtime-panel__grid">
        <div>
          <dt>平台</dt>
          <dd>{valueOrFallback(runtime.platform)}</dd>
        </div>
        <div>
          <dt>应用版本</dt>
          <dd>{valueOrFallback(runtime.appVersion)}</dd>
        </div>
        <div>
          <dt>服务地址</dt>
          <dd>{valueOrFallback(runtimeUrl)}</dd>
        </div>
        <div>
          <dt>启动器</dt>
          <dd>{valueOrFallback(status?.launcher)}</dd>
        </div>
        <div>
          <dt>进程编号</dt>
          <dd>{numberOrFallback(status?.processId)}</dd>
        </div>
        <div>
          <dt>启动时间</dt>
          <dd>{formatStartedAt(status?.startedAtMillis)}</dd>
        </div>
        <div>
          <dt>数据目录</dt>
          <dd title={status?.dataDir}>{valueOrFallback(status?.dataDir)}</dd>
        </div>
        <div>
          <dt>资源目录</dt>
          <dd title={status?.assetsRoot ?? undefined}>{valueOrFallback(status?.assetsRoot)}</dd>
        </div>
      </dl>

      <div className="kv-desktop-runtime-panel__ai">
        <div>
          <span>AI 服务</span>
          <strong>{aiStatus?.hasActiveApiKey ? "已就绪" : "待配置"}</strong>
        </div>
        <p>
          {aiStatus
            ? `${aiStatus.activeProvider} · ${aiStatus.activeModel}`
            : "等待本地 runtime 返回模型状态。"}
        </p>
        {aiStatus ? (
          <dl>
            <div>
              <dt>流式</dt>
              <dd>{aiStatus.providers[aiStatus.activeProvider].streaming ? "支持" : "关闭"}</dd>
            </div>
            <div>
              <dt>温度</dt>
              <dd>{aiStatus.defaults.temperature}</dd>
            </div>
            <div>
              <dt>最大令牌数</dt>
              <dd>{aiStatus.defaults.maxTokens}</dd>
            </div>
            <div>
              <dt>运行边界</dt>
              <dd>{aiStatus.runtimeBoundary}</dd>
            </div>
          </dl>
        ) : null}
        {aiProbeResult ? (
          <div
            className={
              aiProbeResult.ok
                ? "kv-desktop-runtime-panel__ai-probe kv-desktop-runtime-panel__ai-probe--ok"
                : "kv-desktop-runtime-panel__ai-probe kv-desktop-runtime-panel__ai-probe--error"
            }
            role="status"
          >
            <strong>{aiProbeResult.ok ? "供应商可用" : "供应商不可用"}</strong>
            <span>
              {aiProbeResult.ok
                ? `${aiProbeResult.latencyMs ?? 0}ms · ${aiProbeResult.sample ?? "OK"}`
                : aiProbeResult.error ?? "探测失败"}
            </span>
          </div>
        ) : null}
        {aiModelCatalog ? (
          <div className="kv-desktop-runtime-panel__ai-models" role="status">
            <div>
              <strong>
                {aiModelCatalog.catalog.source === "remote" ? "远端模型" : "推荐模型"}
              </strong>
              <span>
                {aiModelCatalog.catalog.error ??
                  `${aiModelCatalog.catalog.provider} · ${aiModelCatalog.catalog.models.length} 个`}
              </span>
            </div>
            <ul>
              {aiModelCatalog.catalog.models.slice(0, 6).map((model) => (
                <li key={model.id}>
                  <span>{model.label}</span>
                  <code>{model.id}</code>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="kv-desktop-runtime-panel__actions">
        <button
          type="button"
          className="kv-desktop-runtime-panel__primary"
          onClick={() => {
            window.sessionStorage.setItem(
              "kaminoval:settings-return-origin",
              `${window.location.pathname}${window.location.search}`,
            );
            window.location.href = "/settings/ai";
          }}
        >
          设置
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={onProbeAiProvider}
          disabled={isAiProbing || !aiStatus?.hasActiveApiKey}
        >
          {isAiProbing ? "探测中" : "探测 AI"}
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={onFetchAiModels}
          disabled={isAiModelsRefreshing || !aiStatus}
        >
          {isAiModelsRefreshing ? "读取中" : "模型列表"}
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={onRestartRuntime}
          disabled={isRestarting}
        >
          {isRestarting ? "重启中" : "重启服务"}
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={() => runtimeUrl && void window.kamiDesktop?.openUrl(runtimeUrl)}
          disabled={!runtimeUrl}
        >
          打开服务
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={() => dataDir && void window.kamiDesktop?.openPath(dataDir)}
          disabled={!dataDir}
        >
          数据目录
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={() => assetsRoot && void window.kamiDesktop?.openPath(assetsRoot)}
          disabled={!assetsRoot}
        >
          资源目录
        </button>
        <button
          type="button"
          className="kv-desktop-runtime-panel__secondary"
          onClick={onRefresh}
          disabled={isRefreshing}
        >
          <ReloadIcon className={isRefreshing ? "kv-desktop-runtime-panel__spin" : undefined} />
          刷新
        </button>
      </div>
    </aside>
  );
}
