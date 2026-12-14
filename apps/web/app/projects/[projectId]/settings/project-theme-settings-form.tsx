"use client";

import type { CSSProperties, ChangeEvent } from "react";
import { useState, useTransition } from "react";

import {
  DEFAULT_PROJECT_THEME,
  type ProjectTheme,
  type ProjectThemeFont,
  type ProjectThemeMode,
  type ProjectThemePreset,
} from "@kaminoval/domain";

import {
  SettingsRangeSlider,
  SettingsSelect,
} from "../../../../components/ui/settings-controls";

type ProjectThemeSettingsFormProps = {
  action: (formData: FormData) => Promise<void> | void;
  initialTheme: ProjectTheme;
  initialThemePresets: ProjectThemePreset[];
};

const modeOptions: Array<{ label: string; value: ProjectThemeMode }> = [
  { label: "跟随应用", value: "system" },
  { label: "浅色毛玻璃", value: "light" },
  { label: "深色毛玻璃", value: "dark" },
];

const fontOptions: Array<{ label: string; value: ProjectThemeFont }> = [
  { label: "应用默认", value: "system" },
  { label: "叙事衬线", value: "serif" },
  { label: "清晰无衬线", value: "sans" },
  { label: "霞鹜文楷", value: "wenkai" },
];

const fontPreview: Record<ProjectThemeFont, string> = {
  system: 'var(--font-kv-body), "Microsoft YaHei", sans-serif',
  serif: 'var(--font-kv-display), "Noto Serif SC", Georgia, serif',
  sans: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
  wenkai: '"LXGW WenKai", "KaiTi", "STKaiti", serif',
};

function previewBackground(value: string) {
  const normalized = value.trim();
  const safe =
    normalized.startsWith("/") ||
    normalized.startsWith("https://") ||
    normalized.startsWith("http://")
      ? normalized
      : DEFAULT_PROJECT_THEME.backgroundImage;

  return `linear-gradient(rgb(6 14 24 / 18%), rgb(6 14 24 / 18%)), url(${JSON.stringify(safe)})`;
}

function writeThemeToFormData(formData: FormData, theme: ProjectTheme) {
  formData.set("accent", theme.accent);
  formData.set("backgroundImage", theme.backgroundImage);
  formData.set("bodyFont", theme.bodyFont);
  formData.set("canvasBackground", theme.canvasBackground);
  formData.set("grainOpacity", String(theme.grainOpacity));
  formData.set("headingFont", theme.headingFont);
  formData.set("mode", theme.mode);
  formData.set("primary", theme.primary);
}

export function ProjectThemeSettingsForm({
  action,
  initialTheme,
  initialThemePresets,
}: ProjectThemeSettingsFormProps) {
  const [theme, setTheme] = useState(initialTheme);
  const [presetId, setPresetId] = useState("__current__");
  const [presetName, setPresetName] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const previewStyle = {
    "--preview-accent": theme.accent,
    "--preview-canvas": theme.canvasBackground,
    "--preview-primary": theme.primary,
    backgroundImage: previewBackground(theme.backgroundImage),
    fontFamily: fontPreview[theme.bodyFont],
  } as CSSProperties;

  function updateTheme<Key extends keyof ProjectTheme>(
    key: Key,
    value: ProjectTheme[Key],
  ) {
    setTheme((current) => ({ ...current, [key]: value }));
    setPresetId("__current__");
  }

  function selectPreset(value: string) {
    setPresetId(value);
    const preset = initialThemePresets.find((candidate) => candidate.id === value);
    if (preset) {
      setTheme({ ...preset.theme });
      setPresetName(preset.name);
    }
  }

  async function uploadBackground(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";

    if (!file) return;

    setUploadMessage("正在保存背景图片…");
    const upload = new FormData();
    upload.set("background", file);

    try {
      const response = await fetch("/api/settings/background", {
        method: "POST",
        body: upload,
      });
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; url?: string }
        | null;

      if (!response.ok || !payload?.url) {
        throw new Error(payload?.error ?? "背景图片上传失败。");
      }

      const nextTheme = { ...theme, backgroundImage: payload.url };
      const nextName = file.name.replace(/\.[^.]+$/, "").trim() || "自定义背景";
      setTheme(nextTheme);
      setPresetName(nextName);
      setPresetId("__current__");
      setUploadMessage("图片已上传，正在将当前配置保存为可切换主题…");

      const formData = new FormData();
      formData.set("intent", "save-preset");
      formData.set("presetName", nextName);
      writeThemeToFormData(formData, nextTheme);
      startTransition(() => {
        void action(formData);
      });
    } catch (error) {
      setUploadMessage(error instanceof Error ? error.message : "背景图片上传失败。");
    }
  }

  return (
    <form action={action} className="kv-project-theme-settings">
      <div className="kv-project-theme-settings__head">
        <div>
          <span>项目视觉</span>
          <h2>世界主题</h2>
          <p>只作用于当前项目。背景负责色彩，毛玻璃、文字和图标自动适配深浅模式。</p>
        </div>
        <span className="kv-project-theme-settings__scope">PROJECT SCOPE</span>
      </div>

      <div className="kv-project-theme-settings__layout">
        <div className="kv-project-theme-settings__fields">
          <label className="kv-project-theme-settings__field">
            <span>已保存主题</span>
            <small>选择一个方案后点击“应用当前主题”；删除方案不会影响正在使用的外观。</small>
            <SettingsSelect
              ariaLabel="已保存主题"
              onValueChange={selectPreset}
              options={[
                { label: "当前未命名主题", value: "__current__" },
                ...initialThemePresets.map((preset) => ({
                  label: preset.name,
                  value: preset.id,
                })),
              ]}
              value={presetId}
            />
            <input name="presetId" type="hidden" value={presetId === "__current__" ? "" : presetId} />
          </label>

          <label className="kv-project-theme-settings__field">
            <span>主题名称</span>
            <small>用于保存当前方案；上传背景图时会自动以文件名创建一个新主题。</small>
            <input
              name="presetName"
              onChange={(event) => setPresetName(event.target.value)}
              placeholder="例如：雾港晨光"
              type="text"
              value={presetName}
            />
          </label>

          <label className="kv-project-theme-settings__field">
            <span>显示模式</span>
            <small>可跟随应用，也可以让这个世界固定使用浅色或深色玻璃。</small>
            <SettingsSelect
              ariaLabel="项目显示模式"
              onValueChange={(value) => updateTheme("mode", value as ProjectThemeMode)}
              options={modeOptions}
              value={theme.mode}
            />
            <input name="mode" type="hidden" value={theme.mode} />
          </label>

          <div className="kv-project-theme-settings__color-grid">
            {(
              [
                ["primary", "主色", "用于主要动作和选中状态。"],
                ["accent", "强调色", "用于辅助标记和细节。"],
                ["canvasBackground", "画布底色", "作为玻璃下方的基础色。"],
              ] as const
            ).map(([key, label, description]) => (
              <label key={key} className="kv-project-theme-settings__color">
                <span>{label}</span>
                <small>{description}</small>
                <span className="kv-project-theme-settings__color-control">
                  <input
                    aria-label={label}
                    name={key}
                    onChange={(event) => updateTheme(key, event.target.value)}
                    type="color"
                    value={theme[key]}
                  />
                  <code>{theme[key]}</code>
                </span>
              </label>
            ))}
          </div>

          <label className="kv-project-theme-settings__field">
            <span>背景图片</span>
            <small>支持本地上传、站内绝对路径或 HTTP/HTTPS 图片地址；上传后会自动保存为一个新主题。</small>
            <input
              name="backgroundImage"
              onChange={(event) => updateTheme("backgroundImage", event.target.value)}
              placeholder="/project-assets/… 或 https://…"
              type="text"
              value={theme.backgroundImage}
            />
            <span className="kv-project-theme-settings__upload">
              <input
                accept="image/jpeg,image/png,image/webp,image/gif"
                aria-label="上传背景图片"
                disabled={isPending}
                onChange={(event) => void uploadBackground(event)}
                type="file"
              />
              <span>{uploadMessage || "JPG、PNG、WEBP 或 GIF，最大 10MB"}</span>
            </span>
          </label>

          <div className="kv-project-theme-settings__font-grid">
            <label className="kv-project-theme-settings__field">
              <span>标题字体</span>
              <SettingsSelect
                ariaLabel="项目标题字体"
                onValueChange={(value) =>
                  updateTheme("headingFont", value as ProjectThemeFont)
                }
                options={fontOptions}
                value={theme.headingFont}
              />
              <input name="headingFont" type="hidden" value={theme.headingFont} />
            </label>
            <label className="kv-project-theme-settings__field">
              <span>正文字体</span>
              <SettingsSelect
                ariaLabel="项目正文字体"
                onValueChange={(value) =>
                  updateTheme("bodyFont", value as ProjectThemeFont)
                }
                options={fontOptions}
                value={theme.bodyFont}
              />
              <input name="bodyFont" type="hidden" value={theme.bodyFont} />
            </label>
          </div>

          <div className="kv-project-theme-settings__field">
            <span>颗粒强度</span>
            <small>为背景增加克制的细颗粒；设为 0 可完全关闭。</small>
            <SettingsRangeSlider
              ariaLabel="项目背景颗粒强度"
              formatValue={(value) => `${Math.round(value * 100)}%`}
              max={0.2}
              min={0}
              onValueCommit={(value) => updateTheme("grainOpacity", value)}
              step={0.01}
              value={theme.grainOpacity}
            />
            <input name="grainOpacity" type="hidden" value={theme.grainOpacity} />
          </div>
        </div>

        <aside
          className="kv-project-theme-preview"
          data-preview-mode={theme.mode}
          style={previewStyle}
        >
          <div className="kv-project-theme-preview__bar">
            <span />
            <span>雾港档案 · 世界设定</span>
            <span>⌕</span>
          </div>
          <div className="kv-project-theme-preview__body">
            <nav>
              <small>我的世界</small>
              <span className="is-active">雾港码头</span>
              <span>守钟人</span>
              <span>潮汐历</span>
            </nav>
            <article>
              <small>地点</small>
              <h3 style={{ fontFamily: fontPreview[theme.headingFont] }}>雾港码头</h3>
              <p>潮汐退去时，旧船票会浮到石阶上。</p>
              <div>
                <span>第一章</span>
                <span>关键线索</span>
              </div>
            </article>
          </div>
        </aside>
      </div>

      <div className="kv-project-theme-settings__actions">
        <button
          onClick={() => setTheme({ ...DEFAULT_PROJECT_THEME })}
          type="button"
        >
          恢复默认
        </button>
        {presetId !== "__current__" ? (
          <button
            name="intent"
            onClick={(event) => {
              if (!window.confirm("删除这个已保存主题？当前正在使用的外观不会变化。")) {
                event.preventDefault();
              }
            }}
            type="submit"
            value="delete-preset"
          >
            删除所选主题
          </button>
        ) : null}
        <button disabled={isPending} name="intent" type="submit" value="save-preset">
          保存为新主题
        </button>
        <button disabled={isPending} name="intent" type="submit" value="save-theme">
          应用当前主题
        </button>
      </div>
    </form>
  );
}
