import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  normalizeProjectTheme,
  projectThemeSchema,
} from "@kaminoval/domain";

import { normalizeNovelAgentSettings } from "../../../../lib/novel-agent/settings";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { NovelAgentSettingsForm } from "./novel-agent-settings-form";
import { ProjectThemeSettingsForm } from "./project-theme-settings-form";

interface ProjectNovelAgentSettingsPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    saved?: string;
  }>;
}

function parseInteger(value: FormDataEntryValue | null, fallback: number, min: number, max: number) {
  const parsed = Number(String(value ?? "").trim());

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export default async function ProjectNovelAgentSettingsPage({
  params,
  searchParams,
}: ProjectNovelAgentSettingsPageProps) {
  const { projectId } = await params;
  const { saved } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  async function saveNovelAgentSettingsAction(formData: FormData) {
    "use server";

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      notFound();
    }

    const autoMaintainProject = formData.get("autoMaintainProject") === "1";
    const nextSettings = normalizeNovelAgentSettings({
      automationMode: autoMaintainProject
        ? "auto-safe-artifacts"
        : "confirm-artifacts",
      autoMaintainProject,
      defaultOptionCount: parseInteger(
        formData.get("defaultOptionCount"),
        project.novelAgentSettings.defaultOptionCount,
        1,
        6,
      ),
      enabled: formData.get("enabled") === "1",
      maxContextCharacters: parseInteger(
        formData.get("maxContextCharacters"),
        project.novelAgentSettings.maxContextCharacters,
        4000,
        64000,
      ),
    });

    await storage.saveProject({
      ...project,
      modifiedAt: new Date().toISOString(),
      novelAgentSettings: nextSettings,
    });

    redirect(`/projects/${projectId}/settings?saved=agent`);
  }

  async function saveProjectThemeAction(formData: FormData) {
    "use server";

    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      notFound();
    }

    const theme = projectThemeSchema.parse({
      accent: String(formData.get("accent") ?? ""),
      backgroundImage: String(formData.get("backgroundImage") ?? ""),
      bodyFont: String(formData.get("bodyFont") ?? ""),
      canvasBackground: String(formData.get("canvasBackground") ?? ""),
      grainOpacity: Number(formData.get("grainOpacity") ?? 0),
      headingFont: String(formData.get("headingFont") ?? ""),
      mode: String(formData.get("mode") ?? ""),
      primary: String(formData.get("primary") ?? ""),
    });

    const intent = String(formData.get("intent") ?? "save-theme");
    const themePresets = project.themePresets ?? [];

    if (intent === "delete-preset") {
      const presetId = String(formData.get("presetId") ?? "");
      await storage.saveProject({
        ...project,
        modifiedAt: new Date().toISOString(),
        themePresets: themePresets.filter((preset) => preset.id !== presetId),
      });
      redirect(`/projects/${projectId}/settings?saved=theme-deleted`);
    }

    if (intent === "save-preset") {
      const rawName = String(formData.get("presetName") ?? "").trim();
      const createdAt = new Date().toISOString();
      const name = rawName.slice(0, 80) || `自定义主题 ${themePresets.length + 1}`;
      const presetId = `theme_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

      await storage.saveProject({
        ...project,
        modifiedAt: createdAt,
        theme,
        themePresets: [
          ...themePresets,
          { createdAt, id: presetId, name, theme },
        ].slice(-24),
      });
      redirect(`/projects/${projectId}/settings?saved=theme-preset`);
    }

    await storage.saveProject({
      ...project,
      modifiedAt: new Date().toISOString(),
      theme,
    });

    redirect(`/projects/${projectId}/settings?saved=theme`);
  }

  return (
    <main className="kv-project-settings-page">
      <header className="kv-project-settings-hero">
        <div>
          <span>项目设置</span>
          <h1>{project.name}</h1>
          <p>管理当前项目的世界主题与小说智能体行为；所有设置只作用于这个项目。</p>
        </div>
        <div className="kv-project-settings-hero__actions">
          <Link href={`/projects/${projectId}`}>返回项目</Link>
          <Link href={`/projects/${projectId}/scenes`}>进入正文</Link>
        </div>
      </header>

      {saved ? (
        <div className="kv-project-settings-notice">
          {saved === "theme-deleted"
            ? "已保存主题已删除。"
            : saved === "theme-preset"
              ? "当前外观已保存为可切换主题。"
              : saved === "theme"
                ? "世界主题已保存并应用。"
                : "小说智能体设置已保存。"}
        </div>
      ) : null}

      <ProjectThemeSettingsForm
        action={saveProjectThemeAction}
        initialTheme={normalizeProjectTheme(project.theme)}
        initialThemePresets={project.themePresets ?? []}
      />

      <NovelAgentSettingsForm
        action={saveNovelAgentSettingsAction}
        settings={normalizeNovelAgentSettings(project.novelAgentSettings)}
      />
    </main>
  );
}
