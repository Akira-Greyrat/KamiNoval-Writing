"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDownIcon, CheckIcon } from "@radix-ui/react-icons";
import { Select } from "radix-ui";
import type { SupportedAiProvider } from "@kaminoval/providers";

import { useSettingsLocale } from "../settings-locale";

type Provider = SupportedAiProvider;
type CatalogSource = "fallback" | "remote";

const PROVIDERS: Array<{ description: string; id: Provider; label: string }> = [
  { id: "anthropic", label: "Anthropic", description: "Claude · Messages" },
  { id: "deepseek", label: "DeepSeek", description: "Chat Completions" },
  { id: "openai", label: "OpenAI", description: "Chat Completions" },
  { id: "qwen", label: "通义千问", description: "DashScope 兼容接口" },
  { id: "zhipu", label: "智谱 AI", description: "GLM 兼容接口" },
  { id: "moonshot", label: "Moonshot", description: "Kimi 兼容接口" },
  { id: "doubao", label: "火山方舟", description: "豆包兼容接口" },
  { id: "siliconflow", label: "SiliconFlow", description: "OpenAI 兼容接口" },
];

const DEFAULT_MODELS: Record<Provider, string> = {
  anthropic: "claude-sonnet-4-20250514",
  deepseek: "deepseek-chat",
  openai: "gpt-4.1",
  qwen: "qwen-plus",
  zhipu: "glm-4-plus",
  moonshot: "moonshot-v1-128k",
  doubao: "doubao-seed-1-6-250615",
  siliconflow: "Qwen/Qwen3-235B-A22B-Instruct-2507",
};

interface ModelCatalogItem {
  contextWindowTokens?: number;
  id: string;
  label: string;
  provider: Provider;
  source: CatalogSource;
  supportsReasoning: boolean;
  supportsSkillInvocation: boolean;
}

interface ModelCatalogResult {
  activeModel: string;
  activeModelProfile?: ModelCatalogItem | null;
  activeProvider: Provider;
  catalog: {
    configured: boolean;
    error?: string;
    models: ModelCatalogItem[];
    provider: Provider;
    source: CatalogSource;
  };
  requestedProvider: Provider;
}

interface AiModelSettingsClientProps {
  initialHasApiKey: boolean;
  initialChapterTargetWordCount: number;
  initialMaxTokens: number;
  initialModel: string;
  initialProvider: Provider;
  initialTemperature: number;
  inputClassName: string;
}

async function shouldRefreshModelsAfterSave() {
  try {
    const response = await fetch("/api/settings/local", { cache: "no-store" });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json()) as {
      settings?: Record<string, unknown>;
    };
    return payload.settings?.providerFetchModelsOnSave === true;
  } catch {
    return false;
  }
}

function sourceLabel(source: CatalogSource, locale: "en" | "zh") {
  if (locale === "en") {
    return source === "remote"
      ? "Remote model catalog"
      : "Built-in recommended models";
  }

  return source === "remote" ? "远端模型目录" : "内置推荐模型";
}

export function AiModelSettingsClient({
  initialHasApiKey,
  initialChapterTargetWordCount,
  initialMaxTokens,
  initialModel,
  initialProvider,
  initialTemperature,
  inputClassName,
}: AiModelSettingsClientProps) {
  const locale = useSettingsLocale();
  const isEnglish = locale === "en";
  const [model, setModel] = useState(initialModel);
  const [provider, setProvider] = useState<Provider>(initialProvider);
  const [apiKey, setApiKey] = useState("");
  const [hasStoredApiKey, setHasStoredApiKey] = useState(initialHasApiKey);
  const [catalog, setCatalog] = useState<ModelCatalogResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [saveState, setSaveState] = useState<
    "error" | "idle" | "saving" | "saved"
  >("idle");
  const [saveError, setSaveError] = useState("");
  const [changeVersion, setChangeVersion] = useState(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const providerSelectionPendingRef = useRef(false);

  const refreshModels = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch(
        `/api/settings/ai/models?provider=${encodeURIComponent(provider)}`,
        {
          cache: "no-store",
        },
      );

      if (!response.ok) {
        throw new Error(`模型列表读取失败：${response.status}`);
      }

      const payload = (await response.json()) as ModelCatalogResult;
      setCatalog(payload);
      setHasStoredApiKey(payload.catalog.configured);
      if (providerSelectionPendingRef.current && payload.catalog.configured) {
        providerSelectionPendingRef.current = false;
        setChangeVersion((current) => current + 1);
      }
    } catch (error) {
      setCatalog({
        activeModel: "",
        activeProvider: provider,
        catalog: {
          configured: false,
          error: error instanceof Error ? error.message : "模型列表读取失败。",
          models: [],
          provider,
          source: "fallback",
        },
        requestedProvider: provider,
      });
    } finally {
      setIsLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    void refreshModels();
  }, [refreshModels]);

  useEffect(() => {
    if (!catalog) {
      return;
    }

    const matchesCurrentProvider = catalog.catalog.models.some(
      (item) => item.id === model,
    );
    if (matchesCurrentProvider) {
      return;
    }

    const fallbackModel = catalog.catalog.models[0]?.id ?? catalog.activeModel;
    if (fallbackModel && fallbackModel !== model) {
      setModel(fallbackModel);
      // A newly selected but unconfigured provider should not emit a failing
      // save merely because its fallback model became visible.
      if (catalog.catalog.configured) {
        setChangeVersion((current) => current + 1);
      }
    }
  }, [catalog, model]);

  useEffect(() => {
    if (changeVersion === 0) {
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    setSaveState("saving");
    setSaveError("");
    saveTimerRef.current = setTimeout(() => {
      void fetch("/api/settings/ai", {
        body: JSON.stringify({
          activeProvider: provider,
          activeModel: model,
          apiKey,
          chapterTargetWordCount: initialChapterTargetWordCount,
          maxTokens: initialMaxTokens,
          temperature: initialTemperature,
        }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
              error?: string;
            } | null;
            throw new Error(
              payload?.error ??
                (isEnglish
                  ? "Failed to save provider settings."
                  : "保存供应商设置失败。"),
            );
          }

          setSaveState("saved");
          providerSelectionPendingRef.current = false;
          if (apiKey) setHasStoredApiKey(true);
          window.dispatchEvent(new Event("kaminoval:ai-settings-changed"));

          if (await shouldRefreshModelsAfterSave()) {
            await refreshModels();
          }
        })
        .catch((error: unknown) => {
          setSaveError(
            error instanceof Error
              ? error.message
              : isEnglish
                ? "Failed to save provider settings."
                : "保存供应商设置失败。",
          );
          setSaveState("error");
        });
    }, 450);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [
    apiKey,
    changeVersion,
    initialChapterTargetWordCount,
    initialMaxTokens,
    initialTemperature,
    model,
    provider,
    refreshModels,
  ]);

  function markChanged() {
    setChangeVersion((current) => current + 1);
  }

  function updateModel(nextModel: string) {
    setModel(nextModel);
    markChanged();
  }

  function updateProvider(nextProvider: Provider) {
    if (nextProvider === provider) return;
    providerSelectionPendingRef.current = true;
    setProvider(nextProvider);
    setModel(DEFAULT_MODELS[nextProvider]);
    setApiKey("");
    setHasStoredApiKey(false);
  }

  function updateApiKey(nextApiKey: string) {
    setApiKey(nextApiKey);
    markChanged();
  }

  return (
    <section className="kv-settings-field-stack">
      <div className="kv-settings-field">
        <span>{isEnglish ? "Model provider" : "模型供应商"}</span>
        <Select.Root
          value={provider}
          onValueChange={(value) => updateProvider(value as Provider)}
        >
          <Select.Trigger
            className="kv-settings-radix-select"
            aria-label={isEnglish ? "Select model provider" : "选择模型供应商"}
          >
            <Select.Value />
            <Select.Icon className="kv-settings-radix-select__icon">
              <ChevronDownIcon />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content
              className="kv-settings-radix-select__content"
              position="popper"
            >
              <Select.Viewport className="kv-settings-radix-select__viewport">
                {PROVIDERS.map((item) => (
                  <Select.Item
                    key={item.id}
                    value={item.id}
                    className="kv-settings-radix-select__item"
                    title={item.description}
                  >
                    <Select.ItemText>{item.label}</Select.ItemText>
                    <Select.ItemIndicator className="kv-settings-radix-select__indicator">
                      <CheckIcon />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
        <small>
          {PROVIDERS.find((item) => item.id === provider)?.description}
        </small>
      </div>

      <label className="kv-settings-field">
        <span>{isEnglish ? "Current model" : "当前模型"}</span>
        <input
          value={model}
          onChange={(event) => updateModel(event.target.value)}
          placeholder="gpt-5.6-terra"
          className={inputClassName}
        />
      </label>

      <div className="kv-settings-field">
        <span>API Key</span>
        <input
          type="password"
          aria-label="API Key"
          value={apiKey ?? ""}
          onChange={(event) => updateApiKey(event.target.value)}
          placeholder={
            hasStoredApiKey
              ? isEnglish
                ? "A key is saved. Enter a new key to replace it."
                : "已保存 Key；输入新 Key 可替换"
              : "sk-..."
          }
          autoComplete="new-password"
          spellCheck={false}
          className={inputClassName}
        />
        <small>
          {isEnglish
            ? "Saved keys are never rendered back into this settings page."
            : "已保存的 Key 不会再渲染回设置页面。"}
        </small>
      </div>

      <div className="kv-settings-model-catalog">
        <div className="kv-settings-model-catalog__head">
          <div>
            <strong>
              {catalog
                ? sourceLabel(catalog.catalog.source, locale)
                : isEnglish
                  ? "Model catalog"
                  : "模型列表"}
            </strong>
            <p>
              {catalog?.catalog.error ??
                (catalog?.catalog.configured
                  ? isEnglish
                    ? "Models were loaded through the current API endpoint."
                    : "已通过当前 API 接口读取模型。"
                  : isEnglish
                    ? "Built-in recommended models are shown when no API key is configured."
                    : "未配置 API Key 时显示内置推荐模型。")}
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void refreshModels()}
          >
            {isLoading
              ? isEnglish
                ? "Loading"
                : "读取中"
              : isEnglish
                ? "Refresh models"
                : "刷新模型"}
          </button>
        </div>

        {catalog?.catalog.models.length ? (
          <div className="kv-settings-model-grid">
            {catalog.catalog.models.map((item) => (
              <button
                key={item.id}
                type="button"
                className={
                  model === item.id
                    ? "kv-settings-model-card kv-settings-model-card--active"
                    : "kv-settings-model-card"
                }
                onClick={() => updateModel(item.id)}
              >
                <span>
                  {item.label}
                  {model === item.id ? <em>正在使用</em> : null}
                </span>
                <code>{item.id}</code>
              </button>
            ))}
          </div>
        ) : (
          <p className="kv-settings-empty-line">
            {isEnglish
              ? "No models are available to display. You can still enter a model ID manually."
              : "暂时没有可展示的模型，仍可手动输入模型 ID。"}
          </p>
        )}
      </div>
      {saveState !== "idle" ? (
        <p className="kv-settings-local-status" aria-live="polite">
          {saveState === "saving"
            ? isEnglish
              ? "Saving automatically…"
              : "正在自动保存…"
            : saveState === "saved"
              ? isEnglish
                ? "Saved automatically."
                : "已自动保存。"
              : saveError}
        </p>
      ) : null}
    </section>
  );
}
