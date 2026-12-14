import type { ReactNode } from "react";
import {
  ArchiveIcon,
  CardStackIcon,
  ChatBubbleIcon,
  ClockIcon,
  ComponentInstanceIcon,
  GearIcon,
  MixerHorizontalIcon,
  ReaderIcon,
} from "@radix-ui/react-icons";

import { GlassPanel, WorkbenchShell } from "@kaminoval/ui";

import {
  loadWorkspaceAiSettings,
  resolveChapterWordCountRange,
} from "../../../lib/workspace-ai-settings";
import { getStorage } from "../../../lib/storage";
import { KunSettingsSidebar } from "../kun-settings-sidebar";
import { SettingsLocaleText } from "../settings-locale";
import { AiModelSettingsClient } from "./ai-model-settings-client";
import { ArchivedSessionsClient } from "./archived-sessions-client";
import SettingsLocalClient from "./local-settings-client";
import { DesktopUpdateSettings } from "./desktop-update-settings";
import { ProjectImportExportClient } from "./project-import-export-client";
import { WritingGenerationSettings } from "./writing-generation-settings";

type SettingsSection =
  | "general"
  | "projects"
  | "providers"
  | "writing"
  | "assistant"
  | "archive"
  | "shortcuts"
  | "updates";

interface WorkspaceAiSettingsPageProps {
  searchParams: Promise<{
    error?: string;
    saved?: string;
    section?: string;
  }>;
}

const inputClassName =
  "w-full rounded-[7px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

const settingsSections: Array<{
  icon: ReactNode;
  id: SettingsSection;
  label: string;
  meta: string;
}> = [
  {
    icon: <GearIcon />,
    id: "general",
    label: "通用",
    meta: "语言、启动与默认行为",
  },
  {
    icon: <CardStackIcon />,
    id: "projects",
    label: "项目数据",
    meta: "项目导入、导出与迁移",
  },
  {
    icon: <ComponentInstanceIcon />,
    id: "providers",
    label: "供应商",
    meta: "API Key 与模型",
  },
  {
    icon: <ReaderIcon />,
    id: "writing",
    label: "写作",
    meta: "默认空间、排版与建议",
  },
  {
    icon: <ChatBubbleIcon />,
    id: "assistant",
    label: "AI 助手",
    meta: "对话、引用与模型",
  },
  {
    icon: <ArchiveIcon />,
    id: "archive",
    label: "已归档对话",
    meta: "历史会话管理",
  },
  {
    icon: <MixerHorizontalIcon />,
    id: "shortcuts",
    label: "键盘快捷键",
    meta: "命令与编辑操作",
  },
  {
    icon: <ClockIcon />,
    id: "updates",
    label: "版本与更新",
    meta: "版本信息",
  },
];

function resolveSection(value?: string): SettingsSection {
  return settingsSections.some((section) => section.id === value)
    ? (value as SettingsSection)
    : "writing";
}

function activeTitle(section: SettingsSection) {
  return settingsSections.find((item) => item.id === section)?.label ?? "写作";
}

export default async function WorkspaceAiSettingsPage({
  searchParams,
}: WorkspaceAiSettingsPageProps) {
  const { error, saved, section } = await searchParams;
  const activeSection = resolveSection(section);
  const needsAiSettings =
    activeSection === "providers" || activeSection === "writing";
  const needsProjects =
    activeSection === "projects" || activeSection === "archive";
  const storage = getStorage();
  const [ai, projects] = await Promise.all([
    needsAiSettings ? loadWorkspaceAiSettings() : Promise.resolve(null),
    needsProjects ? storage.listProjects() : Promise.resolve([]),
  ]);
  const chapterWordCountRange = ai
    ? resolveChapterWordCountRange(ai.generationDefaults)
    : null;
  const loadedProjects =
    activeSection === "archive"
      ? (
          await Promise.all(
            projects.map((project) => storage.loadProject(project.id)),
          )
        ).filter((project) => project !== null)
      : [];
  const assistantSessionCount = loadedProjects.reduce(
    (total, project) => total + project.assistantSessions.length,
    0,
  );
  const assistantMessageCount = loadedProjects.reduce(
    (total, project) =>
      total +
      project.assistantSessions.reduce(
        (sessionTotal, session) => sessionTotal + session.messages.length,
        0,
      ),
    0,
  );
  const sidebarItems = settingsSections.map((item) => ({
    active: activeSection === item.id,
    href: `/settings/ai?section=${item.id}`,
    icon: item.icon,
    label: item.label,
    meta: item.meta,
  }));

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun kv-settings-workbench kv-settings-workbench--unified"
      description=""
      eyebrow=""
      leftRail={
        <KunSettingsSidebar
          backHref="/projects"
          backLabel="返回"
          items={sidebarItems}
          label="设置"
        />
      }
      title="设置"
      titleContent={<SettingsLocaleText zh="设置" en="Settings" />}
      variant="control"
    >
      <div className="kv-settings-unified">
        <header className="kv-settings-unified__header">
          <div>
            <h1>
              <SettingsLocaleText zh="设置" en="Settings" />
            </h1>
          </div>
        </header>

        {saved ? (
          <div className="kv-settings-notice kv-settings-notice--success">
            设置已保存。
          </div>
        ) : null}
        {error ? (
          <div className="kv-settings-notice kv-settings-notice--error">
            {error}
          </div>
        ) : null}

        {activeSection === "general" ? (
          <div className="kv-settings-section-stack">
            <SettingsLocalClient kind="local" section="general" />
          </div>
        ) : null}

        {activeSection === "providers" && ai ? (
          <div className="kv-settings-section-stack">
            <SettingsLocalClient kind="local" section="providers" />

            <SettingsCard
              title={
                <SettingsLocaleText
                  zh="供应商与模型"
                  en="Providers and models"
                />
              }
            >
              <AiModelSettingsClient
                initialHasApiKey={Boolean(
                  ai.providers[ai.activeProvider].apiKey ||
                  ai.providers.deepseek.apiKey ||
                  ai.providers.anthropic.apiKey,
                )}
                initialChapterTargetWordCount={
                  ai.generationDefaults.chapterTargetWordCount
                }
                initialMaxTokens={ai.generationDefaults.maxTokens}
                initialModel={ai.activeModel}
                initialProvider={ai.activeProvider}
                initialTemperature={ai.generationDefaults.temperature}
                inputClassName={inputClassName}
              />
            </SettingsCard>

            <p className="kv-settings-row">
              <SettingsLocaleText
                zh="KamiNoval 免费使用。AI 功能调用你配置的模型，第三方服务可能按用量计费。"
                en="KamiNoval is free. AI requests use your configured provider, which may charge for usage."
              />
            </p>
          </div>
        ) : null}

        {activeSection === "projects" ? (
          <div className="kv-settings-section-stack">
            <SettingsCard title="项目导入与导出">
              <ProjectImportExportClient projects={projects} />
            </SettingsCard>
            <SettingsCard title="迁移说明">
              <SettingRow
                description="ZIP 导出包包含 README、project.json 及各类独立项目档案；导入仅支持 ZIP。"
                label="档案结构"
                value="ZIP"
              />
              <SettingRow
                description="如果导入文件和现有项目 ID 相同，系统会自动创建一个副本，不覆盖当前项目。"
                label="冲突策略"
                value="保留原项目"
              />
            </SettingsCard>
          </div>
        ) : null}

        {activeSection === "writing" && ai && chapterWordCountRange ? (
          <div className="kv-settings-section-stack">
            <SettingsLocalClient kind="local" section="write" />
            <WritingGenerationSettings
              activeModel={ai.activeModel}
              activeProvider={ai.activeProvider}
              autoUpdateProject={
                ai.generationDefaults.autoUpdateProject === true
              }
              chapterWordCountMaximum={chapterWordCountRange.maximum}
              chapterWordCountMinimum={chapterWordCountRange.minimum}
              maxTokens={ai.generationDefaults.maxTokens}
              temperature={ai.generationDefaults.temperature}
            />
          </div>
        ) : null}

        {activeSection === "assistant" ? (
          <SettingsLocalClient kind="local" section="assistant" />
        ) : null}

        {activeSection === "archive" ? (
          <div className="kv-settings-section-stack">
            <SettingsCard title="已归档对话">
              <SettingRow
                description="归档会话保留在原项目内，可在下方按项目恢复或永久删除。"
                label="会话数量"
                value={`${assistantSessionCount} 个会话`}
              />
              <SettingRow
                description="包含用户消息、助手回复和错误消息。"
                label="消息数量"
                value={`${assistantMessageCount} 条消息`}
              />
              <SettingRow
                description="会话保存在对应项目数据中，可通过项目导出一起迁移。"
                label="迁移方式"
                value="跟随项目"
              />
            </SettingsCard>
            <SettingsCard title="归档管理">
              <ArchivedSessionsClient
                projects={projects.map((project) => ({
                  id: project.id,
                  name: project.name,
                }))}
              />
            </SettingsCard>
          </div>
        ) : null}

        {activeSection === "shortcuts" ? (
          <div className="kv-settings-section-stack">
            <SettingsLocalClient kind="shortcuts" />
          </div>
        ) : null}

        {activeSection === "updates" ? (
          <div className="kv-settings-section-stack">
            <DesktopUpdateSettings />
          </div>
        ) : null}
      </div>
    </WorkbenchShell>
  );
}

function SettingsCard({
  children,
  title,
}: {
  children: ReactNode;
  title: ReactNode;
}) {
  return (
    <section className="kv-settings-card">
      <h2>{title}</h2>
      <div className="kv-settings-card__body">{children}</div>
    </section>
  );
}

function SettingRow({
  children,
  description,
  label,
  value,
}: {
  children?: ReactNode;
  description: string;
  label: string;
  value?: string;
}) {
  return (
    <div className="kv-settings-row">
      <div>
        <strong>{label}</strong>
        <p>{description}</p>
      </div>
      <div className="kv-settings-row__control">
        {value ? <span>{value}</span> : null}
        {children}
      </div>
    </div>
  );
}
