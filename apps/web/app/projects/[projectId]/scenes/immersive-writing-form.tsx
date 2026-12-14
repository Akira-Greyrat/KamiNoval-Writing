"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import * as DropdownMenu from "@/components/ui/dropdown-menu";
import * as Popover from "@/components/ui/popover";
import * as Separator from "@/components/ui/separator";
import {
  ChevronDownIcon,
  ChatBubbleIcon,
  CheckCircledIcon,
  ColorWheelIcon,
  EnterFullScreenIcon,
  ExitFullScreenIcon,
  FontBoldIcon,
  FontItalicIcon,
  ListBulletIcon,
  QuoteIcon,
  ResetIcon,
  StrikethroughIcon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
  UnderlineIcon,
} from "@radix-ui/react-icons";
import CharacterCount from "@tiptap/extension-character-count";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

import type {
  NovelAgentQualityReview,
  NovelAgentTaskType,
  Scene,
  WorkspaceAiProvider,
} from "@kaminoval/domain";

import {
  applyLocalAppSettings,
  dispatchLocalAppSettings,
  LOCAL_SETTINGS_CHANGED_EVENT,
} from "../../../app-settings-effects";
import { dispatchAssistantSidebarState } from "../../../../lib/assistant-sidebar";
import type { ChapterProseQualityAnalysis } from "../../../../lib/chapter-prose-quality";
import type { WritingAssistantSkillId } from "../../../../lib/ai/skill-registry";
import type { NovelAgentUiOption } from "../../../../lib/novel-agent/types";
import { WritingQualityHighlight } from "../../../../lib/writing-quality-highlight";
import {
  collectWritingQualityWarnings,
  type WritingQualityWarning,
} from "../../../../lib/writing-quality-warnings";
import {
  createSceneEditorSnapshot,
  shouldApplyIncomingSceneSnapshot,
  type SceneEditorSnapshot,
} from "../../../../lib/scene-editor-sync";
import { WRITING_ALIGNMENT_LABELS } from "../../../../lib/writing-toolbar-labels";
import {
  isWritingSelectionAiAction,
  WRITING_SELECTION_AI_ACTIONS,
  type WritingSelectionAiAction,
} from "../../../../lib/writing-revision-guidance";
import { NovelAgentResultWorkspace } from "./novel-agent-result-workspace";
import { WritingAssistantPanel } from "./writing-assistant-panel";
import { SCENE_TITLE_RENAMED_EVENT } from "./scene-title-inline-edit-form";
import {
  adoptNovelAgentOptionFlow,
  proposedNovelAgentOptionPatchIds,
  useNovelAgent,
} from "./use-novel-agent";
import { useWritingAssistant } from "./use-writing-assistant";

const EDITOR_AUTOSAVE_INTERVAL_MS = 10 * 60 * 1000;
const EDITOR_CONTENT_SYNC_DELAY_MS = 300;

interface SaveSceneResult {
  error?: string;
}

interface ImmersiveWritingFormProps {
  assistantEndpoint: string;
  assistantInitialModel: string;
  assistantInitialProvider: WorkspaceAiProvider;
  assistantPortalId?: string;
  assistantSessionEndpoint: string;
  assistantVisibilityEvent?: string;
  charactersJson: string;
  formId: string;
  initialScene: Scene;
  novelAgentEnabled: boolean;
  projectId: string;
  reviewMode?: boolean;
  saveAction: (formData: FormData) => Promise<SaveSceneResult | void>;
}

const ASSISTANT_OPEN_STORAGE_KEY = "kaminoval:writing-assistant-open";
const WRITING_QUALITY_SESSION_KEY_PREFIX = "kaminoval:writing-quality:v1";
const WRITING_FOCUS_TOGGLE_EVENT = "kv-writing-focus:toggle";
const WRITING_SELECTION_AI_EVENT = "kv-writing-selection-ai";

type WritingEditorAiAction = WritingSelectionAiAction | "quality-check";

interface EditorSelectionSnapshot {
  from: number;
  text: string;
  to: number;
}

interface WritingLocalSettings {
  quickActionsEnabled: boolean;
  selectionToolbarEnabled: boolean;
}

const DEFAULT_WRITING_LOCAL_SETTINGS: WritingLocalSettings = {
  quickActionsEnabled: true,
  selectionToolbarEnabled: true,
};

type WritingQualitySessionSnapshot = {
  analysis: ChapterProseQualityAnalysis | null;
  checkedContent: string;
  review: NovelAgentQualityReview;
  warningsVisible: boolean;
};

function writingQualitySessionKey(projectId: string, sceneId: string) {
  return `${WRITING_QUALITY_SESSION_KEY_PREFIX}:${projectId}:${sceneId}`;
}

function comparableDraft(value: string) {
  return value.replace(/\s+/gu, " ").trim();
}

function readWritingQualitySession(
  key: string,
): WritingQualitySessionSnapshot | null {
  if (typeof window === "undefined") return null;

  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as
      | Partial<WritingQualitySessionSnapshot>
      | null;
    if (
      !parsed ||
      typeof parsed.checkedContent !== "string" ||
      typeof parsed.warningsVisible !== "boolean" ||
      !parsed.review ||
      typeof parsed.review !== "object"
    ) {
      return null;
    }

    return {
      analysis: parsed.analysis ?? null,
      checkedContent: parsed.checkedContent,
      review: parsed.review as NovelAgentQualityReview,
      warningsVisible: parsed.warningsVisible,
    };
  } catch {
    return null;
  }
}

function writeWritingQualitySession(
  key: string,
  snapshot: WritingQualitySessionSnapshot,
) {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Session restoration is a convenience only; never block writing on quota.
  }
}

const THEME_TEXT_COLORS = [
  "#f8f8f2",
  "#111827",
  "#f5f1e8",
  "#1f4f8f",
  "#4f83c2",
  "#c94f4f",
  "#92b84f",
  "#7d62a8",
  "#4db6c6",
  "#f28c3c",
  "#6b7280",
  "#2f343f",
  "#7f7a5a",
  "#24446f",
  "#375d8a",
  "#963737",
  "#638735",
  "#563f76",
  "#267b88",
  "#a34f05",
];

const STANDARD_TEXT_COLORS = [
  "#dc2626",
  "#ef4444",
  "#f59e0b",
  "#eab308",
  "#84cc16",
  "#22c55e",
  "#06b6d4",
  "#2563eb",
  "#1e3a8a",
  "#7c3aed",
];

const CUSTOM_TEXT_COLORS = [
  "#ef4444",
  "#f59e0b",
  "#2563eb",
  "#7c3aed",
  "#4b5563",
];
const HIGHLIGHT_COLORS = [
  "#fde68a",
  "#bbf7d0",
  "#bfdbfe",
  "#e9d5ff",
  "#fecdd3",
  "#f8fafc",
];

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function plainTextToHtml(value: string) {
  const paragraphs = value
    .split(/\n{2,}/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return "<p></p>";
  }

  return paragraphs
    .map(
      (paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
}

function removeLegacyEditorDividers(value: string) {
  return value.replace(/<hr\b[^>]*\/?>(?:\s*<\/hr>)?/gi, "");
}

function toolbarButtonClass(active = false) {
  return active
    ? "kv-writing-toolbar__button kv-writing-toolbar__button--active"
    : "kv-writing-toolbar__button";
}

function normalizeWritingLocalSettings(
  settings: Record<string, unknown> | undefined,
) {
  return {
    quickActionsEnabled:
      typeof settings?.writeQuickActionsEnabled === "boolean"
        ? settings.writeQuickActionsEnabled
        : DEFAULT_WRITING_LOCAL_SETTINGS.quickActionsEnabled,
    selectionToolbarEnabled:
      typeof settings?.writeSelectionToolbarEnabled === "boolean"
        ? settings.writeSelectionToolbarEnabled
        : DEFAULT_WRITING_LOCAL_SETTINGS.selectionToolbarEnabled,
  };
}

interface EditorFontOption {
  family: string;
  id: string;
  kind: "builtin" | "system" | "user";
  label: string;
  url?: string;
}

const WRITING_FONT_SIZE_OPTIONS = [12, 14, 16, 18, 20, 22, 24, 28, 32] as const;

function normalizeWritingFontSize(value: unknown) {
  const size = typeof value === "number" ? value : Number(value);

  return WRITING_FONT_SIZE_OPTIONS.includes(
    size as (typeof WRITING_FONT_SIZE_OPTIONS)[number],
  )
    ? size
    : 16;
}

async function persistWritingDisplaySettings(
  settings: Record<string, boolean | number | string>,
) {
  applyLocalAppSettings(settings);
  dispatchLocalAppSettings(settings);

  const response = await fetch("/api/settings/local", {
    body: JSON.stringify({ settings }),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  if (!response.ok) return;

  const payload = (await response.json()) as {
    settings?: Record<string, boolean | number | string>;
  };
  if (payload.settings) {
    applyLocalAppSettings(payload.settings);
    dispatchLocalAppSettings(payload.settings);
  }
}

function WritingFontPicker() {
  const [activeFontId, setActiveFontId] = useState("system");
  const [directoryPath, setDirectoryPath] = useState("");
  const [fonts, setFonts] = useState<EditorFontOption[]>([]);

  const refreshFonts = async () => {
    const [fontResponse, settingsResponse] = await Promise.all([
      fetch("/api/editor-fonts", { cache: "no-store" }),
      fetch("/api/settings/local", { cache: "no-store" }),
    ]);
    if (!fontResponse.ok) return;

    const fontPayload = (await fontResponse.json()) as {
      directoryPath?: string;
      fonts?: EditorFontOption[];
    };
    const nextFonts = fontPayload.fonts ?? [];
    setFonts(nextFonts);
    setDirectoryPath(fontPayload.directoryPath ?? "");

    const settingsPayload = settingsResponse.ok
      ? ((await settingsResponse.json()) as {
          settings?: Record<string, boolean | number | string>;
        })
      : null;
    const selectedFamily = settingsPayload?.settings?.writeCustomFontFamily;
    const selectedFont =
      typeof selectedFamily === "string"
        ? nextFonts.find((font) => font.family === selectedFamily)
        : undefined;
    setActiveFontId(selectedFont?.id ?? "system");
  };

  useEffect(() => {
    void refreshFonts();
  }, []);

  const customFontFaces = fonts
    .filter((font) => font.kind === "user" && font.url)
    .map(
      (font) =>
        `@font-face{font-family:"${font.family}";src:url("${font.url}");font-display:swap;}`,
    )
    .join("\n");

  async function chooseFont(font: EditorFontOption) {
    const settings =
      font.kind === "system"
        ? { writeCustomFontFamily: "", writeFontPreset: "system" }
        : { writeCustomFontFamily: font.family, writeFontPreset: "custom" };
    setActiveFontId(font.id);
    await persistWritingDisplaySettings(settings);
  }

  return (
    <DropdownMenu.Root onOpenChange={(open) => open && void refreshFonts()}>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          className="kv-writing-toolbar__button kv-writing-toolbar__font-trigger"
          size="icon"
          title="切换正文字体"
          variant="ghost"
        >
          <span aria-hidden="true" className="kv-writing-toolbar__font-icon">
            Aa
          </span>
          <span className="sr-only">切换正文字体</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        className="kv-writing-toolbar__popover kv-writing-toolbar__font-menu"
        align="start"
        sideOffset={8}
      >
        <div className="kv-writing-toolbar__font-menu-title">正文字体</div>
        {fonts.map((font) => (
          <DropdownMenu.Item
            key={font.id}
            className={
              font.id === activeFontId
                ? "kv-writing-toolbar__menu-item is-selected"
                : "kv-writing-toolbar__menu-item"
            }
            onSelect={() => void chooseFont(font)}
          >
            <span style={font.family ? { fontFamily: font.family } : undefined}>
              {font.label}
            </span>
            {font.id === activeFontId ? <b aria-hidden="true">✓</b> : null}
          </DropdownMenu.Item>
        ))}
        <p className="kv-writing-toolbar__font-menu-hint" title={directoryPath}>
          将 .ttf、.otf、.woff 或 .woff2 放入 fonts
          文件夹，重新打开此菜单即可使用。
        </p>
      </DropdownMenu.Content>
      {customFontFaces ? <style>{customFontFaces}</style> : null}
    </DropdownMenu.Root>
  );
}

function WritingFontSizePicker() {
  const [fontSize, setFontSize] = useState(16);

  const refreshFontSize = async () => {
    const response = await fetch("/api/settings/local", { cache: "no-store" });
    if (!response.ok) return;

    const payload = (await response.json()) as {
      settings?: Record<string, boolean | number | string>;
    };
    setFontSize(normalizeWritingFontSize(payload.settings?.writeFontSizePx));
  };

  useEffect(() => {
    void refreshFontSize();
  }, []);

  async function chooseFontSize(nextSize: number) {
    if (nextSize === fontSize) return;

    setFontSize(nextSize);
    await persistWritingDisplaySettings({ writeFontSizePx: nextSize });
  }

  return (
    <DropdownMenu.Root onOpenChange={(open) => open && void refreshFontSize()}>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          className="kv-writing-toolbar__button kv-writing-toolbar__font-size-trigger"
          size="icon"
          title="调整正文字号"
          variant="ghost"
        >
          <span
            aria-hidden="true"
            className="kv-writing-toolbar__font-size-value"
          >
            {fontSize}
          </span>
          <ChevronDownIcon
            className="kv-writing-toolbar__chevron"
            aria-hidden="true"
          />
          <span className="sr-only">调整正文字号，当前 {fontSize} 像素</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        className="kv-writing-toolbar__popover kv-writing-toolbar__font-menu kv-writing-toolbar__font-size-menu"
        align="start"
        sideOffset={8}
      >
        <div className="kv-writing-toolbar__font-menu-title">正文字号</div>
        {WRITING_FONT_SIZE_OPTIONS.map((size) => (
          <DropdownMenu.Item
            key={size}
            className={
              size === fontSize
                ? "kv-writing-toolbar__menu-item is-selected"
                : "kv-writing-toolbar__menu-item"
            }
            onSelect={() => void chooseFontSize(size)}
          >
            <span style={{ fontSize: `${Math.min(size, 20)}px` }}>
              {size} px
            </span>
            {size === fontSize ? <b aria-hidden="true">✓</b> : null}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

interface WritingToolbarProps {
  editor: Editor | null;
  focusMode: boolean;
  onOpenQualityReport: () => void;
  onToggleQualityWarnings: () => void;
  onToggleFocusMode: () => void;
  qualityCheckPending: boolean;
  qualityReview: NovelAgentQualityReview | null;
  qualityWarningsVisible: boolean;
  warningCount: number;
  runCommand: (command: () => boolean | undefined) => void;
  stats: {
    paragraphs: number;
    words: number;
  };
}

function WritingToolbar({
  editor,
  focusMode,
  onOpenQualityReport,
  onToggleQualityWarnings,
  onToggleFocusMode,
  qualityCheckPending,
  qualityReview,
  qualityWarningsVisible,
  runCommand,
  stats,
  warningCount,
}: WritingToolbarProps) {
  const alignIcon = editor?.isActive({ textAlign: "center" }) ? (
    <TextAlignCenterIcon />
  ) : editor?.isActive({ textAlign: "right" }) ? (
    <TextAlignRightIcon />
  ) : (
    <TextAlignLeftIcon />
  );

  return (
    <div
      className="kv-writing-toolbar kv-writing-toolbar--ribbon"
      role="toolbar"
      aria-label="文字编辑工具栏"
    >
      <div className="kv-writing-toolbar__scroll">
        <Button
          type="button"
          className="kv-writing-toolbar__button"
          disabled={!editor}
          onClick={() => runCommand(() => editor?.chain().focus().undo().run())}
          size="icon"
          title="撤销"
          variant="ghost"
        >
          <ResetIcon />
        </Button>
        <Button
          type="button"
          className="kv-writing-toolbar__button kv-writing-toolbar__button--flip"
          disabled={!editor}
          onClick={() => runCommand(() => editor?.chain().focus().redo().run())}
          size="icon"
          title="重做"
          variant="ghost"
        >
          <ResetIcon />
        </Button>

        <Separator.Root
          className="kv-writing-toolbar__separator"
          decorative
          orientation="vertical"
        />

        <WritingFontPicker />

        <WritingFontSizePicker />

        <Separator.Root
          className="kv-writing-toolbar__separator"
          decorative
          orientation="vertical"
        />

        <Button
          type="button"
          className={toolbarButtonClass(
            editor?.isActive("heading", { level: 2 }),
          )}
          disabled={!editor}
          onClick={() =>
            runCommand(() =>
              editor?.chain().focus().toggleHeading({ level: 2 }).run(),
            )
          }
          size="icon"
          title="二级标题"
          variant="ghost"
        >
          <span className="kv-writing-toolbar__text-icon">H2</span>
        </Button>
        <Button
          type="button"
          className={toolbarButtonClass(
            editor?.isActive("heading", { level: 3 }),
          )}
          disabled={!editor}
          onClick={() =>
            runCommand(() =>
              editor?.chain().focus().toggleHeading({ level: 3 }).run(),
            )
          }
          size="icon"
          title="三级标题"
          variant="ghost"
        >
          <span className="kv-writing-toolbar__text-icon">H3</span>
        </Button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild disabled={!editor}>
            <Button
              type="button"
              className="kv-writing-toolbar__button"
              size="icon"
              title="段落样式"
              variant="ghost"
            >
              <span className="kv-writing-toolbar__text-icon">Hn</span>
              <ChevronDownIcon
                className="kv-writing-toolbar__chevron"
                aria-hidden="true"
              />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            className="kv-writing-toolbar__popover kv-writing-toolbar__popover--compact"
            align="start"
            sideOffset={8}
          >
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() => editor?.chain().focus().setParagraph().run())
              }
            >
              正文段落
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().setHeading({ level: 2 }).run(),
                )
              }
            >
              H2 二级标题
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().setHeading({ level: 3 }).run(),
                )
              }
            >
              H3 三级标题
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>

        <Separator.Root
          className="kv-writing-toolbar__separator"
          decorative
          orientation="vertical"
        />

        <Button
          type="button"
          className={toolbarButtonClass(editor?.isActive("bold"))}
          disabled={!editor}
          onClick={() =>
            runCommand(() => editor?.chain().focus().toggleBold().run())
          }
          size="icon"
          title="加粗"
          variant="ghost"
        >
          <FontBoldIcon />
        </Button>
        <Button
          type="button"
          className={toolbarButtonClass(editor?.isActive("italic"))}
          disabled={!editor}
          onClick={() =>
            runCommand(() => editor?.chain().focus().toggleItalic().run())
          }
          size="icon"
          title="斜体"
          variant="ghost"
        >
          <FontItalicIcon />
        </Button>
        <Button
          type="button"
          className={toolbarButtonClass(editor?.isActive("strike"))}
          disabled={!editor}
          onClick={() =>
            runCommand(() => editor?.chain().focus().toggleStrike().run())
          }
          size="icon"
          title="删除线"
          variant="ghost"
        >
          <StrikethroughIcon />
        </Button>
        <Button
          type="button"
          className={toolbarButtonClass(editor?.isActive("underline"))}
          disabled={!editor}
          onClick={() =>
            runCommand(() => editor?.chain().focus().toggleUnderline().run())
          }
          size="icon"
          title="下划线"
          variant="ghost"
        >
          <UnderlineIcon />
        </Button>
        <Button
          type="button"
          className={toolbarButtonClass(editor?.isActive("blockquote"))}
          disabled={!editor}
          onClick={() =>
            runCommand(() => editor?.chain().focus().toggleBlockquote().run())
          }
          size="icon"
          title="引用"
          variant="ghost"
        >
          <QuoteIcon />
        </Button>

        <Separator.Root
          className="kv-writing-toolbar__separator"
          decorative
          orientation="vertical"
        />

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild disabled={!editor}>
            <Button
              type="button"
              className={toolbarButtonClass(
                editor?.isActive("bulletList") ||
                  editor?.isActive("orderedList"),
              )}
              size="icon"
              title="列表"
              variant="ghost"
            >
              <ListBulletIcon />
              <ChevronDownIcon
                className="kv-writing-toolbar__chevron"
                aria-hidden="true"
              />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            className="kv-writing-toolbar__popover kv-writing-toolbar__popover--compact"
            align="start"
            sideOffset={8}
          >
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().toggleBulletList().run(),
                )
              }
            >
              项目符号列表
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().toggleOrderedList().run(),
                )
              }
            >
              编号列表
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild disabled={!editor}>
            <Button
              type="button"
              className="kv-writing-toolbar__button"
              size="icon"
              title="对齐方式"
              variant="ghost"
            >
              {alignIcon}
              <ChevronDownIcon
                className="kv-writing-toolbar__chevron"
                aria-hidden="true"
              />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            className="kv-writing-toolbar__popover kv-writing-toolbar__popover--compact"
            align="start"
            sideOffset={8}
          >
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().setTextAlign("left").run(),
                )
              }
            >
              {WRITING_ALIGNMENT_LABELS.left}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().setTextAlign("center").run(),
                )
              }
            >
              {WRITING_ALIGNMENT_LABELS.center}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="kv-writing-toolbar__menu-item"
              onSelect={() =>
                runCommand(() =>
                  editor?.chain().focus().setTextAlign("right").run(),
                )
              }
            >
              {WRITING_ALIGNMENT_LABELS.right}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>

        <Separator.Root
          className="kv-writing-toolbar__separator"
          decorative
          orientation="vertical"
        />

        <Popover.Root>
          <Popover.Trigger asChild disabled={!editor}>
            <Button
              type="button"
              className="kv-writing-toolbar__button kv-writing-toolbar__button--accent"
              size="icon"
              title="字体颜色"
              variant="ghost"
            >
              <span>A</span>
              <ChevronDownIcon
                className="kv-writing-toolbar__chevron"
                aria-hidden="true"
              />
            </Button>
          </Popover.Trigger>
          <Popover.Content
            className="kv-writing-toolbar__popover kv-writing-toolbar__palette"
            align="start"
            sideOffset={8}
          >
            <button
              type="button"
              className="kv-writing-toolbar__menu-item kv-writing-toolbar__menu-item--inline"
              onClick={() =>
                runCommand(() => editor?.chain().focus().unsetColor().run())
              }
            >
              默认文字颜色
            </button>
            <span className="kv-writing-toolbar__palette-label">主题颜色</span>
            <div className="kv-writing-toolbar__swatches">
              {THEME_TEXT_COLORS.map((color) => (
                <Popover.Close asChild key={color}>
                  <button
                    type="button"
                    className="kv-writing-toolbar__swatch"
                    style={{ backgroundColor: color }}
                    onClick={() =>
                      runCommand(() =>
                        editor?.chain().focus().setColor(color).run(),
                      )
                    }
                    aria-label={`字体颜色 ${color}`}
                  />
                </Popover.Close>
              ))}
            </div>
            <span className="kv-writing-toolbar__palette-label">标准颜色</span>
            <div className="kv-writing-toolbar__swatches kv-writing-toolbar__swatches--standard">
              {STANDARD_TEXT_COLORS.map((color) => (
                <Popover.Close asChild key={color}>
                  <button
                    type="button"
                    className="kv-writing-toolbar__swatch"
                    style={{ backgroundColor: color }}
                    onClick={() =>
                      runCommand(() =>
                        editor?.chain().focus().setColor(color).run(),
                      )
                    }
                    aria-label={`字体颜色 ${color}`}
                  />
                </Popover.Close>
              ))}
            </div>
            <span className="kv-writing-toolbar__palette-label">
              自定义字体颜色
            </span>
            <div className="kv-writing-toolbar__swatches kv-writing-toolbar__swatches--custom">
              {CUSTOM_TEXT_COLORS.map((color) => (
                <Popover.Close asChild key={color}>
                  <button
                    type="button"
                    className="kv-writing-toolbar__swatch"
                    style={{ backgroundColor: color }}
                    onClick={() =>
                      runCommand(() =>
                        editor?.chain().focus().setColor(color).run(),
                      )
                    }
                    aria-label={`字体颜色 ${color}`}
                  />
                </Popover.Close>
              ))}
            </div>
          </Popover.Content>
        </Popover.Root>
        <Popover.Root>
          <Popover.Trigger asChild disabled={!editor}>
            <Button
              type="button"
              className="kv-writing-toolbar__button kv-writing-toolbar__button--highlight"
              size="icon"
              title="高亮颜色"
              variant="ghost"
            >
              <ColorWheelIcon />
              <ChevronDownIcon
                className="kv-writing-toolbar__chevron"
                aria-hidden="true"
              />
            </Button>
          </Popover.Trigger>
          <Popover.Content
            className="kv-writing-toolbar__popover kv-writing-toolbar__palette kv-writing-toolbar__palette--small"
            align="start"
            sideOffset={8}
          >
            <button
              type="button"
              className="kv-writing-toolbar__menu-item kv-writing-toolbar__menu-item--inline"
              onClick={() =>
                runCommand(() => editor?.chain().focus().unsetHighlight().run())
              }
            >
              清除高亮
            </button>
            <span className="kv-writing-toolbar__palette-label">高亮颜色</span>
            <div className="kv-writing-toolbar__swatches kv-writing-toolbar__swatches--highlight">
              {HIGHLIGHT_COLORS.map((color) => (
                <Popover.Close asChild key={color}>
                  <button
                    type="button"
                    className="kv-writing-toolbar__swatch"
                    style={{ backgroundColor: color }}
                    onClick={() =>
                      runCommand(() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleHighlight({ color })
                          .run(),
                      )
                    }
                    aria-label={`高亮颜色 ${color}`}
                  />
                </Popover.Close>
              ))}
            </div>
          </Popover.Content>
        </Popover.Root>
        <Button
          type="button"
          className="kv-writing-toolbar__button"
          onClick={onToggleFocusMode}
          size="icon"
          title={focusMode ? "退出专注" : "专注写作"}
          variant="ghost"
        >
          {focusMode ? <ExitFullScreenIcon /> : <EnterFullScreenIcon />}
        </Button>

        {qualityCheckPending ? (
          <Button
            type="button"
            className="kv-writing-toolbar__button"
            disabled
            size="sm"
            title="正在质量检测"
            variant="ghost"
          >
            <CheckCircledIcon />
            检测中
          </Button>
        ) : qualityReview ? (
          <Button
            type="button"
            className="kv-writing-toolbar__button"
            onClick={onOpenQualityReport}
            size="sm"
            title="质量检测报告"
            variant="ghost"
          >
            <CheckCircledIcon />
            质量报告
          </Button>
        ) : null}

        {warningCount > 0 ? (
          <Button
            type="button"
            aria-pressed={qualityWarningsVisible}
            className={toolbarButtonClass(qualityWarningsVisible)}
            onClick={onToggleQualityWarnings}
            size="sm"
            title={
              qualityWarningsVisible ? "隐藏质量警告高亮" : "显示质量警告高亮"
            }
            variant="ghost"
          >
            <CheckCircledIcon />
            {qualityWarningsVisible ? "隐藏警告" : "显示警告"}
          </Button>
        ) : null}

        <span className="kv-writing-toolbar__stats" aria-live="polite">
          {stats.words} 字 / {stats.paragraphs} 段
        </span>
      </div>
    </div>
  );
}

function QualityReportList({
  entries,
  title,
}: {
  entries: string[];
  title: string;
}) {
  if (entries.length === 0) return null;

  return (
    <section>
      <h4 className="text-xs font-semibold text-slate-700">{title}</h4>
      <ul className="mt-1 space-y-1 text-sm leading-6 text-slate-600">
        {entries.map((entry, index) => (
          <li key={`${title}-${index}`}>• {entry}</li>
        ))}
      </ul>
    </section>
  );
}

function WritingQualityReportDialog({
  analysis,
  onClose,
  review,
}: {
  analysis: ChapterProseQualityAnalysis | null;
  onClose: () => void;
  review: NovelAgentQualityReview;
}) {
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-md"
    >
      <section
        aria-modal="true"
        aria-labelledby="writing-quality-report-title"
        className="flex max-h-[min(760px,calc(100vh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        role="dialog"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-teal-700">
              QUALITY REPORT
            </p>
            <h2
              className="mt-1 text-xl font-bold text-slate-900"
              id="writing-quality-report-title"
            >
              质量检测报告
            </h2>
          </div>
          <Button onClick={onClose} size="sm" type="button" variant="outline">
            关闭
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
            {review.overallSummary}
          </p>
          {analysis ? (
            <section className="mt-4 rounded-xl border border-teal-100 bg-teal-50/50 p-4">
              <h3 className="font-semibold text-slate-900">本地候选与近章趋势</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">
                {analysis.trendSummary}
              </p>
              <div className="mt-3 rounded-lg border border-teal-100 bg-white/70 p-3 text-sm leading-6 text-slate-700">
                <h4 className="font-semibold text-slate-900">结构自然度风险卡</h4>
                <p className="mt-1 text-xs text-slate-500">
                  用于本次检测与后续生成/改写的复核，不是对正文的自动判错。
                </p>
                <ul className="mt-2 space-y-1.5">
                  {analysis.riskCards.map((card, index) => (
                    <li key={`${card.id}-${index}`}>
                      <span className="font-semibold">{card.title}：</span>
                      {card.instruction}
                    </li>
                  ))}
                </ul>
              </div>
              {analysis.signals.length > 0 ? (
                <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                  {analysis.signals.map((signal) => (
                    <li key={signal.id}>
                      <span className="font-semibold">{signal.title}：</span>
                      {signal.evidence.join("；")}。{signal.recommendation}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-600">
                  本地扫描未发现需要优先复核的字面候选。
                </p>
              )}
            </section>
          ) : null}
          <div className="mt-4 space-y-3">
            {review.items.map((item) => (
              <article
                className="rounded-xl border border-slate-200 p-4"
                key={`${item.label}-${item.score}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{item.label}</h3>
                  <span className="rounded-full bg-teal-50 px-2.5 py-1 text-sm font-bold text-teal-800">
                    {item.score}/100
                  </span>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <QualityReportList entries={item.criteria} title="检测标准" />
                  <QualityReportList entries={item.evidence} title="正文证据" />
                  <QualityReportList
                    entries={item.recommendations}
                    title="修改建议"
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function ImmersiveWritingForm({
  assistantEndpoint,
  assistantInitialModel,
  assistantInitialProvider,
  assistantPortalId,
  assistantSessionEndpoint,
  assistantVisibilityEvent,
  charactersJson,
  formId,
  initialScene,
  novelAgentEnabled,
  projectId,
  reviewMode = false,
  saveAction,
}: ImmersiveWritingFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement | null>(null);
  const adoptedOptionDraftKeysRef = useRef(new Set<string>());
  const contextSelectionRef = useRef<EditorSelectionSnapshot | null>(null);
  const didMountRef = useRef(false);
  const dirtyRevisionRef = useRef(0);
  const editorSyncTimerRef = useRef<number | null>(null);
  const isDirtyRef = useRef(false);
  const saveInFlightRef = useRef<Promise<void> | null>(null);
  const flushPendingDraftRef = useRef<() => void>(() => undefined);
  const suppressDirtyMarkRef = useRef(false);
  const initialRichContent = removeLegacyEditorDividers(
    initialScene.richContent?.trim() || plainTextToHtml(initialScene.context),
  );
  const incomingSceneSnapshot = useMemo(
    () =>
      createSceneEditorSnapshot({
        context: initialScene.context,
        id: initialScene.id,
        richContent: initialRichContent,
        title: initialScene.title,
      }),
    [
      initialRichContent,
      initialScene.context,
      initialScene.id,
      initialScene.title,
    ],
  );
  const loadedSceneSnapshotRef = useRef(incomingSceneSnapshot);
  const qualitySessionKey = useMemo(
    () => writingQualitySessionKey(projectId, initialScene.id),
    [initialScene.id, projectId],
  );

  const [assistantModel, setAssistantModel] = useState(assistantInitialModel);
  const [assistantProvider, setAssistantProvider] =
    useState<WorkspaceAiProvider>(assistantInitialProvider);
  const [plainText, setPlainText] = useState(initialScene.context);
  const [richContent, setRichContent] = useState(initialRichContent);
  const [titleValue, setTitleValue] = useState(initialScene.title);
  const [focusMode, setFocusMode] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [assistantPortalTarget, setAssistantPortalTarget] =
    useState<HTMLElement | null>(null);
  const [externalFieldPulse, setExternalFieldPulse] = useState(0);
  const [writingLocalSettings, setWritingLocalSettings] =
    useState<WritingLocalSettings>(DEFAULT_WRITING_LOCAL_SETTINGS);
  const [selectionAiAction, setSelectionAiAction] =
    useState<WritingSelectionAiAction | null>(null);
  const [selectionAiError, setSelectionAiError] = useState<string | null>(null);
  const [qualityCheckPending, setQualityCheckPending] = useState(false);
  const [qualityCheckError, setQualityCheckError] = useState<string | null>(
    null,
  );
  const [qualityReport, setQualityReport] =
    useState<NovelAgentQualityReview | null>(null);
  const [qualityAnalysis, setQualityAnalysis] =
    useState<ChapterProseQualityAnalysis | null>(null);
  const [qualityReportOpen, setQualityReportOpen] = useState(false);
  const [qualityCheckedContent, setQualityCheckedContent] = useState<
    string | null
  >(null);
  const [qualityWarnings, setQualityWarnings] = useState<
    WritingQualityWarning[]
  >([]);
  const [qualityWarningsVisible, setQualityWarningsVisible] = useState(true);
  const [pendingIncomingSceneSnapshot, setPendingIncomingSceneSnapshot] =
    useState<SceneEditorSnapshot | null>(null);
  const [, setSaveStatus] = useState<
    "idle" | "dirty" | "saving" | "saved" | "error"
  >("idle");
  const [, startAutoSaveTransition] = useTransition();
  const embeddedAssistantEnabled = Boolean(
    assistantPortalId || assistantVisibilityEvent,
  );

  useEffect(() => {
    setQualityReport(null);
    setQualityAnalysis(null);
    setQualityReportOpen(false);
    setQualityCheckedContent(null);
    setQualityWarnings([]);
    setQualityWarningsVisible(true);

    const persistedReview = initialScene.proseQualityReview;
    const snapshot =
      persistedReview &&
      comparableDraft(persistedReview.checkedContent) ===
        comparableDraft(initialScene.context)
        ? {
            analysis: persistedReview.analysis ?? null,
            checkedContent: persistedReview.checkedContent,
            review: persistedReview.review,
            warningsVisible: persistedReview.warningsVisible,
          }
        : readWritingQualitySession(qualitySessionKey);
    if (
      !snapshot ||
      comparableDraft(snapshot.checkedContent) !==
        comparableDraft(initialScene.context)
    ) {
      return;
    }

    setQualityReport(snapshot.review);
    setQualityAnalysis(snapshot.analysis);
    setQualityCheckedContent(snapshot.checkedContent);
    setQualityWarnings(
      collectWritingQualityWarnings(snapshot.analysis, snapshot.checkedContent),
    );
    setQualityWarningsVisible(snapshot.warningsVisible);
  }, [initialScene.context, qualitySessionKey]);

  useEffect(() => {
    if (!qualityReport || !qualityCheckedContent) return;

    writeWritingQualitySession(qualitySessionKey, {
      analysis: qualityAnalysis,
      checkedContent: qualityCheckedContent,
      review: qualityReport,
      warningsVisible: qualityWarningsVisible,
    });
  }, [
    qualityAnalysis,
    qualityCheckedContent,
    qualityReport,
    qualitySessionKey,
    qualityWarningsVisible,
  ]);

  useEffect(() => {
    if (!embeddedAssistantEnabled) {
      return;
    }

    const savedValue = window.localStorage.getItem(ASSISTANT_OPEN_STORAGE_KEY);

    if (savedValue === "0") {
      setAssistantOpen(false);
    } else if (savedValue === "1") {
      setAssistantOpen(true);
    }
  }, [embeddedAssistantEnabled]);

  useEffect(() => {
    if (!embeddedAssistantEnabled) {
      return;
    }

    window.localStorage.setItem(
      ASSISTANT_OPEN_STORAGE_KEY,
      assistantOpen ? "1" : "0",
    );
  }, [assistantOpen, embeddedAssistantEnabled]);

  useEffect(() => {
    let cancelled = false;

    void fetch("/api/settings/local", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as {
          settings?: Record<string, unknown>;
        };

        if (!cancelled) {
          setWritingLocalSettings(
            normalizeWritingLocalSettings(payload.settings),
          );
        }
      })
      .catch(() => undefined);

    const onSettingsChanged = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      setWritingLocalSettings(normalizeWritingLocalSettings(detail));
    };

    window.addEventListener(LOCAL_SETTINGS_CHANGED_EVENT, onSettingsChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(
        LOCAL_SETTINGS_CHANGED_EVENT,
        onSettingsChanged,
      );
    };
  }, []);

  useEffect(() => {
    function toggleFocusMode() {
      setFocusMode((current) => !current);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFocusMode(false);
      }
    }

    window.addEventListener(WRITING_FOCUS_TOGGLE_EVENT, toggleFocusMode);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener(WRITING_FOCUS_TOGGLE_EVENT, toggleFocusMode);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      "kv-writing-focus-active",
      focusMode,
    );

    return () => {
      document.documentElement.classList.remove("kv-writing-focus-active");
    };
  }, [focusMode]);

  useEffect(() => {
    if (!assistantPortalId) {
      setAssistantPortalTarget(null);
      return;
    }

    const syncPortalTarget = () => {
      setAssistantPortalTarget(document.getElementById(assistantPortalId));
    };

    syncPortalTarget();
    const frame = window.requestAnimationFrame(syncPortalTarget);

    return () => window.cancelAnimationFrame(frame);
  }, [assistantPortalId]);

  useEffect(() => {
    if (assistantPortalTarget) {
      setAssistantOpen(true);
    }
  }, [assistantPortalTarget]);

  useEffect(() => {
    if (!embeddedAssistantEnabled) {
      return;
    }

    dispatchAssistantSidebarState(assistantOpen);
  }, [assistantOpen, embeddedAssistantEnabled]);

  useEffect(() => {
    if (!assistantVisibilityEvent) {
      return;
    }

    const onVisibilityChange = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;

      if (typeof detail?.open === "boolean") {
        if (detail.open && assistantPortalId) {
          setAssistantPortalTarget(null);
          window.requestAnimationFrame(() => {
            setAssistantPortalTarget(
              document.getElementById(assistantPortalId),
            );
          });
        }
        setAssistantOpen(detail.open);
      }
    };

    window.addEventListener(assistantVisibilityEvent, onVisibilityChange);
    return () =>
      window.removeEventListener(assistantVisibilityEvent, onVisibilityChange);
  }, [assistantPortalId, assistantVisibilityEvent]);

  useEffect(() => {
    const onSceneTitleRenamed = (event: Event) => {
      const detail = (
        event as CustomEvent<{ sceneId?: string; title?: string }>
      ).detail;

      if (
        detail?.sceneId === initialScene.id &&
        typeof detail.title === "string"
      ) {
        setTitleValue(detail.title);
      }
    };

    window.addEventListener(SCENE_TITLE_RENAMED_EVENT, onSceneTitleRenamed);
    return () =>
      window.removeEventListener(
        SCENE_TITLE_RENAMED_EVENT,
        onSceneTitleRenamed,
      );
  }, [initialScene.id]);

  function setAssistantVisibility(open: boolean) {
    setAssistantOpen(open);

    if (assistantVisibilityEvent) {
      window.dispatchEvent(
        new CustomEvent(assistantVisibilityEvent, { detail: { open } }),
      );
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [2, 3],
        },
      }),
      TextStyle,
      Color,
      Highlight.configure({
        multicolor: true,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder: "在这里开始写正文……",
      }),
      CharacterCount,
      WritingQualityHighlight,
    ],
    content: initialRichContent,
    editorProps: {
      attributes: {
        class: "kv-writing-prose",
      },
    },
    onUpdate({ editor: activeEditor }) {
      if (editorSyncTimerRef.current !== null) {
        window.clearTimeout(editorSyncTimerRef.current);
      }

      // HTML serialization walks the entire ProseMirror document. Debounce it
      // so a fast typing burst does not repeatedly re-render this full editor
      // shell once per animation frame.
      editorSyncTimerRef.current = window.setTimeout(() => {
        editorSyncTimerRef.current = null;
        setPlainText(activeEditor.getText().trim());
        setRichContent(activeEditor.getHTML());
      }, EDITOR_CONTENT_SYNC_DELAY_MS);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.commands.setWritingQualityWarnings(qualityWarnings);
    editor.commands.setWritingQualityWarningVisibility(qualityWarningsVisible);
  }, [editor, qualityWarnings, qualityWarningsVisible]);

  function applyIncomingSceneSnapshot(snapshot: SceneEditorSnapshot) {
    loadedSceneSnapshotRef.current = snapshot;
    setPlainText(snapshot.plainText);
    setRichContent(snapshot.richContent);
    setTitleValue(snapshot.title);
    editor?.commands.setContent(snapshot.richContent, { emitUpdate: false });
    setPendingIncomingSceneSnapshot(null);
    isDirtyRef.current = false;
    suppressDirtyMarkRef.current = true;
    setSaveStatus("saved");
  }

  useEffect(() => {
    const loadedSnapshot = loadedSceneSnapshotRef.current;
    const incomingChanged =
      incomingSceneSnapshot.plainText !== loadedSnapshot.plainText ||
      incomingSceneSnapshot.richContent !== loadedSnapshot.richContent ||
      incomingSceneSnapshot.sceneId !== loadedSnapshot.sceneId ||
      incomingSceneSnapshot.title !== loadedSnapshot.title;

    if (!incomingChanged) return;

    const currentSnapshot: SceneEditorSnapshot = {
      plainText: editor?.getText().trim() || plainText,
      richContent: editor?.getHTML() || richContent,
      sceneId: initialScene.id,
      title: titleValue,
    };

    if (
      shouldApplyIncomingSceneSnapshot({
        current: currentSnapshot,
        incoming: incomingSceneSnapshot,
        loaded: loadedSnapshot,
      })
    ) {
      applyIncomingSceneSnapshot(incomingSceneSnapshot);
      return;
    }

    setPendingIncomingSceneSnapshot(incomingSceneSnapshot);
  }, [editor, incomingSceneSnapshot, plainText, richContent, titleValue]);

  const writingStats = useMemo(() => {
    const paragraphs = plainText
      .split(/\n{2,}/)
      .map((entry) => entry.trim())
      .filter(Boolean).length;

    return {
      paragraphs,
      words: plainText.length,
    };
  }, [plainText]);

  const {
    assistantMessages,
    assistantPrompt,
    activeAssistantSessionId,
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
    assistantEndpoint,
    assistantSessionEndpoint,
    buildRequestBody(prompt) {
      return {
        assistantModel,
        assistantProvider,
        characters: charactersJson,
        context: editor?.getText().trim() || plainText,
        locationId: initialScene.locationId,
        prompt,
        richContent: editor?.getHTML() || richContent,
        sceneId: initialScene.id,
        scope: "project" as const,
        title: titleValue.trim() || initialScene.title || "未命名场景",
      };
    },
    onOpenChange: setAssistantOpen,
    onProjectUpdated: () => router.refresh(),
  });
  const novelAgent = useNovelAgent({ projectId });

  useEffect(() => {
    adoptedOptionDraftKeysRef.current.clear();
  }, [novelAgent.taskId]);

  function dismissNovelAgentWorkspace() {
    if (novelAgent.isPending || novelAgent.isApplyingPatches) {
      return;
    }

    adoptedOptionDraftKeysRef.current.clear();
    novelAgent.dismissWorkspace();
  }

  function runCommand(command: () => boolean | undefined) {
    if (!editor) {
      return;
    }

    command();
  }

  function buildSaveFormData() {
    const formElement = formRef.current;
    const formData = formElement ? new FormData(formElement) : new FormData();

    formData.set("sceneId", initialScene.id);
    formData.set("characters", charactersJson);
    formData.set("context", editor?.getText().trim() || plainText);
    formData.set("richContent", editor?.getHTML() || richContent);
    formData.set(
      "title",
      titleValue.trim() || initialScene.title || "未命名场景",
    );
    formData.set("locationId", initialScene.locationId);

    return formData;
  }

  function flushPendingDraft() {
    if (!isDirtyRef.current || saveInFlightRef.current) {
      return;
    }

    const revisionAtSaveStart = dirtyRevisionRef.current;
    const formData = buildSaveFormData();
    setSaveStatus("saving");

    const pendingSave = new Promise<void>((resolve) => {
      startAutoSaveTransition(() => {
        void saveAction(formData)
          .then((result) => {
            if (result && "error" in result && result.error) {
              setSaveStatus("error");
              return;
            }

            if (dirtyRevisionRef.current === revisionAtSaveStart) {
              isDirtyRef.current = false;
              setSaveStatus("saved");
            } else {
              setSaveStatus("dirty");
            }
          })
          .catch(() => {
            setSaveStatus("error");
          })
          .finally(resolve);
      });
    });

    saveInFlightRef.current = pendingSave;
    void pendingSave.finally(() => {
      if (saveInFlightRef.current === pendingSave) {
        saveInFlightRef.current = null;
      }
    });
  }

  flushPendingDraftRef.current = flushPendingDraft;

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    if (suppressDirtyMarkRef.current) {
      suppressDirtyMarkRef.current = false;
      return;
    }

    isDirtyRef.current = true;
    dirtyRevisionRef.current += 1;
    setSaveStatus("dirty");
  }, [charactersJson, externalFieldPulse, plainText, richContent, titleValue]);

  useEffect(() => {
    const interval = window.setInterval(
      () => flushPendingDraftRef.current(),
      EDITOR_AUTOSAVE_INTERVAL_MS,
    );

    return () => window.clearInterval(interval);
  }, [initialScene.id]);

  useEffect(() => {
    const flushBeforePageExit = () => flushPendingDraftRef.current();

    window.addEventListener("pagehide", flushBeforePageExit);
    return () => {
      window.removeEventListener("pagehide", flushBeforePageExit);
      flushPendingDraftRef.current();
    };
  }, []);

  useEffect(
    () => () => {
      if (editorSyncTimerRef.current !== null) {
        window.clearTimeout(editorSyncTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    function markAssociatedFormDirty(event: Event) {
      const target = event.target;

      if (
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement)
      ) {
        return;
      }

      if (target.form?.id === formId) {
        setExternalFieldPulse((current) => current + 1);
      }
    }

    document.addEventListener("input", markAssociatedFormDirty, true);
    document.addEventListener("change", markAssociatedFormDirty, true);

    return () => {
      document.removeEventListener("input", markAssociatedFormDirty, true);
      document.removeEventListener("change", markAssociatedFormDirty, true);
    };
  }, [formId]);

  function insertLatestReply() {
    if (!editor || !latestAssistantReply?.content.trim()) {
      return;
    }

    editor
      .chain()
      .focus()
      .insertContent(plainTextToHtml(latestAssistantReply.content))
      .run();
  }

  function getSelectedEditorText() {
    if (!editor) {
      return "";
    }

    const { from, to } = editor.state.selection;

    if (from === to) {
      return "";
    }

    return editor.state.doc.textBetween(from, to, "\n").trim();
  }

  function getSelectedEditorRange() {
    if (!editor) {
      return undefined;
    }

    const { from, to } = editor.state.selection;

    if (from === to) {
      return undefined;
    }

    const text = editor.state.doc.textBetween(from, to, "\n").trim();

    return text ? { from, text, to } : undefined;
  }

  function captureContextSelection() {
    contextSelectionRef.current = getSelectedEditorRange() ?? null;
  }

  async function requestSelectionAiRewrite(action: WritingSelectionAiAction) {
    const selection = contextSelectionRef.current;

    if (!editor || !selection || selectionAiAction) {
      return;
    }

    const currentText = editor.state.doc
      .textBetween(selection.from, selection.to, "\n")
      .trim();

    if (currentText !== selection.text.trim()) {
      setSelectionAiError("选中文本已变化，请重新选择后再执行 AI 操作。");
      return;
    }

    const actionCopy = WRITING_SELECTION_AI_ACTIONS[action];
    const controller = new AbortController();
    setSelectionAiError(null);
    setSelectionAiAction(action);
    editor.setEditable(false);

    try {
      const response = await fetch(`${assistantEndpoint}?stream=1`, {
        body: JSON.stringify({
          assistantModel,
          assistantProvider,
          characters: charactersJson,
          context: editor.getText().trim() || plainText,
          locationId: initialScene.locationId,
          prompt: [
            `请对下列选中文本执行“${actionCopy.label}”。${actionCopy.instruction}`,
            "只输出处理后的正文，不要解释、不要标题、不要使用引号或 Markdown。",
            "选中文本：",
            selection.text,
          ].join("\n\n"),
          richContent: editor.getHTML() || richContent,
          sceneId: initialScene.id,
          selectedText: selection.text,
          selectionOperation: action,
          scope: "project",
          title: titleValue.trim() || initialScene.title || "未命名场景",
        }),
        headers: {
          Accept: "text/event-stream",
          "Content-Type": "application/json",
        },
        method: "POST",
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "AI 修改请求失败。");
      }

      // 选区改写只能接受专用服务分支的结果。项目更新分支会返回“已更新项目内容”
      // 一类的确认摘要；即使该分支被意外命中，也绝不能把摘要替换进正文。
      if (response.headers.get("x-kami-selection-rewrite") !== "1") {
        throw new Error("选区改写未返回正文结果，已取消替换。请稍后重试。");
      }

      let reply = "";

      if (
        response.headers.get("content-type")?.includes("text/event-stream") &&
        response.body
      ) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const readEvent = (rawEvent: string) => {
          const dataLine = rawEvent
            .split("\n")
            .find((line) => line.startsWith("data:"));

          if (!dataLine) {
            return;
          }

          const payload = JSON.parse(dataLine.slice(5).trim()) as {
            delta?: string;
            error?: string;
            reply?: string;
            text?: string;
            type?: "delta" | "done" | "error";
          };

          if (payload.type === "error") {
            throw new Error(payload.error ?? "AI 修改请求失败。");
          }

          if (payload.type === "delta") {
            reply += payload.delta ?? "";
          }

          if (payload.type === "done") {
            reply = payload.text ?? payload.reply ?? reply;
          }
        };

        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          events.forEach(readEvent);
        }

        if (buffer.trim()) {
          readEvent(buffer);
        }
      } else {
        const payload = (await response.json()) as {
          error?: string;
          reply?: string;
          text?: string;
        };
        if (payload.error) {
          throw new Error(payload.error);
        }
        reply = payload.text ?? payload.reply ?? "";
      }

      const replacement = reply
        .trim()
        .replace(/^```(?:text|markdown)?\s*/iu, "")
        .replace(/\s*```$/u, "")
        .trim();

      if (!replacement) {
        throw new Error("AI 没有返回可替换的文本。");
      }

      // 这类文案只属于项目档案更新的确认结果，绝不是可写回正文的内容。
      // 再做一次内容级防线，避免异常服务响应污染用户选中的段落。
      if (
        /已按下列卡片更新项目内容|已保留为待确认更新|篇章画布关联已同步/u.test(
          replacement,
        )
      ) {
        throw new Error("AI 返回了项目更新摘要，已取消替换原文。");
      }

      const stillSelectedText = editor.state.doc
        .textBetween(selection.from, selection.to, "\n")
        .trim();
      if (stillSelectedText !== selection.text.trim()) {
        throw new Error("选中文本在处理中发生变化，已取消替换。");
      }

      editor
        .chain()
        .focus()
        .insertContentAt(
          { from: selection.from, to: selection.to },
          plainTextToHtml(replacement),
        )
        .run();
    } catch (error) {
      setSelectionAiError(
        error instanceof Error ? error.message : "AI 修改请求失败。",
      );
    } finally {
      contextSelectionRef.current = null;
      editor.setEditable(true);
      setSelectionAiAction(null);
    }
  }

  async function requestWritingQualityCheck() {
    if (!editor || qualityCheckPending) {
      return;
    }

    const currentDraft = editor.getText().trim();

    if (!currentDraft) {
      setQualityCheckError("当前正文为空，无法进行质量检测。");
      return;
    }

    setQualityCheckError(null);
    setQualityCheckPending(true);

    try {
      const response = await fetch(`/api/projects/${projectId}/novel-agent`, {
        body: JSON.stringify({
          assistantModel,
          assistantProvider,
          chapterId: initialScene.chapterId,
          currentDraft,
          optionCount: 1,
          prompt: [
            "对当前正文执行完整质量检测，只输出结构化质量报告，不改写正文。",
            "重点检查：剧情推进与因果、连续性和时间锚点、人物动机与选择、信息投放与未解悬念、节奏、重复描写、同质比喻、模板化句式与 AI 辅助痕迹。",
            "对每个问题给出可定位的正文证据和可执行的修改建议；不要因追求整齐结构而把不存在的问题写成问题。",
          ].join("\n"),
          sceneId: initialScene.id,
          taskType: "review-draft",
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        qualityAnalysis?: ChapterProseQualityAnalysis;
        result?: { qualityReview?: NovelAgentQualityReview };
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "质量检测请求失败。");
      }

      const review = payload?.result?.qualityReview;

      if (!review?.overallSummary || review.items.length === 0) {
        throw new Error("质量检测未返回完整报告，请稍后重试。");
      }

      setQualityReport(review);
      const analysis = payload?.qualityAnalysis ?? null;
      setQualityAnalysis(analysis);
      setQualityCheckedContent(currentDraft);
      setQualityWarnings(collectWritingQualityWarnings(analysis, currentDraft));
      setQualityWarningsVisible(true);
      setQualityReportOpen(false);
    } catch (error) {
      setQualityCheckError(
        error instanceof Error ? error.message : "质量检测请求失败。",
      );
    } finally {
      setQualityCheckPending(false);
    }
  }

  useEffect(() => {
    const onWritingSelectionAiAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: WritingEditorAiAction }>)
        .detail?.action;

      if (action === "quality-check") {
        void requestWritingQualityCheck();
        return;
      }

      if (isWritingSelectionAiAction(action)) {
        void requestSelectionAiRewrite(action);
      }
    };

    window.addEventListener(
      WRITING_SELECTION_AI_EVENT,
      onWritingSelectionAiAction,
    );
    return () =>
      window.removeEventListener(
        WRITING_SELECTION_AI_EVENT,
        onWritingSelectionAiAction,
      );
  }, [editor, qualityCheckPending, selectionAiAction]);

  function insertNovelAgentDraft(text: string, dismissWorkspace = true) {
    if (!editor || !text.trim() || novelAgent.isApplyingPatches) {
      return false;
    }

    const inserted = editor
      .chain()
      .focus()
      .insertContent(plainTextToHtml(text))
      .run();

    if (inserted && dismissWorkspace) {
      dismissNovelAgentWorkspace();
    }

    return inserted;
  }

  function replaceSelectionWithNovelAgentDraft(text: string) {
    if (!editor || !text.trim() || novelAgent.isApplyingPatches) {
      return;
    }

    const selection = novelAgent.taskMeta?.selection;

    if (!selection) {
      window.alert("没有可替换的原始选区，请重新选择文本后再发起修订或润色。");
      return;
    }

    const currentText = editor.state.doc
      .textBetween(selection.from ?? 0, selection.to ?? 0, "\n")
      .trim();

    if (
      typeof selection.from !== "number" ||
      typeof selection.to !== "number" ||
      currentText !== selection.text.trim()
    ) {
      window.alert("原选区内容已经变化，请重新选择文本后再替换。");
      return;
    }

    const replaced = editor
      .chain()
      .focus()
      .insertContentAt(
        { from: selection.from, to: selection.to },
        plainTextToHtml(text),
      )
      .run();

    if (replaced) {
      dismissNovelAgentWorkspace();
    }
  }

  function submitNovelAgentTask(input: {
    prompt: string;
    taskType: NovelAgentTaskType;
  }) {
    void novelAgent.submitNovelAgentTask({
      assistantModel,
      assistantProvider,
      currentDraft: editor?.getText().trim() || plainText,
      prompt: input.prompt,
      sceneId: initialScene.id,
      selection: getSelectedEditorRange(),
      taskType: input.taskType,
    });
  }

  function adoptNovelAgentOption(option: NovelAgentUiOption) {
    const draft = novelAgent.applyNovelAgentOption(option);
    const draftKey = `${novelAgent.taskId ?? "current"}:${option.id}`;
    const patchIds = proposedNovelAgentOptionPatchIds(
      option,
      novelAgent.result?.artifactPatches ?? [],
    );

    void adoptNovelAgentOptionFlow({
      applyPatches: () =>
        applyNovelAgentArtifactUpdates({
          ...option,
          artifactPatchIds: patchIds,
        }),
      dismissWorkspace: dismissNovelAgentWorkspace,
      draftAlreadyInserted: adoptedOptionDraftKeysRef.current.has(draftKey),
      draftText: draft,
      insertDraft: (text) => insertNovelAgentDraft(text, false),
      markDraftInserted: () => adoptedOptionDraftKeysRef.current.add(draftKey),
      patchIds,
    });
  }

  function confirmHighRiskPatchIds(patchIds: string[]) {
    const highRiskPatchIds = (novelAgent.result?.artifactPatches ?? [])
      .filter(
        (patch) =>
          patch.status === "proposed" &&
          patch.risk === "high" &&
          patchIds.includes(patch.id),
      )
      .map((patch) => patch.id);

    if (highRiskPatchIds.length === 0) {
      return [];
    }

    return window.confirm(
      `包含 ${highRiskPatchIds.length} 项高风险项目档案更新，确认要一并写入吗？`,
    )
      ? highRiskPatchIds
      : [];
  }

  async function applyNovelAgentArtifactUpdates(option?: NovelAgentUiOption) {
    const patchIds = option
      ? option.artifactPatchIds
      : (novelAgent.result?.artifactPatches ?? [])
          .filter((patch) => patch.status === "proposed")
          .map((patch) => patch.id);

    if (patchIds.length === 0) {
      return null;
    }

    return novelAgent.applyNovelAgentPatches({
      ...(option ? { optionId: option.id } : {}),
      explicitHighRiskPatchIds: confirmHighRiskPatchIds(patchIds),
      patchIds,
    });
  }

  function skipNovelAgentUpdates() {
    const patchIds = novelAgent.result?.artifactPatches
      .filter((patch) => patch.status === "proposed")
      .map((patch) => patch.id);

    if (!patchIds || patchIds.length === 0) {
      return;
    }

    void novelAgent.applyNovelAgentPatches({ rejectPatchIds: patchIds });
  }

  function submitQuickAssistantPrompt(input: {
    action: "continue" | "outline" | "polish" | "summarize";
    prompt: string;
    skillId: WritingAssistantSkillId;
  }) {
    const { action, prompt, skillId } = input;

    if (action !== "polish") {
      submitAssistantPrompt({ prompt, skillId });
      return;
    }

    const selectedText = writingLocalSettings.selectionToolbarEnabled
      ? getSelectedEditorText()
      : "";

    submitAssistantPrompt({
      prompt: selectedText
        ? `${prompt}\n\n选中文本：\n${selectedText}`
        : prompt,
      skillId,
    });
  }

  const assistantDocked = Boolean(
    embeddedAssistantEnabled &&
    assistantPortalId &&
    assistantPortalTarget?.isConnected,
  );
  const assistantCanRenderInline =
    embeddedAssistantEnabled && !assistantPortalId;
  const assistantPanel =
    embeddedAssistantEnabled && assistantOpen ? (
      <WritingAssistantPanel
        assistantMessages={assistantMessages}
        activeAssistantSessionId={activeAssistantSessionId}
        assistantModel={assistantModel}
        assistantPrompt={assistantPrompt}
        assistantSessions={assistantSessions}
        assistantProvider={assistantProvider}
        className={
          assistantDocked ? "kv-writing-assistant-pane--docked" : undefined
        }
        isAssistantPending={isAssistantPending}
        isNovelAgentPending={novelAgent.isPending}
        latestAssistantReply={latestAssistantReply}
        sceneTitle={titleValue.trim() || initialScene.title || "当前场景"}
        showQuickActions={writingLocalSettings.quickActionsEnabled}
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
        onInsertLatestReply={insertLatestReply}
        onCreateSession={createAssistantSession}
        onNovelAgentTask={novelAgentEnabled ? submitNovelAgentTask : undefined}
        onQuickPrompt={submitQuickAssistantPrompt}
        onSelectSession={setActiveAssistantSessionId}
        onStopAssistant={stopAssistant}
        onSubmitPrompt={submitAssistantPrompt}
      />
    ) : embeddedAssistantEnabled &&
      assistantDocked ? null : embeddedAssistantEnabled ? (
      <aside
        className="kv-writing-assistant-pane kv-writing-assistant-pane--collapsed"
        aria-label="AI 写作助手"
      >
        <button
          type="button"
          className="kv-writing-assistant__reopen"
          onClick={() => setAssistantVisibility(true)}
        >
          <ChatBubbleIcon />
          <span>展开写作助手</span>
        </button>
      </aside>
    ) : null;

  return (
    <form
      className={
        focusMode
          ? "kv-writing-editor kv-writing-editor--focus"
          : "kv-writing-editor"
      }
      id={formId}
      onSubmit={(event) => event.preventDefault()}
      ref={formRef}
    >
      <input type="hidden" name="sceneId" value={initialScene.id} />
      <input type="hidden" name="characters" value={charactersJson} />
      <input type="hidden" name="context" value={plainText} />
      <input type="hidden" name="title" value={titleValue} />
      <input type="hidden" name="locationId" value={initialScene.locationId} />
      <input type="hidden" name="richContent" value={richContent} />

      <div
        className={
          assistantOpen && !assistantDocked && assistantCanRenderInline
            ? "kv-writing-stack kv-writing-stack--assistant-open"
            : "kv-writing-stack kv-writing-stack--assistant-closed"
        }
        data-writing-layout={
          assistantDocked
            ? "assistant-docked"
            : assistantOpen && assistantCanRenderInline
              ? "assistant-open"
              : assistantPortalId
                ? "assistant-docking"
                : "assistant-closed"
        }
      >
        <WritingToolbar
          editor={editor}
          focusMode={focusMode}
          onOpenQualityReport={() => setQualityReportOpen(true)}
          onToggleQualityWarnings={() =>
            setQualityWarningsVisible((visible) => !visible)
          }
          onToggleFocusMode={() => setFocusMode((current) => !current)}
          qualityCheckPending={qualityCheckPending}
          qualityReview={qualityReport}
          qualityWarningsVisible={qualityWarningsVisible}
          runCommand={runCommand}
          stats={writingStats}
          warningCount={qualityWarnings.length}
        />

        {pendingIncomingSceneSnapshot ? (
          <section
            className="mx-auto flex w-full max-w-[980px] flex-wrap items-center justify-between gap-3 rounded-[18px] border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-slate-700"
            role="status"
          >
            <p>
              此章正文已在其他工作区重新生成。你当前有未保存的本地修改，尚未自动覆盖。
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="rounded-[10px] border border-sky-300 bg-white px-3 py-2 font-semibold text-sky-900 hover:bg-sky-100"
                onClick={() =>
                  applyIncomingSceneSnapshot(pendingIncomingSceneSnapshot)
                }
                type="button"
              >
                载入重新生成正文
              </button>
              <button
                className="rounded-[10px] border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100"
                onClick={() => {
                  loadedSceneSnapshotRef.current = pendingIncomingSceneSnapshot;
                  setPendingIncomingSceneSnapshot(null);
                }}
                type="button"
              >
                保留本地草稿
              </button>
            </div>
          </section>
        ) : null}

        {reviewMode && novelAgentEnabled ? (
          <section className="mx-auto flex w-full max-w-[980px] flex-wrap items-center justify-between gap-3 rounded-[18px] border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-sm text-slate-700 shadow-[0_10px_28px_rgba(120,53,15,0.06)]">
            <div>
              <strong className="text-slate-900">正文审校与修订</strong>
              <p className="mt-1 text-slate-600">
                先生成可核对的审校报告，再按报告生成修订稿；两者都不会自动改写正文。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="rounded-[10px] border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-900 hover:bg-amber-100"
                onClick={() =>
                  submitNovelAgentTask({
                    prompt:
                      "审校当前正文：核对连续性、人物动机、叙事节奏、语病与设定冲突，并按问题、证据、修改建议输出。",
                    taskType: "review-draft",
                  })
                }
                type="button"
              >
                开始审校
              </button>
              <button
                className="rounded-[10px] bg-amber-700 px-3 py-2 font-semibold text-white hover:bg-amber-800"
                onClick={() =>
                  submitNovelAgentTask({
                    prompt:
                      "基于当前正文生成一份修订稿，保持既有剧情事实、人物关系与文风；附上关键改动说明，供作者决定是否采用。",
                    taskType: "revise-draft",
                  })
                }
                type="button"
              >
                生成修订稿
              </button>
            </div>
          </section>
        ) : null}

        <section className="kv-writing-page">
          {novelAgentEnabled && novelAgent.hasVisibleWorkspace ? (
            <div className="kv-writing-center-surface kv-writing-center-surface--agent">
              <NovelAgentResultWorkspace
                error={novelAgent.error}
                isApplyingPatches={novelAgent.isApplyingPatches}
                isPending={novelAgent.isPending}
                patchResult={novelAgent.patchResult}
                result={novelAgent.result}
                taskMeta={novelAgent.taskMeta}
                canReplaceSelection={Boolean(novelAgent.taskMeta?.selection)}
                onAdoptOption={adoptNovelAgentOption}
                onApplyArtifactUpdates={applyNovelAgentArtifactUpdates}
                onDismiss={dismissNovelAgentWorkspace}
                onInsertDraft={insertNovelAgentDraft}
                onReplaceSelection={replaceSelectionWithNovelAgentDraft}
                onSkipArtifactUpdates={skipNovelAgentUpdates}
              />
            </div>
          ) : (
            <div
              aria-busy={Boolean(selectionAiAction || qualityCheckPending)}
              className="kv-writing-center-surface kv-writing-center-surface--editor kv-writing-editor-surface"
              onContextMenuCapture={captureContextSelection}
            >
              <EditorContent editor={editor} />
            </div>
          )}
        </section>

        {typeof document !== "undefined" &&
        (selectionAiAction ||
          selectionAiError ||
          qualityCheckPending ||
          qualityCheckError)
          ? createPortal(
              <div className="kv-writing-selection-ai-notice-layer">
                {selectionAiAction ? (
                  <div
                    className="kv-writing-selection-ai-status"
                    role="status"
                    aria-live="polite"
                  >
                    <span
                      aria-hidden="true"
                      className="kv-writing-selection-ai-status__spinner"
                    />
                    正在{WRITING_SELECTION_AI_ACTIONS[selectionAiAction].label}
                    选中文本…
                  </div>
                ) : null}
                {qualityCheckPending ? (
                  <div
                    className="kv-writing-selection-ai-status"
                    role="status"
                    aria-live="polite"
                  >
                    <span
                      aria-hidden="true"
                      className="kv-writing-selection-ai-status__spinner"
                    />
                    正在检测正文质量…
                  </div>
                ) : null}
                {selectionAiError ? (
                  <div className="kv-writing-selection-ai-error" role="alert">
                    {selectionAiError}
                    <button
                      type="button"
                      onClick={() => setSelectionAiError(null)}
                      aria-label="关闭提示"
                    >
                      ×
                    </button>
                  </div>
                ) : null}
                {qualityCheckError ? (
                  <div className="kv-writing-selection-ai-error" role="alert">
                    {qualityCheckError}
                    <button
                      type="button"
                      onClick={() => setQualityCheckError(null)}
                      aria-label="关闭提示"
                    >
                      ×
                    </button>
                  </div>
                ) : null}
              </div>,
              document.body,
            )
          : null}

        {typeof document !== "undefined" && qualityReport && qualityReportOpen
          ? createPortal(
              <WritingQualityReportDialog
                analysis={qualityAnalysis}
                onClose={() => setQualityReportOpen(false)}
                review={qualityReport}
              />,
              document.body,
            )
          : null}

        {!focusMode &&
        embeddedAssistantEnabled &&
        assistantDocked &&
        assistantPanel
          ? createPortal(assistantPanel, assistantPortalTarget!)
          : !focusMode &&
              embeddedAssistantEnabled &&
              assistantCanRenderInline &&
              assistantOpen
            ? assistantPanel
            : null}
      </div>
    </form>
  );
}
