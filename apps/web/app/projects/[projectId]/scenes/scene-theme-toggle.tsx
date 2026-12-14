"use client";

import {
  type CSSProperties,
  type ChangeEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import * as Popover from "@/components/ui/popover";

import { normalizeAppTheme, type AppTheme } from "../../../../lib/app-theme";
import {
  applyLocalAppSettings,
  dispatchLocalAppSettings,
  LOCAL_SETTINGS_CHANGED_EVENT,
  type LocalAppSettings,
} from "../../../app-settings-effects";

type BackdropPreset = "mist" | "midnight";
type ThemePanelTab = "explore" | "custom";

interface ThemePreset {
  description: string;
  id: BackdropPreset;
  label: string;
  theme: AppTheme;
}

interface SavedThemePreset {
  createdAt: string;
  id: string;
  image: string;
  label: string;
  theme: AppTheme;
}

type PreviewStyle = CSSProperties & {
  "--kv-theme-card-image"?: string;
  "--kv-theme-preview-image"?: string;
};

const DEFAULT_BACKGROUND_IMAGE = "/account/auth-watercolor-story.png";
const SAVED_THEME_PRESETS_KEY = "savedThemePresets";
const ACTIVE_SAVED_THEME_ID_KEY = "activeSavedThemeId";

const THEME_PRESETS: ThemePreset[] = [
  { description: "明亮中性玻璃", id: "mist", label: "雾岭", theme: "light" },
  { description: "高对比夜间玻璃", id: "midnight", label: "深夜", theme: "dark" },
];

function parseSavedThemePresets(value: unknown): SavedThemePreset[] {
  if (typeof value !== "string" || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item): item is SavedThemePreset => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return false;
        }

        const candidate = item as Partial<SavedThemePreset>;
        return (
          typeof candidate.id === "string" &&
          typeof candidate.label === "string" &&
          typeof candidate.image === "string" &&
          /^(?:\/|https?:\/\/)/u.test(candidate.image) &&
          (candidate.theme === "light" || candidate.theme === "dark") &&
          typeof candidate.createdAt === "string"
        );
      })
      .slice(0, 20);
  } catch {
    return [];
  }
}

function createSavedThemeId() {
  return `theme-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function ThemeModeIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.35a5.65 5.65 0 0 0 0 11.3Z" fill="currentColor" opacity="0.9" />
      <circle cx="8" cy="8" r="5.65" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 2.35v11.3" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="m12.8 7.2-1.55 4.05-4.05 1.55 1.55-4.05 4.05-1.55Z" stroke="currentColor" strokeLinejoin="round" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="3.5" width="14" height="13" rx="2.2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="7.3" cy="7.6" r="1.2" fill="currentColor" />
      <path d="m4.7 14 3.7-3.7 2.4 2.2 1.7-1.6 2.8 3.1" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="8.7" cy="8.7" r="5.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="m12.6 12.6 3.3 3.3" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 13.8V4.5m0 0L6.8 7.7M10 4.5l3.2 3.2" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
      <path d="M4 13.5v1.2A1.8 1.8 0 0 0 5.8 16.5h8.4a1.8 1.8 0 0 0 1.8-1.8v-1.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function readResolvedTheme(): AppTheme {
  if (typeof document === "undefined") {
    return "light";
  }

  const root = document.documentElement;
  const theme = root.dataset.kvTheme ?? root.getAttribute("data-theme");
  return theme === "dark" ? "dark" : "light";
}

function normalizedBackgroundImage(value: unknown) {
  return typeof value === "string" && /^(?:\/|https?:\/\/)/u.test(value.trim())
    ? value.trim()
    : DEFAULT_BACKGROUND_IMAGE;
}

function normalizedBackdrop(value: unknown) {
  return typeof value === "string" &&
    [...THEME_PRESETS.map((preset) => preset.id), "custom"].includes(value)
    ? value
    : "mist";
}

async function saveAppearance(
  patch: LocalAppSettings,
): Promise<LocalAppSettings> {
  const response = await fetch("/api/settings/local", {
    body: JSON.stringify({ settings: patch }),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });

  if (!response.ok) {
    throw new Error("Failed to save appearance.");
  }

  const data = (await response.json()) as { settings?: LocalAppSettings };
  return data.settings ?? patch;
}

export function SceneThemeToggle() {
  const [resolvedTheme, setResolvedTheme] = useState<AppTheme>("light");
  const [backgroundPreset, setBackgroundPreset] = useState("mist");
  const [backgroundImage, setBackgroundImage] = useState(DEFAULT_BACKGROUND_IMAGE);
  const [savedThemePresets, setSavedThemePresets] = useState<SavedThemePreset[]>([]);
  const [activeSavedThemeId, setActiveSavedThemeId] = useState("");
  const [themeName, setThemeName] = useState("我的主题");
  const [themeMessage, setThemeMessage] = useState("");
  const [panelTab, setPanelTab] = useState<ThemePanelTab>("explore");
  const [query, setQuery] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredPresets = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term
      ? THEME_PRESETS.filter((preset) =>
          `${preset.label} ${preset.description}`.toLocaleLowerCase().includes(term),
        )
      : THEME_PRESETS;
  }, [query]);

  const filteredSavedThemePresets = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term
      ? savedThemePresets.filter((preset) =>
          `${preset.label} 自定义背景`.toLocaleLowerCase().includes(term),
        )
      : savedThemePresets;
  }, [query, savedThemePresets]);

  useEffect(() => {
    let cancelled = false;

    const syncFromSettings = (settings?: LocalAppSettings) => {
      if (cancelled) {
        return;
      }

      const nextSavedThemePresets = parseSavedThemePresets(
        settings?.[SAVED_THEME_PRESETS_KEY],
      );
      const nextActiveSavedThemeId =
        typeof settings?.[ACTIVE_SAVED_THEME_ID_KEY] === "string" &&
        nextSavedThemePresets.some(
          (preset) => preset.id === settings[ACTIVE_SAVED_THEME_ID_KEY],
        )
          ? String(settings[ACTIVE_SAVED_THEME_ID_KEY])
          : "";

      setResolvedTheme(normalizeAppTheme(settings?.theme ?? readResolvedTheme()));
      setBackgroundPreset(normalizedBackdrop(settings?.backgroundPreset));
      setBackgroundImage(normalizedBackgroundImage(settings?.backgroundImage));
      setSavedThemePresets(nextSavedThemePresets);
      setActiveSavedThemeId(nextActiveSavedThemeId);
    };

    void fetch("/api/settings/local", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          return;
        }

        const data = (await response.json()) as { settings?: LocalAppSettings };
        applyLocalAppSettings(data.settings ?? {});
        syncFromSettings(data.settings);
      })
      .catch(() => syncFromSettings());

    const onSettingsChanged = (event: Event) => {
      syncFromSettings((event as CustomEvent<LocalAppSettings>).detail);
    };
    const observer = new MutationObserver(() => setResolvedTheme(readResolvedTheme()));

    observer.observe(document.documentElement, {
      attributeFilter: ["data-kv-theme", "data-theme"],
      attributes: true,
    });
    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);

    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    };
  }, []);

  function selectAppearance({
    image = DEFAULT_BACKGROUND_IMAGE,
    preset,
    savedThemeId = "",
    theme,
  }: {
    image?: string;
    preset: string;
    savedThemeId?: string;
    theme: AppTheme;
  }) {
    const patch: LocalAppSettings = {
      [ACTIVE_SAVED_THEME_ID_KEY]: savedThemeId,
      backgroundImage: image,
      backgroundPreset: preset,
      theme,
    };

    setResolvedTheme(theme);
    setBackgroundPreset(preset);
    setBackgroundImage(image);
    setActiveSavedThemeId(savedThemeId);
    applyLocalAppSettings(patch);

    void saveAppearance(patch)
      .then(dispatchLocalAppSettings)
      .catch(() => undefined);
  }

  async function saveCurrentTheme(name: string, image = backgroundImage) {
    const normalizedName =
      name.trim().slice(0, 48) || `我的主题 ${savedThemePresets.length + 1}`;
    const savedTheme: SavedThemePreset = {
      createdAt: new Date().toISOString(),
      id: createSavedThemeId(),
      image,
      label: normalizedName,
      theme: resolvedTheme,
    };
    const nextSavedThemePresets = [savedTheme, ...savedThemePresets].slice(0, 20);
    const patch: LocalAppSettings = {
      [ACTIVE_SAVED_THEME_ID_KEY]: savedTheme.id,
      [SAVED_THEME_PRESETS_KEY]: JSON.stringify(nextSavedThemePresets),
      backgroundImage: savedTheme.image,
      backgroundPreset: "custom",
      theme: savedTheme.theme,
    };

    setSavedThemePresets(nextSavedThemePresets);
    setActiveSavedThemeId(savedTheme.id);
    setBackgroundPreset("custom");
    setBackgroundImage(savedTheme.image);
    setThemeName(savedTheme.label);
    applyLocalAppSettings(patch);

    const settings = await saveAppearance(patch);
    dispatchLocalAppSettings(settings);
    setThemeMessage(`已保存主题“${savedTheme.label}”。`);
    return savedTheme;
  }

  async function deleteSavedTheme(preset: SavedThemePreset) {
    if (!window.confirm(`删除主题“${preset.label}”？背景图片文件仍会保留在本机。`)) {
      return;
    }

    setUploadError("");
    setThemeMessage("");

    try {
      const nextSavedThemePresets = savedThemePresets.filter(
        (item) => item.id !== preset.id,
      );
      const deletingActiveTheme = activeSavedThemeId === preset.id;
      const patch: LocalAppSettings = {
        [ACTIVE_SAVED_THEME_ID_KEY]: deletingActiveTheme
          ? ""
          : activeSavedThemeId,
        [SAVED_THEME_PRESETS_KEY]: JSON.stringify(nextSavedThemePresets),
        ...(deletingActiveTheme
          ? {
              backgroundImage: DEFAULT_BACKGROUND_IMAGE,
              backgroundPreset: "mist",
              theme: "light",
            }
          : {}),
      };

      setSavedThemePresets(nextSavedThemePresets);
      if (deletingActiveTheme) {
        setActiveSavedThemeId("");
        setBackgroundPreset("mist");
        setBackgroundImage(DEFAULT_BACKGROUND_IMAGE);
        setResolvedTheme("light");
      }
      applyLocalAppSettings(patch);

      const settings = await saveAppearance(patch);
      dispatchLocalAppSettings(settings);
      setThemeMessage(`已删除主题“${preset.label}”。`);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "删除主题失败。");
    }
  }

  async function handleSaveCurrentTheme() {
    setUploadError("");
    setThemeMessage("");

    try {
      await saveCurrentTheme(themeName);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "保存主题失败。");
    }
  }

  async function uploadBackground(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    setUploadError("");
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("background", file);
      const response = await fetch("/api/settings/background", {
        body: formData,
        method: "POST",
      });
      const data = (await response.json()) as { error?: string; url?: string };

      if (!response.ok || !data.url) {
        throw new Error(data.error ?? "背景图片上传失败。");
      }

      const nextName = file.name.replace(/\.[^.]+$/u, "").trim() || "自定义背景";
      setThemeName(nextName);
      await saveCurrentTheme(nextName, data.url);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "背景图片上传失败。");
    } finally {
      setUploading(false);
    }
  }

  const customPreviewStyle: PreviewStyle = {
    "--kv-theme-preview-image": `url(${JSON.stringify(backgroundImage)})`,
  };

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="kv-theme-toggle"
          aria-label="打开外观与背景"
          title={`外观：${resolvedTheme === "dark" ? "深色" : "浅色"}`}
        >
          <span className="kv-theme-toggle__icon" aria-hidden="true">
            <ThemeModeIcon />
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Content
        align="end"
        className="kv-theme-studio"
        side="bottom"
        sideOffset={10}
        collisionPadding={12}
      >
        <aside className="kv-theme-studio__rail" aria-label="外观面板导航">
          <span className="kv-theme-studio__mark" aria-hidden="true">
            <ThemeModeIcon />
          </span>
          <button
            type="button"
            className={panelTab === "explore" ? "is-active" : ""}
            aria-label="探索主题"
            aria-pressed={panelTab === "explore"}
            onClick={() => setPanelTab("explore")}
          >
            <CompassIcon />
          </button>
          <button
            type="button"
            className={panelTab === "custom" ? "is-active" : ""}
            aria-label="自定义背景"
            aria-pressed={panelTab === "custom"}
            onClick={() => setPanelTab("custom")}
          >
            <ImageIcon />
          </button>
        </aside>

        <section className="kv-theme-studio__body" aria-label="外观与背景">
          <header className="kv-theme-studio__header">
            <div>
              <span className="kv-theme-studio__eyebrow">外观</span>
              <h2>{panelTab === "explore" ? "探索主题" : "自定义背景"}</h2>
            </div>
            <div className="kv-theme-studio__tabs" role="tablist" aria-label="主题面板">
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === "explore"}
                className={panelTab === "explore" ? "is-active" : ""}
                onClick={() => setPanelTab("explore")}
              >
                探索
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === "custom"}
                className={panelTab === "custom" ? "is-active" : ""}
                onClick={() => setPanelTab("custom")}
              >
                自定义
              </button>
            </div>
          </header>

          {panelTab === "explore" ? (
            <>
              <label className="kv-theme-studio__search">
                <SearchIcon />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索主题..."
                  aria-label="搜索主题"
                />
                <span>
                  {filteredPresets.length + filteredSavedThemePresets.length} 款
                </span>
              </label>

              <div className="kv-theme-studio__gallery" role="list">
                {filteredPresets.map((preset) => {
                  const active =
                    backgroundPreset === preset.id && resolvedTheme === preset.theme;

                  return (
                    <button
                      type="button"
                      role="listitem"
                      key={preset.id}
                      className={`kv-theme-card kv-theme-card--${preset.id}${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() =>
                        selectAppearance({
                          preset: preset.id,
                          theme: preset.theme,
                        })
                      }
                    >
                      <span className="kv-theme-card__radio" aria-hidden="true" />
                      <span className="kv-theme-card__copy">
                        <strong>{preset.label}</strong>
                        <small>{preset.description}</small>
                      </span>
                      <span className="kv-theme-card__mode">
                        {preset.theme === "dark" ? "深色" : "浅色"}
                      </span>
                    </button>
                  );
                })}
                {filteredSavedThemePresets.map((preset) => {
                  const active =
                    backgroundPreset === "custom" &&
                    activeSavedThemeId === preset.id;
                  const previewStyle: PreviewStyle = {
                    "--kv-theme-card-image": `url(${JSON.stringify(preset.image)})`,
                  };

                  return (
                    <div
                      className="kv-theme-card-shell"
                      key={preset.id}
                      role="listitem"
                    >
                      <button
                        type="button"
                        className={`kv-theme-card kv-theme-card--saved${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        style={previewStyle}
                        onClick={() =>
                          selectAppearance({
                            image: preset.image,
                            preset: "custom",
                            savedThemeId: preset.id,
                            theme: preset.theme,
                          })
                        }
                      >
                        <span className="kv-theme-card__radio" aria-hidden="true" />
                        <span className="kv-theme-card__copy">
                          <strong>{preset.label}</strong>
                          <small>自定义背景</small>
                        </span>
                        <span className="kv-theme-card__mode">
                          {preset.theme === "dark" ? "深色" : "浅色"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="kv-theme-card-shell__delete"
                        aria-label={`删除主题${preset.label}`}
                        onClick={() => void deleteSavedTheme(preset)}
                      >
                        删除
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="kv-theme-custom">
              <div
                className={`kv-theme-custom__preview kv-theme-card--${backgroundPreset}`}
                style={customPreviewStyle}
                aria-label="当前背景预览"
              >
                <span>
                  <strong>{backgroundPreset === "custom" ? "我的背景" : "当前背景"}</strong>
                  <small>{resolvedTheme === "dark" ? "深色毛玻璃" : "浅色毛玻璃"}</small>
                </span>
              </div>

              <div className="kv-theme-custom__controls">
                <div>
                  <h3>使用你的图片</h3>
                  <p>图片保存在本机，不会上传到云端。支持 JPG、PNG、WEBP、GIF，最大 10MB。</p>
                </div>
                <div className="kv-theme-custom__mode" aria-label="毛玻璃明暗">
                  <button
                    type="button"
                    className={resolvedTheme === "light" ? "is-active" : ""}
                    aria-pressed={resolvedTheme === "light"}
                    onClick={() =>
                      selectAppearance({
                        image: backgroundImage,
                        preset: backgroundPreset,
                        theme: "light",
                      })
                    }
                  >
                    浅色玻璃
                  </button>
                  <button
                    type="button"
                    className={resolvedTheme === "dark" ? "is-active" : ""}
                    aria-pressed={resolvedTheme === "dark"}
                    onClick={() =>
                      selectAppearance({
                        image: backgroundImage,
                        preset: backgroundPreset,
                        theme: "dark",
                      })
                    }
                  >
                    深色玻璃
                  </button>
                </div>
                <div className="kv-theme-custom__save">
                  <label>
                    <span>主题名称</span>
                    <input
                      type="text"
                      maxLength={48}
                      value={themeName}
                      onChange={(event) => setThemeName(event.target.value)}
                      placeholder="给当前主题命名"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleSaveCurrentTheme()}
                  >
                    保存当前主题
                  </button>
                </div>
                <button
                  type="button"
                  className="kv-theme-custom__upload"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon />
                  {uploading ? "正在导入..." : "选择背景图片"}
                </button>
                <input
                  ref={fileInputRef}
                  className="kv-theme-custom__file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={uploadBackground}
                />
                {themeMessage ? (
                  <p className="kv-theme-custom__message">{themeMessage}</p>
                ) : null}
                {uploadError ? <p className="kv-theme-custom__error">{uploadError}</p> : null}
              </div>
            </div>
          )}
        </section>
      </Popover.Content>
    </Popover.Root>
  );
}
