"use client";

import { useEffect, useMemo, useState } from "react";

import {
  SettingsRangeSlider,
  SettingsSelect,
  SettingsSwitch,
} from "@/components/ui/settings-controls";

import {
  LOCAL_SETTINGS_CHANGED_EVENT,
  applyLocalAppSettings,
  dispatchLocalAppSettings,
  type LocalAppSettings,
} from "../../app-settings-effects";
import {
  APP_KEYBOARD_SHORTCUTS,
  mergeKeyboardShortcuts,
  normalizeKeyboardShortcut,
  type AppKeyboardShortcut,
} from "../../../lib/keyboard-shortcuts";
import { normalizeAppTheme } from "../../../lib/app-theme";
import { DEFAULT_LOCAL_APP_SETTINGS } from "../../../lib/local-settings-defaults";

const LEGACY_STORAGE_KEY = "kaminoval.settings.local.v1";

type LocalSection =
  | "assistant"
  | "general"
  | "media"
  | "memory"
  | "persona"
  | "phone"
  | "providers"
  | "shortcuts"
  | "speech"
  | "terminal"
  | "tree"
  | "write";

type FieldKind = "checkbox" | "color" | "range" | "select" | "text";

type SettingsLocalClientProps =
  | { kind: "diagnostics" | "shortcuts" }
  | { kind: "local"; section: Exclude<LocalSection, "shortcuts"> };

interface LocalField {
  description: string;
  id: string;
  kind: FieldKind;
  label: string;
  max?: number;
  min?: number;
  options?: Array<{ label: string; value: string }>;
  placeholder?: string;
  step?: number;
  suffix?: string;
  value: boolean | number | string;
}

interface LocalGroup {
  fields: LocalField[];
  title: string;
}

type LocalSettings = LocalAppSettings;
type SettingsLocale = "en" | "zh";

const providerOptions = [
  { label: "DeepSeek", value: "deepseek" },
  { label: "Anthropic", value: "anthropic" },
];

const inheritProviderOptions = [
  { label: "Inherit default provider", value: "inherit" },
  ...providerOptions,
  { label: "Custom", value: "custom" },
];

const contextWindowOptions = [
  { label: "512K (default)", value: "524288" },
  { label: "1M", value: "1048576" },
];

const reasoningProtocolOptions = [
  { label: "None", value: "none" },
  { label: "Anthropic Thinking", value: "anthropic-thinking" },
];

const ZH_CN_TRANSLATIONS: Record<string, string> = {
  "ANSI 16 color palette": "ANSI 16 色板",
  "AI quick actions": "AI 快捷动作",
  "Aliases": "别名",
  "Allow selected text to be automatically quoted in polish actions.": "允许在润色类操作中自动引用选中文本。",
  "Application UI scale.": "应用界面缩放。",
  "Ask": "询问",
  "Ask every time": "每次询问",
  "Assistant behavior": "助手行为",
  "Assistant persona prompt.": "助手人格提示词。",
  "Audio and video generation": "音频与视频生成",
  "Auto": "自动",
  "Background": "背景",
  "Balanced": "平衡",
  "Base URL": "基础地址",
  "Beta": "测试版",
  "Black": "黑色",
  "Bright black": "亮黑",
  "Bright blue": "亮蓝",
  "Bright cyan": "亮青",
  "Bright green": "亮绿",
  "Bright magenta": "亮洋红",
  "Bright red": "亮红",
  "Bright white": "亮白",
  "Bright yellow": "亮黄",
  "Calm": "冷静",
  "Capture cancelled.": "已取消录制。",
  "Channel": "频道",
  "Channel label.": "频道标签。",
  "Chat Completions": "Chat Completions",
  "Anthropic Thinking": "Anthropic Thinking",
  "Check on launch": "启动时检查",
  "Chinese": "中文",
  "Choose another shortcut.": "请选择其他快捷键。",
  "Choose workspace": "选择工作区",
  "Click a shortcut, then press a new key combination. Esc cancels.": "点击某个快捷键后按下新的组合键，按 Esc 取消。",
  "Close main window.": "关闭主窗口。",
  "Close window": "关闭窗口",
  "Color mode": "颜色模式",
  "Comma separated model aliases.": "用逗号分隔的模型别名。",
  "Compatible": "兼容模式",
  "Completion model": "补全模型",
  "Completion provider": "补全供应商",
  "Computer Use": "计算机操作",
  "Computer-use mode hint.": "计算机操作模式提示。",
  "Concise": "简洁",
  "Confidence": "置信度",
  "Conflicts with": "与以下快捷键冲突：",
  "Context window": "上下文窗口",
  "Choose 512K by default, or 1M when supported by the current model and endpoint.": "默认使用 512K；当前模型和接口支持时可切换至 1M。",
  "Copy": "复制",
  "Copy selection.": "复制选中内容。",
  "Create": "创建",
  "Cursor": "光标",
  "Focus highlight": "焦点高亮",
  "Focus highlight color": "焦点高亮颜色",
  "Show a soft outline around keyboard-focused controls.": "为键盘焦点所在的控件显示柔和高亮边框。",
  "Custom": "自定义",
  "Custom Endpoint": "自定义端点",
  "Custom font": "自定义字体",
  "Custom font family when preset is Custom.": "当字体预设为自定义时使用的字体族。",
  "Cut": "剪切",
  "Cut selection.": "剪切选中内容。",
  "Dark": "深色",
  "Days to keep runtime logs.": "运行日志保留天数。",
  "Debounce": "防抖延迟",
  "Decrease window zoom.": "缩小窗口缩放。",
  "Default chat provider used by assistant and generation endpoints.": "助手与生成接口使用的默认聊天供应商。",
  "Default model": "默认模型",
  "Default model for assistant and generation endpoints.": "助手与生成接口使用的默认模型。",
  "Default shortcuts restored.": "已恢复默认快捷键。",
  "Default size": "默认尺寸",
  "Default video duration.": "默认视频时长。",
  "Default writing workspace root hint.": "默认写作工作区根目录提示。",
  "Diagnostics": "诊断",
  "Document language hint.": "文档语言提示。",
  "Duration": "时长",
  "Editor body font size.": "编辑器正文字号。",
  "Editor font": "编辑器字体",
  "Editor font preset.": "编辑器字体预设。",
  "Editor line height.": "编辑器行高。",
  "Enable future Claw phone bridge.": "启用未来的 Claw 手机桥接能力。",
  "Enable future memory injection.": "启用未来的记忆注入能力。",
  "Enable future worktree pool support.": "启用未来的 worktree 池支持。",
  "Enable proxy": "启用代理",
  "Enable runtime logs when log infrastructure is available.": "当日志基础设施可用时启用运行日志。",
  "Enable phone bridge": "启用手机桥接",
  "Endpoint format": "端点格式",
  "English": "英文",
  "Expand on open": "打开时展开",
  "Expand project tree when opening a project.": "打开项目时自动展开项目树。",
  "Expose computer-use capability when implemented.": "实现后向工具暴露计算机操作能力。",
  "Expose image generation capability to tools when implemented.": "实现后向工具暴露图像生成能力。",
  "Expose music generation capability when implemented.": "实现后向工具暴露音乐生成能力。",
  "Expose speech transcription capability when implemented.": "实现后向工具暴露语音转文本能力。",
  "Expose text-to-speech capability when implemented.": "实现后向工具暴露文本转语音能力。",
  "Expose video generation capability when implemented.": "实现后向工具暴露视频生成能力。",
  "Failed to load diagnostics.": "读取诊断信息失败。",
  "Failed to load local settings.": "读取本地设置失败。",
  "Failed to save local settings.": "保存本地设置失败。",
  "Fetch models on save": "保存后获取模型",
  "Foreground": "前景",
  "Format": "格式",
  "Green": "绿色",
  "High": "高",
  "IM provider": "即时通信供应商",
  "Image API base URL.": "图像 API 基础地址。",
  "Image API key.": "图像 API Key。",
  "Image API key": "图像 API Key",
  "Image Base URL": "图像基础地址",
  "Image generation": "图像生成",
  "Image generation capability to tools when implemented.": "实现后向工具暴露图像生成能力。",
  "Image model": "图像模型",
  "Image prompt": "图像提示词",
  "Image provider": "图像供应商",
  "Image provider.": "图像供应商。",
  "Image protocol": "图像协议",
  "Image request timeout.": "图像请求超时时间。",
  "Include prerelease": "包含预发布版本",
  "Include prerelease builds.": "包含预发布构建。",
  "Increase window zoom.": "放大窗口缩放。",
  "Inherit": "继承",
  "Inherit AI assistant": "继承 AI 助手",
  "Inherit default provider": "继承默认供应商",
  "Injection": "注入方式",
  "Injection mode.": "记忆注入方式。",
  "Inline completion": "行内补全",
  "Language": "语言",
  "Light": "浅色",
  "Large": "大",
  "Line height": "行距",
  "Long term memory": "长期记忆",
  "Low": "低",
  "LXGW WenKai, Microsoft YaHei": "LXGW WenKai, Microsoft YaHei",
  "Manual": "手动",
  "Max actions": "最大操作数",
  "Max actions per turn.": "每轮最大操作数。",
  "Max completion": "最大补全文本",
  "Max image dimension": "最大图像尺寸",
  "Maximum screenshot dimension.": "最大截图尺寸。",
  "Maximum suggested text length.": "建议文本的最大长度。",
  "Medium": "中",
  "Memory": "记忆",
  "Memory injection mode": "记忆注入模式",
  "Memory scope.": "记忆作用范围。",
  "Minimize to tray": "最小化到托盘",
  "Mode": "模式",
  "Model capability profile": "模型能力画像",
  "Mono": "等宽",
  "Monochrome": "单色",
  "Music generation": "音乐生成",
  "Music model": "音乐模型",
  "Music model.": "音乐模型。",
  "Music provider": "音乐供应商",
  "Music provider.": "音乐供应商。",
  "Native": "原生",
  "New conversation": "新建会话",
  "New project": "新建项目",
  "Nightly": "夜间版",
  "None": "无",
  "Off": "关闭",
  "On": "开启",
  "Open or close the terminal panel.": "打开或关闭终端面板。",
  "Open settings.": "打开设置。",
  "Open application settings.": "打开应用设置。",
  "Open settings": "打开设置",
  "Open workspace chooser.": "打开工作区选择器。",
  "OpenAI Images": "OpenAI 图片",
  "OpenAI Transcriptions": "OpenAI 转录",
  "Optional model override for inline completion.": "为行内补全单独指定可选模型。",
  "Output format.": "输出格式。",
  "Pause before requesting a suggestion.": "请求建议前的停顿时间。",
  "Paste": "粘贴",
  "Paste clipboard.": "粘贴剪贴板内容。",
  "Persona": "人格",
  "Persona workshop": "形象工坊",
  "Phone bridge": "连接手机",
  "Pool directory": "池目录",
  "Pool directory hint.": "worktree 池目录提示。",
  "Preferred language.": "首选语言。",
  "Prefer concise responses.": "优先使用简洁回复。",
  "Press keys...": "请按快捷键…",
  "Project": "项目",
  "Project tree": "项目树",
  "Prompt before install": "安装前确认",
  "Prompt prefix for future infographic generation.": "未来生成信息图时使用的提示词前缀。",
  "Provider": "供应商",
  "Provider profile": "供应商配置",
  "Provider profile.": "供应商配置。",
  "Provider proxy": "供应商代理",
  "Provider used by inline completion.": "行内补全使用的供应商。",
  "Proxy URL": "代理地址",
  "Proxy URL such as http://127.0.0.1:7890.": "代理地址，例如 http://127.0.0.1:7890。",
  "Quit": "退出",
  "Quit app": "退出应用",
  "Quit the app.": "退出应用。",
  "Reasoning effort": "推理强度",
  "Reasoning protocol": "推理协议",
  "Reasoning request protocol hint.": "推理请求协议提示。",
  "Use the unified Anthropic Thinking protocol when the model supports it.": "模型支持时，使用统一的 Anthropic Thinking 协议。",
  "Red": "红色",
  "Redact sensitive memory content.": "对敏感记忆内容进行脱敏。",
  "Redaction": "脱敏",
  "Redo": "重做",
  "Redo current edit.": "重做当前编辑。",
  "Reload": "重新加载",
  "Select focused content.": "全选当前焦点内容。",
  "Select all": "全选",
  "Reload window.": "重新加载窗口。",
  "Request endpoint format. Custom Endpoint uses Base URL as-is.": "请求端点格式。选择自定义端点时将直接使用基础地址。",
  "Anthropic Messages is used by default. Custom Endpoint uses Base URL as-is.": "默认使用 Anthropic Messages；选择自定义端点时将直接使用基础地址。",
  "Request timeout.": "请求超时时间。",
  "Reset": "重置",
  "Reset window zoom.": "重置窗口缩放。",
  "Rich": "丰富",
  "Runtime and local settings": "运行时与本地设置",
  "Runtime logs": "运行日志",
  "Runtime status has not been loaded.": "尚未读取运行时状态。",
  "Scope": "范围",
  "Search command or shortcut": "搜索命令或快捷键",
  "Selected text tools": "选中文本工具",
  "Selection": "选区",
  "Selection tools": "选区工具",
  "Send a desktop notification when an AI turn completes.": "AI 一轮完成后发送桌面通知。",
  "Serif": "衬线",
  "Shortcut saved.": "快捷键已保存。",
  "Show a subtle focus halo.": "显示轻微的聚焦光晕。",
  "Show in assistant": "在助手中显示",
  "Show inline completion suggestions when supported.": "在支持时显示行内补全建议。",
  "Show persona in assistant panel when implemented.": "实现后在助手面板中显示人格。",
  "Show quick action cards in the writing assistant panel.": "在写作助手面板中显示快捷动作卡片。",
  "Shows the current desktop runtime state and persisted local settings.": "显示当前桌面运行时状态与已持久化的本地设置。",
  "Small": "小",
  "Speech API base URL.": "语音 API 基础地址。",
  "Speech API key.": "语音 API Key。",
  "Speech Base URL": "语音基础地址",
  "Speech model": "语音模型",
  "Speech model.": "语音模型。",
  "Speech protocol": "语音协议",
  "Speech provider": "语音供应商",
  "Speech provider.": "语音供应商。",
  "Speech to text": "语音转文字",
  "Spotlight color": "聚光颜色",
  "Stable": "稳定版",
  "Start a new session.": "开始一个新会话。",
  "Stream idle timeout.": "流式空闲超时时间。",
  "Stream timeout": "流超时",
  "Switch between Agent and Plan input.": "在 Agent 与 Plan 输入模式间切换。",
  "System": "系统默认",
  "Terminal": "终端",
  "Terminal background.": "终端背景色。",
  "Terminal color mode.": "终端颜色模式。",
  "Terminal cursor.": "终端光标颜色。",
  "Terminal foreground.": "终端前景色。",
  "Terminal selection.": "终端选区颜色。",
  "Theme": "主题",
  "Text to speech": "文本转语音",
  "Token mode": "回复密度",
  "Text to speech capability when implemented.": "实现后向工具暴露文本转语音能力。",
  "Toggle Plan mode": "切换 Plan 模式",
  "Toggle terminal": "切换终端",
  "Toggle writing assistant": "切换写作助手",
  "Toggle project sidebar": "切换项目侧边栏",
  "Open or close the writing assistant.": "打开或关闭写作助手。",
  "Open or close the project sidebar.": "打开或关闭项目侧边栏。",
  "Create a new project.": "新建项目。",
  "Tone": "语气",
  "Tone preference.": "语气偏好。",
  "Tool permission": "工具权限",
  "Tool permission mode hint.": "工具权限模式提示。",
  "Turn completion notification": "回合完成通知",
  "Turn the selected text into a clear infographic.": "将选中文本整理为清晰的信息图。",
  "TTS model": "语音合成模型",
  "TTS model.": "语音合成模型。",
  "TTS provider": "语音合成供应商",
  "TTS provider.": "语音合成供应商。",
  "TTS voice": "语音合成音色",
  "TTS voice.": "语音合成音色。",
  "UI font size": "界面字号",
  "Undo": "撤销",
  "Undo current edit.": "撤销当前编辑。",
  "Unset": "未设置",
  "Zoom in": "放大",
  "Zoom out": "缩小",
  "Reset zoom": "重置缩放",
  "512K (default)": "512K（默认）",
  "Video generation": "视频生成",
  "Video model": "视频模型",
  "Video model.": "视频模型。",
  "Video polling interval.": "视频轮询间隔。",
  "Video provider": "视频供应商",
  "Video provider.": "视频供应商。",
  "Vision input": "视觉输入",
  "Voice": "音色",
  "Warm": "温暖",
  "WeChat": "微信",
  "Worktree pool directory hint.": "worktree 池目录提示。",
  "Worktree support": "Worktree 支持",
  "Workspace": "工作区",
  "Workspace root": "工作区根目录",
  "Workspace root for phone bridge.": "手机桥接使用的工作区根目录。",
  "Writing mode": "写作模式",
  "Writing workspace": "写作工作区",
  "Yellow": "黄色",
  " days": " 天",
  " chars": " 字符",
  " tokens": " tokens",
  "Appearance": "外观",
  "Compact or comfortable spacing.": "紧凑或舒适的界面间距。",
  Compact: "紧凑",
  Comfortable: "舒适",
  "Close action": "关闭行为",
  "Default reasoning effort hint.": "默认推理强度提示。",
  "Default workspace root hint.": "默认工作区根目录提示。",
  "Density": "密度",
  "Desktop behavior": "桌面行为",
  "Font size": "字体大小",
  "Git worktree": "Git 工作树",
  "Infographic prompt": "信息图提示词",
  "Keep main window hidden at desktop startup.": "在桌面启动时保持主窗口隐藏。",
  "Lightweight motion": "轻量动态效果",
  "Enable brief, subtle transitions for tabs, menus, and controls.": "为标签页、菜单和控件启用短促、克制的过渡效果。",
  "Log retention": "日志保留时长",
  "Open at login": "开机启动",
  "Override provider API base URL.": "覆盖供应商 API 基础地址。",
  "Register or remove KamiNoval from Windows startup.": "将 KamiNoval 添加到或移出 Windows 开机启动。",
  "Refresh model catalog after saving provider settings.": "保存供应商设置后刷新模型目录。",
  "Start minimized": "启动时最小化",
  "Whether this model profile supports image input.": "该模型能力画像是否支持图像输入。",
  "Window close behavior.": "窗口关闭行为。",
};

function normalizeLocale(value: unknown): SettingsLocale {
  return typeof value === "string" && value.toLowerCase().startsWith("en") ? "en" : "zh";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readDocumentLocale(): SettingsLocale {
  if (typeof document === "undefined") {
    return "zh";
  }

  return normalizeLocale(document.documentElement.lang);
}

function translateText(locale: SettingsLocale, value?: string) {
  if (!value) {
    return value ?? "";
  }

  if (locale !== "zh") {
    return value;
  }

  return ZH_CN_TRANSLATIONS[value] ?? value;
}

function localizeField(field: LocalField, locale: SettingsLocale): LocalField {
  return {
    ...field,
    description: translateText(locale, field.description),
    label: translateText(locale, field.label),
    options: field.options?.map((option) => ({
      ...option,
      label: translateText(locale, option.label),
    })),
    placeholder: field.placeholder ? translateText(locale, field.placeholder) : undefined,
    suffix: field.suffix ? translateText(locale, field.suffix) : undefined,
  };
}

function localizeGroup(group: LocalGroup, locale: SettingsLocale): LocalGroup {
  return {
    ...group,
    fields: group.fields.map((field) => localizeField(field, locale)),
    title: translateText(locale, group.title),
  };
}

function localizeShortcutCommand<
  T extends { description: string; label: string }
>(command: T, locale: SettingsLocale): T {
  return {
    ...command,
    description: translateText(locale, command.description),
    label: translateText(locale, command.label),
  };
}

function useSettingsLocale() {
  const [locale, setLocale] = useState<SettingsLocale>(() => readDocumentLocale());

  useEffect(() => {
    let cancelled = false;

    void loadStoredSettings()
      .then((stored) => {
        if (!cancelled) {
          setLocale(normalizeLocale(stored.locale));
        }
      })
      .catch(() => undefined);

    const onSettingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (isRecord(detail) && "locale" in detail) {
        setLocale(normalizeLocale(detail.locale));
      }
    };

    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    };
  }, []);

  return [locale, setLocale] as const;
}

const terminalColorFields: LocalField[] = [
  ["terminalAnsiBlack", "Black", "#1f2937"],
  ["terminalAnsiRed", "Red", "#ef4444"],
  ["terminalAnsiGreen", "Green", "#22c55e"],
  ["terminalAnsiYellow", "Yellow", "#eab308"],
  ["terminalAnsiBlue", "Blue", "#3b82f6"],
  ["terminalAnsiMagenta", "Magenta", "#d946ef"],
  ["terminalAnsiCyan", "Cyan", "#06b6d4"],
  ["terminalAnsiWhite", "White", "#e5e7eb"],
  ["terminalAnsiBrightBlack", "Bright black", "#64748b"],
  ["terminalAnsiBrightRed", "Bright red", "#f87171"],
  ["terminalAnsiBrightGreen", "Bright green", "#4ade80"],
  ["terminalAnsiBrightYellow", "Bright yellow", "#facc15"],
  ["terminalAnsiBrightBlue", "Bright blue", "#60a5fa"],
  ["terminalAnsiBrightMagenta", "Bright magenta", "#e879f9"],
  ["terminalAnsiBrightCyan", "Bright cyan", "#22d3ee"],
  ["terminalAnsiBrightWhite", "Bright white", "#f8fafc"],
].map(([id, label, value]) => ({
  description: "ANSI palette color used by terminal rendering.",
  id,
  kind: "color" as const,
  label,
  value,
}));

const sectionGroups: Record<LocalSection, LocalGroup[]> = {
  providers: [
    {
      title: "Provider profile",
      fields: [
        {
          description: "Anthropic Messages is used by default. Custom Endpoint uses Base URL as-is.",
          id: "providerEndpointFormat",
          kind: "select",
          label: "Endpoint format",
          options: [
            { label: "Messages", value: "messages" },
            { label: "Custom Endpoint", value: "custom_endpoint" },
          ],
          value: "messages",
        },
        {
          description: "Override provider API base URL.",
          id: "providerBaseUrl",
          kind: "text",
          label: "Base URL",
          placeholder: "https://api.anthropic.com/v1",
          value: "",
        },
        {
          description: "Refresh model catalog after saving provider settings.",
          id: "providerFetchModelsOnSave",
          kind: "checkbox",
          label: "Fetch models on save",
          value: true,
        },
      ],
    },
    {
      title: "Provider proxy",
      fields: [
        {
          id: "providerProxyEnabled",
          kind: "checkbox",
          label: "Enable proxy",
          description: "",
          value: false,
        },
        {
          description: "Proxy URL such as http://127.0.0.1:7890.",
          id: "providerProxyUrl",
          kind: "text",
          label: "Proxy URL",
          placeholder: "http://127.0.0.1:7890",
          value: "",
        },
      ],
    },
    {
      title: "Model capability profile",
      fields: [
        {
          description: "Choose 512K by default, or 1M when supported by the current model and endpoint.",
          id: "modelProfileContextWindow",
          kind: "select",
          label: "Context window",
          options: contextWindowOptions,
          value: "524288",
        },
        {
          description: "Use the unified Anthropic Thinking protocol when the model supports it.",
          id: "modelProfileReasoningProtocol",
          kind: "select",
          label: "Reasoning protocol",
          options: reasoningProtocolOptions,
          value: "none",
        },
        {
          description: "Default reasoning effort hint.",
          id: "modelProfileReasoningEffort",
          kind: "select",
          label: "Reasoning effort",
          options: [
            { label: "Auto", value: "auto" },
            { label: "Off", value: "off" },
            { label: "Low", value: "low" },
            { label: "Medium", value: "medium" },
            { label: "High", value: "high" },
          ],
          value: "auto",
        },
        {
          description: "Whether this model profile supports image input.",
          id: "modelProfileVision",
          kind: "checkbox",
          label: "Vision input",
          value: false,
        },
        {
          description: "Comma separated model aliases.",
          id: "modelProfileAliases",
          kind: "text",
          label: "Aliases",
          placeholder: "deepseek-chat, deepseek-v4",
          value: "",
        },
      ],
    },
  ],
  general: [
    {
      title: "Appearance",
      fields: [
        {
          description: "Document language hint.",
          id: "locale",
          kind: "select",
          label: "Language",
          options: [
            { label: "Chinese", value: "zh" },
            { label: "English", value: "en" },
          ],
          value: "zh",
        },
        {
          description: "Application UI scale.",
          id: "uiFontScale",
          kind: "select",
          label: "UI font size",
          options: [
            { label: "Small", value: "small" },
            { label: "Medium", value: "medium" },
            { label: "Large", value: "large" },
          ],
          value: "small",
        },
        {
          description: "Compact or comfortable spacing.",
          id: "uiDensity",
          kind: "select",
          label: "Density",
          options: [
            { label: "Compact", value: "compact" },
            { label: "Comfortable", value: "comfortable" },
          ],
          value: "compact",
        },
        {
          description: "Enable brief, subtle transitions for tabs, menus, and controls.",
          id: "lightweightMotion",
          kind: "checkbox",
          label: "Lightweight motion",
          value: true,
        },
        {
          description: "Default workspace root hint.",
          id: "workspaceRoot",
          kind: "text",
          label: "Workspace root",
          placeholder: "D:\\Writing",
          value: "",
        },
      ],
    },
    {
      title: "Desktop behavior",
      fields: [
        {
          description: "Register or remove KamiNoval from Windows startup.",
          id: "openAtLogin",
          kind: "checkbox",
          label: "Open at login",
          value: false,
        },
        {
          description: "Keep main window hidden at desktop startup.",
          id: "startMinimized",
          kind: "checkbox",
          label: "Start minimized",
          value: false,
        },
        {
          description: "Window close behavior.",
          id: "closeAction",
          kind: "select",
          label: "Close action",
          options: [
            { label: "Ask every time", value: "ask" },
            { label: "Minimize to tray", value: "tray" },
            { label: "Quit app", value: "quit" },
          ],
          value: DEFAULT_LOCAL_APP_SETTINGS.closeAction,
        },
        {
          description: "Send a desktop notification when an AI turn completes.",
          id: "turnCompleteNotification",
          kind: "checkbox",
          label: "Turn completion notification",
          value: DEFAULT_LOCAL_APP_SETTINGS.turnCompleteNotification,
        },
        {
          description: "Enable runtime logs when log infrastructure is available.",
          id: "logEnabled",
          kind: "checkbox",
          label: "Runtime logs",
          value: DEFAULT_LOCAL_APP_SETTINGS.logEnabled,
        },
        {
          description: "Days to keep runtime logs.",
          id: "logRetentionDays",
          kind: "range",
          label: "Log retention",
          max: 90,
          min: 1,
          step: 1,
          suffix: " days",
          value: 14,
        },
      ],
    },
    {
      title: "Focus highlight",
      fields: [
        {
          description: "Show a soft outline around keyboard-focused controls.",
          id: "cursorSpotlight",
          kind: "checkbox",
          label: "Focus highlight",
          value: true,
        },
        {
          description: "Focus highlight color",
          id: "cursorSpotlightColor",
          kind: "color",
          label: "Focus highlight color",
          value: "#3d84d8",
        },
      ],
    },
  ],
  write: [
    {
      title: "Writing mode",
      fields: [
        {
          description: "Default writing workspace root hint.",
          id: "writeWorkspaceRoot",
          kind: "text",
          label: "Writing workspace",
          placeholder: "D:\\Writing\\Projects",
          value: "",
        },
        {
          description: "Editor font preset.",
          id: "writeFontPreset",
          kind: "select",
          label: "Editor font",
          options: [
            { label: "System", value: "system" },
            { label: "Serif", value: "serif" },
            { label: "Mono", value: "mono" },
            { label: "Custom", value: "custom" },
          ],
          value: "system",
        },
        {
          description: "Custom font family when preset is Custom.",
          id: "writeCustomFontFamily",
          kind: "text",
          label: "Custom font",
          placeholder: "LXGW WenKai, Microsoft YaHei",
          value: "",
        },
        {
          description: "Editor body font size.",
          id: "writeFontSizePx",
          kind: "range",
          label: "Font size",
          max: 48,
          min: 10,
          step: 1,
          suffix: "px",
          value: 16,
        },
        {
          description: "Editor line height.",
          id: "writeLineHeight",
          kind: "range",
          label: "Line height",
          max: 2.4,
          min: 1,
          step: 0.05,
          value: 1.8,
        },
      ],
    },
    {
      title: "Selected text tools",
      fields: [
        {
          description: "Allow selected text to be automatically quoted in polish actions.",
          id: "writeSelectionToolbarEnabled",
          kind: "checkbox",
          label: "Selection tools",
          value: true,
        },
        {
          description: "Show quick action cards in the writing assistant panel.",
          id: "writeQuickActionsEnabled",
          kind: "checkbox",
          label: "AI quick actions",
          value: true,
        },
        {
          description: "Prompt prefix for future infographic generation.",
          id: "writeInfographicPrompt",
          kind: "text",
          label: "Infographic prompt",
          placeholder: "Turn the selected text into a clear infographic.",
          value: "",
        },
      ],
    },
  ],
  media: [
    {
      title: "Image generation",
      fields: [
        { description: "Expose image generation capability to tools when implemented.", id: "imageGenerationEnabled", kind: "checkbox", label: "Image generation", value: false },
        { description: "Image provider.", id: "imageProviderId", kind: "select", label: "Image provider", options: inheritProviderOptions, value: "inherit" },
        { description: "Image API protocol.", id: "imageProtocol", kind: "select", label: "Image protocol", options: [{ label: "OpenAI Images", value: "openai-images" }, { label: "Compatible", value: "openai-compatible" }, { label: "Custom", value: "custom" }], value: "openai-images" },
        { description: "Image API base URL.", id: "imageBaseUrl", kind: "text", label: "Image Base URL", placeholder: "https://api.openai.com/v1", value: "" },
        { description: "Image API key.", id: "imageApiKey", kind: "text", label: "Image API key", value: "" },
        { description: "Image model.", id: "imageModel", kind: "text", label: "Image model", placeholder: "gpt-image-1", value: "" },
        { description: "Default image size.", id: "imageDefaultSize", kind: "text", label: "Default size", placeholder: "1024x1024 or auto", value: "auto" },
        { description: "Image request timeout.", id: "imageTimeoutMs", kind: "range", label: "Timeout", max: 180000, min: 10000, step: 5000, suffix: "ms", value: 60000 },
      ],
    },
    {
      title: "Audio and video generation",
      fields: [
        { description: "Expose music generation capability when implemented.", id: "musicGenerationEnabled", kind: "checkbox", label: "Music generation", value: false },
        { description: "Music provider.", id: "musicGenerationProviderId", kind: "select", label: "Music provider", options: inheritProviderOptions, value: "inherit" },
        { description: "Music model.", id: "musicGenerationModel", kind: "text", label: "Music model", value: "" },
        { description: "Expose video generation capability when implemented.", id: "videoGenerationEnabled", kind: "checkbox", label: "Video generation", value: false },
        { description: "Video provider.", id: "videoGenerationProviderId", kind: "select", label: "Video provider", options: inheritProviderOptions, value: "inherit" },
        { description: "Video model.", id: "videoGenerationModel", kind: "text", label: "Video model", value: "" },
        { description: "Default video duration.", id: "videoDefaultDuration", kind: "range", label: "Duration", max: 30, min: 2, step: 1, suffix: "s", value: 8 },
        { description: "Video polling interval.", id: "videoPollIntervalMs", kind: "range", label: "Poll interval", max: 15000, min: 1000, step: 500, suffix: "ms", value: 3000 },
      ],
    },
  ],
  speech: [
    {
      title: "Speech to text",
      fields: [
        { description: "Expose speech transcription capability when implemented.", id: "speechEnabled", kind: "checkbox", label: "Speech to text", value: false },
        { description: "Speech provider.", id: "speechProviderId", kind: "select", label: "Speech provider", options: inheritProviderOptions, value: "inherit" },
        { description: "Speech protocol.", id: "speechProtocol", kind: "select", label: "Speech protocol", options: [{ label: "OpenAI Transcriptions", value: "openai-transcriptions" }, { label: "Local Whisper", value: "local-whisper" }, { label: "Custom", value: "custom" }], value: "openai-transcriptions" },
        { description: "Speech API base URL.", id: "speechBaseUrl", kind: "text", label: "Speech Base URL", value: "" },
        { description: "Speech API key.", id: "speechApiKey", kind: "text", label: "Speech API key", value: "" },
        { description: "Speech model.", id: "speechModel", kind: "text", label: "Speech model", placeholder: "whisper-1", value: "" },
        { description: "Preferred language.", id: "speechLanguage", kind: "select", label: "Language", options: [{ label: "Auto", value: "auto" }, { label: "Chinese", value: "zh" }, { label: "English", value: "en" }], value: "auto" },
        { description: "Request timeout.", id: "speechTimeoutMs", kind: "range", label: "Timeout", max: 180000, min: 10000, step: 5000, suffix: "ms", value: 60000 },
      ],
    },
    {
      title: "Text to speech",
      fields: [
        { description: "Expose text-to-speech capability when implemented.", id: "textToSpeechEnabled", kind: "checkbox", label: "Text to speech", value: false },
        { description: "TTS provider.", id: "textToSpeechProviderId", kind: "select", label: "TTS provider", options: inheritProviderOptions, value: "inherit" },
        { description: "TTS model.", id: "textToSpeechModel", kind: "text", label: "TTS model", value: "" },
        { description: "TTS voice.", id: "textToSpeechVoice", kind: "text", label: "Voice", placeholder: "alloy", value: "" },
        { description: "Output format.", id: "textToSpeechFormat", kind: "select", label: "Format", options: [{ label: "mp3", value: "mp3" }, { label: "wav", value: "wav" }, { label: "opus", value: "opus" }], value: "mp3" },
      ],
    },
  ],
  assistant: [
    {
      title: "助手行为",
      fields: [
        { description: "工具调用前的确认方式。", id: "toolPermissionMode", kind: "select", label: "工具权限", options: [{ label: "每次询问", value: "ask" }, { label: "自动安全执行", value: "auto-safe" }, { label: "手动确认", value: "manual" }], value: "ask" },
        { description: "流式响应在无输出后自动停止等待的时间。", id: "streamIdleTimeoutMs", kind: "range", label: "流式响应超时", max: 180000, min: 10000, step: 5000, suffix: "毫秒", value: 60000 },
      ],
    },
    {
      title: "Computer Use",
      fields: [
        { description: "Expose computer-use capability when implemented.", id: "computerUseEnabled", kind: "checkbox", label: "Computer Use", value: false },
        { description: "Computer-use mode hint.", id: "computerUseMode", kind: "select", label: "Mode", options: [{ label: "Ask", value: "ask" }, { label: "Observe", value: "observe" }, { label: "Act", value: "act" }], value: "ask" },
        { description: "Maximum screenshot dimension.", id: "computerUseMaxImageDimension", kind: "range", label: "Max image dimension", max: 2400, min: 512, step: 64, suffix: "px", value: 1280 },
        { description: "Max actions per turn.", id: "computerUseMaxActionsPerTurn", kind: "range", label: "Max actions", max: 50, min: 1, step: 1, value: 8 },
      ],
    },
  ],
  tree: [
    {
      title: "Project tree",
      fields: [
        { description: "Expand project tree when opening a project.", id: "treeExpandOnOpen", kind: "checkbox", label: "Expand on open", value: true },
        { description: "Left sidebar width. Applies to the workbench shell.", id: "leftRailWidth", kind: "range", label: "Left rail width", max: 480, min: 180, step: 8, suffix: "px", value: 304 },
        { description: "Right assistant/sidebar width. Applies to the workbench shell.", id: "rightRailWidth", kind: "range", label: "Right rail width", max: 760, min: 240, step: 8, suffix: "px", value: 420 },
      ],
    },
    {
      title: "Git worktree",
      fields: [
        { description: "Enable future worktree pool support.", id: "worktreeEnabled", kind: "checkbox", label: "Worktree support", value: false },
        { description: "Worktree pool directory hint.", id: "worktreePoolDir", kind: "text", label: "Pool directory", value: "" },
        { description: "Protect uncommitted work before worktree operations.", id: "worktreeProtectUncommitted", kind: "checkbox", label: "Protect uncommitted work", value: true },
      ],
    },
  ],
  memory: [
    {
      title: "Long term memory",
      fields: [
        { description: "Enable future memory injection.", id: "memoryEnabled", kind: "checkbox", label: "Memory", value: false },
        { description: "Memory scope.", id: "memoryScope", kind: "select", label: "Scope", options: [{ label: "Project", value: "project" }, { label: "Workspace", value: "workspace" }, { label: "Global", value: "global" }], value: "project" },
        { description: "Minimum confidence before injecting memory.", id: "memoryConfidenceThreshold", kind: "range", label: "Confidence", max: 1, min: 0, step: 0.05, value: 0.7 },
        { description: "Injection mode.", id: "memoryInjectionMode", kind: "select", label: "Injection", options: [{ label: "Auto", value: "auto" }, { label: "Manual", value: "manual" }, { label: "Off", value: "off" }], value: "auto" },
        { description: "Redact sensitive memory content.", id: "memoryRedaction", kind: "checkbox", label: "Redaction", value: true },
      ],
    },
  ],
  persona: [
    {
      title: "Persona workshop",
      fields: [
        { description: "Assistant persona prompt.", id: "assistantPersona", kind: "text", label: "Persona", placeholder: "Calm, precise, editorial writing partner", value: "" },
        { description: "Tone preference.", id: "personaTone", kind: "select", label: "Tone", options: [{ label: "Calm", value: "calm" }, { label: "Sharp", value: "sharp" }, { label: "Warm", value: "warm" }], value: "calm" },
        { description: "Avatar image prompt.", id: "personaImagePrompt", kind: "text", label: "Image prompt", value: "" },
        { description: "Show persona in assistant panel when implemented.", id: "personaVisibleInAssistant", kind: "checkbox", label: "Show in assistant", value: true },
      ],
    },
  ],
  phone: [
    {
      title: "Phone bridge",
      fields: [
        { description: "Enable future Claw phone bridge.", id: "clawEnabled", kind: "checkbox", label: "Enable phone bridge", value: false },
        { description: "Instant messaging provider.", id: "clawImProvider", kind: "select", label: "IM provider", options: [{ label: "None", value: "none" }, { label: "WeChat", value: "wechat" }, { label: "Telegram", value: "telegram" }], value: "none" },
        { description: "Channel label.", id: "clawChannelLabel", kind: "text", label: "Channel", value: "" },
        { description: "Provider profile.", id: "clawProviderId", kind: "select", label: "Provider", options: [{ label: "Inherit", value: "inherit" }, ...providerOptions], value: "inherit" },
        { description: "Workspace root for phone bridge.", id: "clawWorkspaceRoot", kind: "text", label: "Workspace root", value: "" },
      ],
    },
  ],
  terminal: [
    {
      title: "Terminal",
      fields: [
        { description: "Terminal color mode.", id: "terminalColorMode", kind: "select", label: "Color mode", options: [{ label: "Native", value: "native" }, { label: "Monochrome", value: "none" }, { label: "Custom", value: "custom" }], value: "native" },
        { description: "Terminal background.", id: "terminalBackground", kind: "color", label: "Background", value: "#151d31" },
        { description: "Terminal foreground.", id: "terminalForeground", kind: "color", label: "Foreground", value: "#e6e9ef" },
        { description: "Terminal cursor.", id: "terminalCursor", kind: "color", label: "Cursor", value: "#e6e9ef" },
        { description: "Terminal selection.", id: "terminalSelection", kind: "color", label: "Selection", value: "#264f78" },
      ],
    },
    {
      title: "ANSI 16 color palette",
      fields: terminalColorFields,
    },
  ],
  shortcuts: [],
};

export default function SettingsLocalClient(props: SettingsLocalClientProps) {
  switch (props.kind) {
    case "shortcuts":
      return <KeyboardShortcutSettingsSection />;
    case "diagnostics":
      return <RuntimeDiagnosticsSection />;
    case "local":
      return <LocalSettingsSection section={props.section} />;
  }
}

function defaultValueFor(field: LocalField) {
  return field.value;
}

function flattenFields(section: LocalSection) {
  return sectionGroups[section].flatMap((group) => group.fields);
}

function readLegacyStoredSettings(): LocalSettings {
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalSettings) : {};
  } catch {
    return {};
  }
}

async function loadStoredSettings(): Promise<LocalSettings> {
  const response = await fetch("/api/settings/local", { cache: "no-store" });

  if (!response.ok) {
    throw new Error("Failed to load local settings.");
  }

  const data = (await response.json()) as { settings?: LocalSettings };
  return data.settings ?? {};
}

async function patchStoredSettings(patch: LocalSettings): Promise<LocalSettings> {
  const response = await fetch("/api/settings/local", {
    body: JSON.stringify({ settings: patch }),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });

  if (!response.ok) {
    throw new Error("Failed to save local settings.");
  }

  const data = (await response.json()) as { settings?: LocalSettings };
  return data.settings ?? patch;
}

function settingsForFields(fields: LocalField[], stored: LocalSettings) {
  return Object.fromEntries(
    fields.map((field) => {
      if (field.id === "lightweightMotion") {
        if (typeof stored.lightweightMotion === "boolean") {
          return [field.id, stored.lightweightMotion];
        }

        return [
          field.id,
          typeof stored.reduceMotion === "boolean" ? !stored.reduceMotion : defaultValueFor(field),
        ];
      }

      const value = stored[field.id] ?? defaultValueFor(field);

      if (field.id === "modelProfileContextWindow") {
        const normalized = String(value);
        return [
          field.id,
          contextWindowOptions.some((option) => option.value === normalized)
            ? normalized
            : String(defaultValueFor(field)),
        ];
      }

      if (field.id === "theme") {
        return [field.id, normalizeAppTheme(value)];
      }

      if (field.id === "modelProfileReasoningProtocol") {
        return [field.id, String(value) === "none" ? "none" : "anthropic-thinking"];
      }

      if (field.id === "providerEndpointFormat") {
        return [field.id, String(value) === "custom_endpoint" ? "custom_endpoint" : "messages"];
      }

      return [field.id, value];
    }),
  ) as LocalSettings;
}

function fieldDisplayValue(field: LocalField, value: boolean | number | string) {
  if (field.kind === "checkbox") {
    return value ? "On" : "Off";
  }

  if (field.kind === "select") {
    return field.options?.find((option) => option.value === value)?.label ?? String(value);
  }

  return `${value}${field.suffix ?? ""}`;
}

function applyDesktopSettingSideEffect(field: LocalField, value: boolean | number | string) {
  if (field.id === "openAtLogin" && typeof value === "boolean") {
    void window.kamiDesktop?.setOpenAtLogin(value).catch(() => undefined);
  }
}

export function LocalSettingsSection({ section }: { section: Exclude<LocalSection, "shortcuts"> }) {
  const [locale, setLocale] = useSettingsLocale();
  const groups = useMemo(
    () => sectionGroups[section].map((group) => localizeGroup(group, locale)),
    [locale, section],
  );
  const fields = useMemo(() => flattenFields(section), [section]);
  const [settings, setSettings] = useState<LocalSettings>(() =>
    Object.fromEntries(fields.map((field) => [field.id, defaultValueFor(field)])),
  );
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const stored = await loadStoredSettings();
      const legacy = readLegacyStoredSettings();
      const merged = Object.keys(stored).length > 0 ? stored : legacy;
      const normalized = settingsForFields(fields, merged);

      if (Object.keys(stored).length === 0 && Object.keys(legacy).length > 0) {
        void patchStoredSettings(legacy);
      }

      if (!cancelled) {
        setSettings(normalized);
        setLocale(normalizeLocale(normalized.locale));
        dispatchLocalAppSettings(merged);
        setIsHydrated(true);
      }
    })().catch(() => {
      const legacy = readLegacyStoredSettings();

      if (!cancelled) {
        setSettings(settingsForFields(fields, legacy));
        setLocale(normalizeLocale(legacy.locale));
        dispatchLocalAppSettings(legacy);
        setIsHydrated(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [fields]);

  useEffect(() => {
    if (isHydrated) {
      applyLocalAppSettings(settings);
    }
  }, [isHydrated, settings]);

  function updateField(field: LocalField, value: boolean | number | string) {
    const optimistic = { ...settings, [field.id]: value };
    setSettings(optimistic);
    applyLocalAppSettings(optimistic);
    applyDesktopSettingSideEffect(field, value);

    if (field.id === "locale") {
      setLocale(normalizeLocale(value));
    }

    void patchStoredSettings({ [field.id]: value })
      .then((stored) => {
        setSettings(settingsForFields(fields, stored));
        setLocale(normalizeLocale(stored.locale));
        dispatchLocalAppSettings(stored);
      })
      .catch(() => undefined);
  }

  function chooseWorkspaceRoot(field: LocalField) {
    const currentValue = settings[field.id];

    void window.kamiDesktop
      ?.pickDirectory({
        defaultPath: typeof currentValue === "string" ? currentValue : undefined,
        title: "选择默认项目目录",
      })
      .then((directory) => {
        if (directory) {
          updateField(field, directory);
        }
      });
  }

  return (
    <>
      {groups.map((group) => (
        <section key={group.title} className="kv-settings-card">
          <h2>{group.title}</h2>
          <div className="kv-settings-card__body">
            {group.fields.map((field) => {
              const value = settings[field.id] ?? defaultValueFor(field);

              return (
                <div key={field.id} className="kv-settings-row">
                  <div>
                    <strong>{field.label}</strong>
                    {field.description ? <p>{field.description}</p> : null}
                  </div>
                  <div className="kv-settings-row__control">
                    {field.kind === "checkbox" ? (
                      <SettingsSwitch
                        ariaLabel={field.label}
                        checked={Boolean(value)}
                        onCheckedChange={(checked) => updateField(field, checked)}
                      />
                    ) : null}
                    {field.kind === "select" ? (
                      <SettingsSelect
                        ariaLabel={field.label}
                        options={field.options ?? []}
                        value={String(value)}
                        onValueChange={(nextValue) => updateField(field, nextValue)}
                      />
                    ) : null}
                    {field.kind === "text" ? (
                      field.id === "workspaceRoot" ? (
                        <div className="kv-settings-directory-control">
                          <input
                            value={String(value)}
                            placeholder={field.placeholder}
                            onChange={(event) => updateField(field, event.currentTarget.value)}
                          />
                          <button type="button" onClick={() => chooseWorkspaceRoot(field)}>
                            选择目录
                          </button>
                        </div>
                      ) : (
                        <input
                          value={String(value)}
                          placeholder={field.placeholder}
                          onChange={(event) => updateField(field, event.currentTarget.value)}
                        />
                      )
                    ) : null}
                    {field.kind === "range" ? (
                      <>
                        <SettingsRangeSlider
                          ariaLabel={field.label}
                          formatValue={(nextValue) => fieldDisplayValue(field, nextValue)}
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          value={Number(value)}
                          onValueCommit={(nextValue) => updateField(field, nextValue)}
                        />
                      </>
                    ) : null}
                    {field.kind === "color" ? (
                      <>
                        <input
                          className="kv-settings-color-input"
                          type="color"
                          value={String(value)}
                          onChange={(event) => updateField(field, event.currentTarget.value)}
                        />
                        <span>{String(value)}</span>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

export function KeyboardShortcutSettingsSection() {
  const [locale] = useSettingsLocale();
  const commands = useMemo(
    () => APP_KEYBOARD_SHORTCUTS.map((command) => localizeShortcutCommand(command, locale)),
    [locale],
  );
  const [shortcuts, setShortcuts] = useState<Record<AppKeyboardShortcut["id"], string>>(
    () => mergeKeyboardShortcuts(null),
  );
  const [capturing, setCapturing] = useState<AppKeyboardShortcut["id"] | null>(null);
  const [filter, setFilter] = useState("");
  const [notice, setNotice] = useState(
    "Click a shortcut, then press a new key combination. Esc cancels.",
  );

  useEffect(() => {
    let cancelled = false;

    void loadStoredSettings().then((stored) => {
      if (cancelled || typeof stored.shortcuts !== "string") return;

      try {
        setShortcuts(mergeKeyboardShortcuts(JSON.parse(stored.shortcuts)));
      } catch {
        setShortcuts(mergeKeyboardShortcuts(null));
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!capturing) return;

    const capturingCommandId = capturing;

    function onKeyDown(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === "Escape" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        setCapturing(null);
        setNotice("Capture cancelled.");
        return;
      }

      const key = normalizeKeyboardShortcut(event);
      if (!key) return;

      const conflict = Object.entries(shortcuts).find(
        ([commandId, shortcut]) => commandId !== capturingCommandId && shortcut === key,
      );

      if (conflict) {
        const label = commands.find((command) => command.id === conflict[0])?.label ?? conflict[0];
        setNotice(
          locale === "zh"
            ? `\u4e0e ${label} \u51b2\u7a81\uff0c\u8bf7\u9009\u62e9\u5176\u4ed6\u5feb\u6377\u952e\u3002`
            : `Conflicts with ${label}. Choose another shortcut.`,
        );
        return;
      }

      const next = { ...shortcuts, [capturingCommandId]: key };
      setShortcuts(next);
      void patchStoredSettings({ shortcuts: JSON.stringify(next) });
      setCapturing(null);
      setNotice("Shortcut saved.");
    }

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturing, shortcuts]);

  const visibleCommands = commands.filter((command) =>
    `${command.label} ${command.description} ${shortcuts[command.id]}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  return (
    <section className="kv-settings-card kv-settings-shortcuts">
      <h2>{locale === "zh" ? "\u952e\u76d8\u5feb\u6377\u952e" : "Keyboard shortcuts"}</h2>
      <div className="kv-settings-card__body">
        <div className="kv-settings-shortcuts__search">
          <input
            value={filter}
            placeholder={translateText(locale, "Search command or shortcut")}
            onChange={(event) => setFilter(event.currentTarget.value)}
          />
          <button
            type="button"
            onClick={() => {
              const defaults = mergeKeyboardShortcuts(null);
              setShortcuts(defaults);
              void patchStoredSettings({ shortcuts: JSON.stringify(defaults) });
              setNotice("Default shortcuts restored.");
            }}
          >
            {translateText(locale, "Reset")}
          </button>
        </div>
        <p className="kv-settings-local-status">{translateText(locale, notice)}</p>
        <div className="kv-settings-shortcuts__table">
          {visibleCommands.map((command) => (
            <div key={command.id} className="kv-settings-shortcuts__row">
              <div>
                <strong>{command.label}</strong>
                <p>{command.description}</p>
              </div>
              <button type="button" onClick={() => setCapturing(command.id)}>
                {capturing === command.id
                  ? translateText(locale, "Press keys...")
                  : shortcuts[command.id] || translateText(locale, "Unset")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RuntimeDiagnosticsSection() {
  const [locale] = useSettingsLocale();
  const [status, setStatus] = useState<string>("Runtime status has not been loaded.");
  const [isLoading, setIsLoading] = useState(false);

  async function refreshStatus() {
    setIsLoading(true);
    try {
      const [runtime, local] = await Promise.all([
        window.kamiDesktop?.getRuntimeStatus(),
        fetch("/api/settings/local", { cache: "no-store" }).then((response) => response.json()),
      ]);
      setStatus(JSON.stringify({ localSettings: local.settings ?? {}, runtime: runtime ?? "web" }, null, 2));
    } catch (error) {
      setStatus(
        error instanceof Error ? translateText(locale, error.message) : translateText(locale, "Failed to load diagnostics."),
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section className="kv-settings-card">
      <h2>{translateText(locale, "Diagnostics")}</h2>
      <div className="kv-settings-card__body">
        <div className="kv-settings-row">
          <div>
            <strong>{translateText(locale, "Runtime and local settings")}</strong>
            <p>{translateText(locale, "Shows the current desktop runtime state and persisted local settings.")}</p>
          </div>
          <div className="kv-settings-row__control">
            <button type="button" disabled={isLoading} onClick={() => void refreshStatus()}>
              {isLoading ? (locale === "zh" ? "\u8bfb\u53d6\u4e2d\u2026" : "Reading...") : locale === "zh" ? "\u5237\u65b0" : "Refresh"}
            </button>
          </div>
        </div>
        <pre className="kv-settings-runtime-output">{translateText(locale, status)}</pre>
      </div>
    </section>
  );
}
