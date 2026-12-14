"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { SETTINGS_RETURN_ORIGIN_STORAGE_KEY } from "../app-settings-effects";
import { navigateDesktopDocumentLink } from "../../lib/desktop-native-navigation";
import { useSettingsLocale } from "./settings-locale";

export interface KunSettingsSidebarItem {
  active?: boolean;
  href: string;
  icon: ReactNode;
  label: string;
  meta?: string;
}

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

const SETTINGS_EN_COPY: Record<string, string> = {
  "AI 助手": "AI Assistant",
  "API Key 与模型": "API keys and models",
  "连接手机": "Phone Link",
  "写作": "Writing",
  "默认空间、排版与建议": "Defaults, layout, and suggestions",
  "历史会话管理": "Conversation history",
  "图片、音频和素材": "Images, audio, and assets",
  "对话、引用与模型": "Conversations, references, and models",
  "媒体生成": "Media",
  "工作树": "Project Tree",
  "侧边栏与项目结构": "Sidebar and project structure",
  "供应商": "Providers",
  "供应商与模型": "Providers and models",
  "项目导入、导出与迁移": "Import, export, and migration",
  "项目数据": "Project Data",
  "形象工坊": "Persona Workshop",
  "排障": "Diagnostics",
  "版本信息": "Version information",
  "版本与更新": "Updates",
  "头像与助手形象": "Avatars and assistant identity",
  "移动端同步占位": "Mobile sync placeholder",
  "终端": "Terminal",
  "本地运行与日志": "Local runtime and logs",
  "已归档对话": "Archived Conversations",
  "设置": "Settings",
  "通用": "General",
  "语言、启动与默认行为": "Language, startup, and defaults",
  "语音转文字": "Speech to Text",
  "转写与听写入口": "Transcription and dictation",
  "诊断与修复入口": "Diagnostics and fixes",
  "记忆": "Memory",
  "偏好与长期上下文": "Preferences and long-term context",
  "键盘快捷键": "Keyboard Shortcuts",
  "命令与编辑操作": "Commands and editing actions",
  "返回": "Back",
};

function localizeSettingsCopy(locale: "en" | "zh", value?: string) {
  return locale === "en" ? SETTINGS_EN_COPY[value ?? ""] ?? value : value;
}

export function KunSettingsSidebar({
  backHref,
  backLabel,
  footer,
  items,
  label = "Settings",
}: {
  backHref: string;
  backLabel: string;
  footer?: string;
  items: KunSettingsSidebarItem[];
  label?: string;
}) {
  const locale = useSettingsLocale();

  function shouldKeepNativeNavigation(event: MouseEvent<HTMLAnchorElement>) {
    return (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    );
  }

  function returnToPreviousPage(event: MouseEvent<HTMLAnchorElement>) {
    if (shouldKeepNativeNavigation(event)) return;
    event.preventDefault();

    const origin = window.sessionStorage.getItem(SETTINGS_RETURN_ORIGIN_STORAGE_KEY);
    if (origin && origin.startsWith("/") && !origin.startsWith("/settings/ai")) {
      window.sessionStorage.removeItem(SETTINGS_RETURN_ORIGIN_STORAGE_KEY);
      window.location.assign(origin);
      return;
    }

    window.location.assign(backHref);
  }

  return (
    <aside className="kv-settings-sidebar">
      <Link href={backHref} className="kv-settings-sidebar__back" onClick={returnToPreviousPage}>
        <span aria-hidden="true">&lt;</span>
        <span>{localizeSettingsCopy(locale, backLabel)}</span>
      </Link>
      <nav className="kv-settings-sidebar__section" aria-label={localizeSettingsCopy(locale, label)}>
        <p className="kv-settings-sidebar__label">{localizeSettingsCopy(locale, label)}</p>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={joinClassNames(
              "kv-settings-sidebar__item",
              item.active && "kv-settings-sidebar__item--active",
            )}
            onClick={navigateDesktopDocumentLink}
          >
            <span className="kv-settings-sidebar__item-icon" aria-hidden="true">
              {item.icon}
            </span>
              <span className="kv-settings-sidebar__item-copy">
                <span className="kv-settings-sidebar__item-label">
                  {localizeSettingsCopy(locale, item.label)}
                </span>
                {item.meta ? <span>{localizeSettingsCopy(locale, item.meta)}</span> : null}
              </span>
          </Link>
        ))}
      </nav>
      {footer ? (
        <div className="kv-settings-sidebar__footer">{localizeSettingsCopy(locale, footer)}</div>
      ) : null}
    </aside>
  );
}
