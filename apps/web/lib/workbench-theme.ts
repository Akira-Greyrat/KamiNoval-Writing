import { getWorkbenchEnterClassNames, type WorkbenchSidebarItem } from "@kaminoval/ui";

export type ControlWorkbenchRoute = "home" | "projects" | "overview";
export type WorkspaceWorkbenchRoute = "home" | "projects" | "settings";
export type ProjectWorkbenchRoute =
  | "overview"
  | "world"
  | "snowflake"
  | "scenes"
  | "characters"
  | "locations"
  | "settings";
export type ProjectShelfRoute = "notes" | "research" | "trash";

export interface ControlWorkbenchTheme {
  eyebrow: string;
  title: string;
  description: string;
  heroMotionClassName: string;
  panelMotionClassName: string;
}

const CONTROL_THEMES: Record<
  ControlWorkbenchRoute,
  Omit<ControlWorkbenchTheme, "heroMotionClassName" | "panelMotionClassName">
> = {
  home: {
    eyebrow: "故事中枢",
    title: "从项目列表回到正在推进的作品",
    description: "先选项目，再进入雪花、篇章、角色与场地工作台。",
  },
  projects: {
    eyebrow: "项目库",
    title: "项目库",
    description: "把进行中的小说集中管理，随时切回结构、篇章与设定。",
  },
  overview: {
    eyebrow: "项目工作台",
    title: "在细化之前，先把当前项目看清楚",
    description: "把结构、场景、角色与项目资料收进同一块工作区。",
  },
};

export function getControlWorkbenchTheme(route: ControlWorkbenchRoute): ControlWorkbenchTheme {
  return {
    ...CONTROL_THEMES[route],
    heroMotionClassName: getWorkbenchEnterClassNames("card"),
    panelMotionClassName: getWorkbenchEnterClassNames("panel"),
  };
}

export function buildWorkspaceWorkbenchNav(
  active: WorkspaceWorkbenchRoute,
): WorkbenchSidebarItem[] {
  return [
    {
      icon: "⌂",
      label: "首页",
      meta: "开始创作",
      href: "/",
      active: active === "home",
    },
    {
      icon: "▣",
      label: "项目库",
      meta: "全部项目",
      href: "/projects",
      active: active === "projects",
    },
    {
      icon: "⚙",
      label: "AI 设置",
      meta: "模型与密钥",
      href: "/settings/ai",
      active: active === "settings",
    },
  ];
}

export function buildProjectWorkbenchNav(
  active: ProjectWorkbenchRoute | null,
  projectId?: string,
): WorkbenchSidebarItem[] {
  const basePath = projectId ? `/projects/${projectId}` : "";
  const snowflakeHref = projectId ? `${basePath}/snowflake` : "#snowflake";

  return [
    {
      icon: "世",
      label: "The World",
      href: projectId ? `${basePath}/world` : "#world",
      active: active === "world",
    },
    {
      icon: "◫",
      label: "总览",
      href: projectId ? basePath : "#overview",
      active: active === "overview",
    },
    {
      icon: "❄",
      label: "雪花",
      href: snowflakeHref,
      active: active === "snowflake",
    },
    {
      icon: "▦",
      label: "篇章",
      href: projectId ? `${basePath}/scenes` : "#scenes",
      active: active === "scenes",
    },
    {
      icon: "◉",
      label: "角色",
      href: projectId ? `${basePath}/characters` : "#characters",
      active: active === "characters",
    },
    {
      icon: "⌂",
      label: "场地",
      href: projectId ? `${basePath}/locations` : "#locations",
      active: active === "locations",
    },
  ];
}

export function buildProjectWorkbenchShelfItems(
  projectId?: string,
  active?: ProjectShelfRoute,
): WorkbenchSidebarItem[] {
  const basePath = projectId ? `/projects/${projectId}` : "";

  return [
    {
      icon: "✎",
      label: "Notes",
      meta: "灵感与碎片",
      href: projectId ? `${basePath}/notes` : "#notes",
      active: active === "notes",
    },
    {
      icon: "⌕",
      label: "Research",
      meta: "资料与索引",
      href: projectId ? `${basePath}/research` : "#research",
      active: active === "research",
    },
    {
      icon: "⌦",
      label: "Trash",
      meta: "已移除内容",
      href: projectId ? `${basePath}/trash` : "#trash",
      active: active === "trash",
    },
  ];
}
