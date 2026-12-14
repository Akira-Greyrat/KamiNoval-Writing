"use client";

import Link from "next/link";
import {
  ArchiveIcon,
  BookmarkIcon,
  ChevronDownIcon,
  ComponentInstanceIcon,
  DashboardIcon,
  DrawingPinIcon,
  FontStyleIcon,
  FrameIcon,
  GlobeIcon,
  IdCardIcon,
  LayersIcon,
  Link2Icon,
  MagnifyingGlassIcon,
  MixerHorizontalIcon,
  Pencil2Icon,
  ReaderIcon,
  RowsIcon,
  SewingPinIcon,
  Share1Icon,
  StarIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import { type ReactNode, useEffect, useRef, useState } from "react";

import type { ProjectData } from "@kaminoval/domain";

import { formatChapterDisplayTitle } from "../../../lib/chapter-display";
import { navigateDesktopDocumentLink } from "../../../lib/desktop-native-navigation";
import { ProjectRootContextMenu } from "../../workspace-project-context-link";
import {
  NavigationContextLink,
  ProjectNodeContextLink,
  WorkspaceCollectionContextMenu,
  WorkspaceItemContextLink,
} from "./workspace-item-context-link";

type ActiveProjectArea =
  | "overview"
  | "world"
  | "map"
  | "snowflake"
  | "plot-tree"
  | "continuity"
  | "scenes"
  | "relations"
  | "canvas"
  | "characters"
  | "styles"
  | "strategies"
  | "locations"
  | "notes"
  | "research"
  | "trash"
  | "market";

type SidebarProject = Pick<
  ProjectData,
  | "id"
  | "name"
  | "chapters"
  | "scenes"
  | "characters"
  | "locations"
  | "writingStyles"
  | "writingStrategies"
  | "workspaceItems"
>;

type SidebarCollectionItem = {
  href: string;
  id: string;
  kind?: "note" | "research" | "trash";
  label: string;
  marker: string;
  nodeKind?: "chapter" | "character" | "location" | "writing-style";
};

const DEFAULT_SIDEBAR_MENU_ORDER = [
  "overview",
  "world",
  "map",
  "chapters",
  "characters",
  "locations",
  "relations",
  "continuity",
  "research",
  "notes",
  "snowflake",
  "plot-tree",
  "styles",
  "strategies",
  "canvas",
  "market",
  "trash",
] as const;

type SidebarMenuId = (typeof DEFAULT_SIDEBAR_MENU_ORDER)[number];

function ProjectBookIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M4 5.25c2.72-.72 5.25-.08 8 1.72v12.06c-2.75-1.8-5.28-2.44-8-1.72V5.25Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path
        d="M20 5.25c-2.72-.72-5.25-.08-8 1.72v12.06c2.75-1.8 5.28-2.44 8-1.72V5.25Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function MarketplaceIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M4.5 10.2h15v8.3a1.5 1.5 0 0 1-1.5 1.5h-12a1.5 1.5 0 0 1-1.5-1.5v-8.3Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path
        d="M3.5 10.2 5.3 5h13.4l1.8 5.2H3.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path
        d="M8.2 20v-5.1h3.6V20M6.5 10.2v1a1.7 1.7 0 0 0 3.4 0v-1m0 0v1a1.7 1.7 0 0 0 3.4 0v-1m0 0v1a1.7 1.7 0 0 0 3.4 0v-1"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function canvasHref(project: SidebarProject) {
  return `/projects/${project.id}/canvas`;
}

function sceneHref(
  project: SidebarProject,
  chapterId: string,
  sceneId: string,
) {
  return `/projects/${project.id}/scenes?chapter=${chapterId}&scene=${sceneId}&mode=edit`;
}

function displayName(value: string, fallback: string) {
  return value.trim() || fallback;
}

function chapterEditHref(project: SidebarProject, chapterId: string) {
  const firstSceneId =
    project.chapters.find((chapter) => chapter.id === chapterId)?.sceneIds[0] ??
    project.scenes.find((scene) => scene.chapterId === chapterId)?.id;

  return firstSceneId
    ? sceneHref(project, chapterId, firstSceneId)
    : `/projects/${project.id}/scenes?chapter=${chapterId}&mode=edit`;
}

function workspaceItemLabel(value: string, fallback: string) {
  const normalized = value.trim();

  return normalized.length > 24
    ? `${normalized.slice(0, 21)}...`
    : normalized || fallback;
}

function PersistentSidebarDetails({
  children,
  className,
  defaultOpen,
  forceOpen = false,
  storageId,
}: {
  children: ReactNode;
  className: string;
  defaultOpen: boolean;
  forceOpen?: boolean;
  storageId: string;
}) {
  const storageKey = `kaminoval:project-sidebar:${storageId}`;
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);

    if (stored === "1" || stored === "0") {
      setOpen(stored === "1");
    }
  }, [storageKey]);

  return (
    <details
      className={className}
      open={forceOpen || open}
      onToggle={(event) => {
        const details = event.currentTarget;
        const nextOpen = event.currentTarget.open;

        if (forceOpen && !nextOpen) {
          return;
        }

        setOpen(nextOpen);
        window.localStorage.setItem(storageKey, nextOpen ? "1" : "0");
        details.dataset.kvSuppressHover = "true";
        const clearSuppressedHover = () => {
          delete details.dataset.kvSuppressHover;
        };
        window.addEventListener("pointermove", clearSuppressedHover, { once: true });
        window.addEventListener("pointerdown", clearSuppressedHover, { once: true });
      }}
    >
      {children}
    </details>
  );
}

export function KunProjectSidebar({
  activeArea,
  activeChapterId,
  activeCharacterId,
  activeWritingStyleId,
  activeWritingStrategyId,
  activeLocationId,
  activeSceneId,
  activeWorkspaceItemId,
  project,
}: {
  activeArea: ActiveProjectArea;
  activeChapterId?: string | null;
  activeCharacterId?: string | null;
  activeWritingStyleId?: string | null;
  activeWritingStrategyId?: string | null;
  activeLocationId?: string | null;
  activeSceneId?: string | null;
  activeWorkspaceItemId?: string | null;
  project: SidebarProject;
}) {
  const workspaceScrollRef = useRef<HTMLDivElement | null>(null);
  const [sidebarQuery, setSidebarQuery] = useState("");
  const [focusResources, setFocusResources] = useState(false);
  const overviewHref = `/projects/${project.id}`;
  const worldHref = `/projects/${project.id}/world`;
  const snowflakeHref = `/projects/${project.id}/snowflake`;
  const plotTreeHref = `/projects/${project.id}/plot-tree`;
  const continuityHref = `/projects/${project.id}/continuity`;
  const researchItems = project.workspaceItems.filter(
    (item) => item.kind === "research",
  );
  const trashItems = project.workspaceItems.filter(
    (item) => item.kind === "trash",
  );
  // Research is now entirely file-backed.  The previous virtual built-in
  // entries duplicated the two real project documents and bypassed their
  // editable/storage chain.
  const researchSidebarItems: SidebarCollectionItem[] = researchItems
    .filter(
      (item) =>
        item.id !== "research-built-in-jump-cut" &&
        item.id !== "research-built-in-rhythm",
    )
    .map((item) => ({
      href: `/projects/${project.id}/research?item=${item.id}`,
      id: item.id,
      kind: item.kind,
      label: workspaceItemLabel(item.title, "未命名资料"),
      marker: "资",
    }));
  const noteCount = project.workspaceItems.filter(
    (item) => item.kind === "note",
  ).length;

  const chapterSidebarItems: SidebarCollectionItem[] = project.chapters.map(
    (chapter, chapterIndex) => ({
      href: chapterEditHref(project, chapter.id),
      id: chapter.id,
      label: formatChapterDisplayTitle(chapter.title, chapterIndex),
      marker: "章",
      nodeKind: "chapter",
    }),
  );
  const characterSidebarItems: SidebarCollectionItem[] = project.characters.map(
    (character) => ({
      href: `/projects/${project.id}/characters?characterId=${character.id}`,
      id: character.id,
      label: displayName(character.name, "新角色"),
      marker: "角",
      nodeKind: "character",
    }),
  );
  const locationSidebarItems: SidebarCollectionItem[] = project.locations.map(
    (location) => ({
      href: `/projects/${project.id}/locations?locationId=${location.id}`,
      id: location.id,
      label: displayName(location.name, "新地点"),
      marker: "地",
      nodeKind: "location",
    }),
  );
  const styleSidebarItems: SidebarCollectionItem[] = project.writingStyles.map(
    (style) => ({
      href: `/projects/${project.id}/styles?styleId=${style.id}`,
      id: style.id,
      label: displayName(style.name, "新文风"),
      marker: "文",
      nodeKind: "writing-style",
    }),
  );
  const strategySidebarItems: SidebarCollectionItem[] = [
    {
      href: `/projects/${project.id}/strategies?strategyId=project-default-strategy`,
      id: "project-default-strategy",
      label: "默认写作策略",
      marker: "策",
    },
    ...project.writingStrategies.map((strategy) => ({
      href: `/projects/${project.id}/strategies?strategyId=${strategy.id}`,
      id: strategy.id,
      label: displayName(strategy.name, "新章节策略"),
      marker: "策",
    })),
  ];
  const trashSidebarItems: SidebarCollectionItem[] = trashItems.map((item) => ({
    href: `/projects/${project.id}/trash?item=${item.id}`,
    id: item.id,
    kind: item.kind,
    label: workspaceItemLabel(item.title, "废纸篓条目"),
    marker: "删",
  }));
  const normalizedQuery = sidebarQuery.trim().toLocaleLowerCase("zh-CN");
  const matchesQuery = (label: string) =>
    !normalizedQuery ||
    label.toLocaleLowerCase("zh-CN").includes(normalizedQuery);
  const collectionView = (heading: string, items: SidebarCollectionItem[]) => {
    const headingMatches = matchesQuery(heading);
    const filteredItems =
      !normalizedQuery || headingMatches
        ? items
        : items.filter((item) => matchesQuery(item.label));

    return {
      items: filteredItems,
      visible: !normalizedQuery || headingMatches || filteredItems.length > 0,
    };
  };
  const chaptersView = collectionView("正文", chapterSidebarItems);
  const charactersView = collectionView("人物", characterSidebarItems);
  const locationsView = collectionView("地点", locationSidebarItems);
  const stylesView = collectionView("文风", styleSidebarItems);
  const strategiesView = collectionView("写作策略", strategySidebarItems);
  const researchView = collectionView("资料", researchSidebarItems);
  const trashView = collectionView("废纸篓", trashSidebarItems);
  const totalFileCount =
    project.chapters.length +
    project.scenes.length +
    project.characters.length +
    project.locations.length +
    project.writingStyles.length +
    project.writingStrategies.length +
    noteCount +
    researchItems.length;
  const showAdvancedResources = !focusResources || Boolean(normalizedQuery);

  useEffect(() => {
    const storageKey = `kaminoval:project-sidebar:${project.id}:scroll-top`;
    const savedScrollTop = Number(window.sessionStorage.getItem(storageKey));

    if (!Number.isFinite(savedScrollTop) || savedScrollTop <= 0) {
      return;
    }

    // Nested <details> restore their own persisted state after mount. Restore
    // the scroll position on the subsequent frame so navigation does not jump
    // the author back to the top of a long project tree.
    const restore = () => {
      if (workspaceScrollRef.current) {
        workspaceScrollRef.current.scrollTop = savedScrollTop;
      }
    };
    const firstFrame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(restore);
    });
    const settleTimer = window.setTimeout(restore, 180);

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.clearTimeout(settleTimer);
    };
  }, [project.id]);

  function persistSidebarScroll() {
    const scrollTop = workspaceScrollRef.current?.scrollTop ?? 0;
    window.sessionStorage.setItem(
      `kaminoval:project-sidebar:${project.id}:scroll-top`,
      String(scrollTop),
    );
  }

  function renderSidebarMenuItem(menuId: SidebarMenuId): ReactNode {
    switch (menuId) {
      case "overview":
        return matchesQuery("项目总览") ? (
          <SidebarResourceLink
            active={activeArea === "overview"}
            href={overviewHref}
            icon={<DashboardIcon />}
            label="项目总览"
          />
        ) : null;
      case "world":
        return matchesQuery("世界设定") ? (
          <SidebarResourceLink
            active={activeArea === "world"}
            href={worldHref}
            icon={<GlobeIcon />}
            label="世界设定"
          />
        ) : null;
      case "map":
        return matchesQuery("世界地图") ? (
          <SidebarResourceLink
            active={activeArea === "map"}
            href={`/projects/${project.id}/map`}
            icon={<DrawingPinIcon />}
            label="世界地图"
          />
        ) : null;
      case "chapters":
        return chaptersView.visible ? (
          <SidebarCollection
            activeId={activeChapterId}
            activeRoot={
              activeArea === "scenes" && !activeChapterId && !activeSceneId
            }
            count={project.chapters.length}
            defaultOpen={activeArea === "scenes" && Boolean(activeChapterId)}
            emptyLabel="尚未创建章节"
            forceOpen={Boolean(normalizedQuery)}
            heading="正文"
            icon={<ReaderIcon />}
            items={chaptersView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/scenes`}
            storageId={`${project.id}:writing`}
          />
        ) : null;
      case "characters":
        return charactersView.visible ? (
          <SidebarCollection
            activeId={activeCharacterId}
            activeRoot={activeArea === "characters" && !activeCharacterId}
            count={project.characters.length}
            defaultOpen={activeArea === "characters"}
            emptyLabel="尚未创建人物"
            forceOpen={Boolean(normalizedQuery)}
            heading="人物"
            icon={<IdCardIcon />}
            items={charactersView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/characters`}
            storageId={`${project.id}:characters`}
          />
        ) : null;
      case "locations":
        return locationsView.visible ? (
          <SidebarCollection
            activeId={activeLocationId}
            activeRoot={activeArea === "locations" && !activeLocationId}
            count={project.locations.length}
            defaultOpen={activeArea === "locations"}
            emptyLabel="尚未创建地点"
            forceOpen={Boolean(normalizedQuery)}
            heading="地点"
            icon={<SewingPinIcon />}
            items={locationsView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/locations`}
            storageId={`${project.id}:locations`}
          />
        ) : null;
      case "relations":
        return matchesQuery("关系图") ? (
          <SidebarResourceLink
            active={activeArea === "relations"}
            href={`/projects/${project.id}/relations`}
            icon={<Link2Icon />}
            label="关系图"
          />
        ) : null;
      case "continuity":
        return matchesQuery("连续性") ? (
          <SidebarResourceLink
            active={activeArea === "continuity"}
            href={continuityHref}
            icon={<ComponentInstanceIcon />}
            label="连续性"
          />
        ) : null;
      case "research":
        return researchView.visible ? (
          <SidebarCollection
            activeId={activeWorkspaceItemId}
            activeRoot={activeArea === "research" && !activeWorkspaceItemId}
            collectionKind="research"
            count={researchItems.length}
            defaultOpen={activeArea === "research"}
            emptyLabel="尚未创建资料"
            forceOpen={Boolean(normalizedQuery)}
            heading="资料"
            icon={<BookmarkIcon />}
            items={researchView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/research`}
            storageId={`${project.id}:research`}
          />
        ) : null;
      case "notes":
        return matchesQuery("灵感笔记") ? (
          <WorkspaceCollectionContextMenu
            className="kv-kun-sidebar-tree kv-kun-sidebar-tree--page kv-kun-sidebar-tree__summary-context"
            href={`/projects/${project.id}/notes`}
            kind="note"
            label="灵感笔记"
            projectId={project.id}
          >
            <SidebarResourceLink
              active={activeArea === "notes"}
              count={noteCount}
              href={`/projects/${project.id}/notes`}
              icon={<Pencil2Icon />}
              label="灵感笔记"
            />
          </WorkspaceCollectionContextMenu>
        ) : null;
      case "snowflake":
        return showAdvancedResources && matchesQuery("雪花步骤") ? (
          <SidebarResourceLink
            active={activeArea === "snowflake"}
            href={snowflakeHref}
            icon={<StarIcon />}
            label="雪花步骤"
          />
        ) : null;
      case "plot-tree":
        return showAdvancedResources && matchesQuery("剧情树") ? (
          <SidebarResourceLink
            active={activeArea === "plot-tree"}
            href={plotTreeHref}
            icon={<Share1Icon />}
            label="剧情树"
          />
        ) : null;
      case "styles":
        return showAdvancedResources && stylesView.visible ? (
          <SidebarCollection
            activeId={activeWritingStyleId}
            activeRoot={activeArea === "styles" && !activeWritingStyleId}
            count={project.writingStyles.length}
            defaultOpen={activeArea === "styles"}
            emptyLabel="尚未创建文风"
            forceOpen={Boolean(normalizedQuery)}
            heading="文风"
            icon={<FontStyleIcon />}
            items={stylesView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/styles`}
            storageId={`${project.id}:styles`}
          />
        ) : null;
      case "strategies":
        return showAdvancedResources && strategiesView.visible ? (
          <SidebarCollection
            activeId={activeWritingStrategyId}
            activeRoot={activeArea === "strategies" && !activeWritingStrategyId}
            count={strategySidebarItems.length}
            defaultOpen={activeArea === "strategies"}
            emptyLabel="尚未创建策略"
            forceOpen={Boolean(normalizedQuery)}
            heading="写作策略"
            icon={<RowsIcon />}
            items={strategiesView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/strategies`}
            storageId={`${project.id}:strategies`}
          />
        ) : null;
      case "canvas":
        return showAdvancedResources && matchesQuery("项目画布") ? (
          <SidebarResourceLink
            active={activeArea === "canvas"}
            href={canvasHref(project)}
            icon={<FrameIcon />}
            label="项目画布"
          />
        ) : null;
      case "market":
        return showAdvancedResources && matchesQuery("资源库") ? (
          <SidebarResourceLink
            active={activeArea === "market"}
            href={`/projects/${project.id}/market`}
            icon={<MarketplaceIcon />}
            label="资源库"
          />
        ) : null;
      case "trash":
        return showAdvancedResources && trashView.visible ? (
          <SidebarCollection
            activeId={activeWorkspaceItemId}
            activeRoot={activeArea === "trash" && !activeWorkspaceItemId}
            collectionKind="trash"
            count={trashItems.length}
            defaultOpen={activeArea === "trash"}
            emptyLabel="废纸篓为空"
            forceOpen={Boolean(normalizedQuery)}
            heading="废纸篓"
            icon={<TrashIcon />}
            items={trashView.items}
            projectId={project.id}
            rootHref={`/projects/${project.id}/trash`}
            storageId={`${project.id}:trash`}
          />
        ) : null;
    }
  }

  return (
    <aside
      className="kv-kun-writing-sidebar kv-kun-project-sidebar kv-kun-project-sidebar--resource-tree"
      onClickCapture={navigateDesktopDocumentLink}
    >
      <div className="kv-project-resource-tree__toolbar">
        <label className="kv-project-resource-tree__search">
          <MagnifyingGlassIcon aria-hidden="true" />
          <input
            type="search"
            value={sidebarQuery}
            onChange={(event) => setSidebarQuery(event.target.value)}
            aria-label="搜索项目文件与资源"
          />
        </label>
        <Link
          href="/projects"
          className="kv-project-resource-tree__toolbar-button"
          aria-label="返回项目列表"
          title="项目列表"
        >
          <ArchiveIcon />
        </Link>
        <button
          type="button"
          className="kv-project-resource-tree__toolbar-button"
          aria-label={focusResources ? "显示全部资源" : "只显示常用资源"}
          aria-pressed={focusResources}
          title={focusResources ? "显示全部资源" : "只显示常用资源"}
          onClick={() => setFocusResources((current) => !current)}
        >
          <MixerHorizontalIcon />
        </button>
      </div>

      <section className="kv-kun-writing-sidebar__tree" aria-label="项目文件树">
        <div
          ref={workspaceScrollRef}
          className="kv-kun-writing-sidebar__workspace kv-project-resource-tree__workspace"
          onScroll={persistSidebarScroll}
        >
          <PersistentSidebarDetails
            className="kv-kun-sidebar-tree kv-kun-sidebar-tree--project kv-project-resource-tree__project"
            defaultOpen
            forceOpen={Boolean(normalizedQuery)}
            storageId={`${project.id}:project-menu-v2`}
          >
            <summary
              className={joinClassNames(
                "kv-kun-writing-sidebar__workspace-root kv-project-resource-tree__project-root",
                activeArea === "overview" &&
                  "kv-kun-writing-sidebar__workspace-root--active",
              )}
            >
              <ProjectRootContextMenu
                projectId={project.id}
                label={displayName(project.name, "write_workspace")}
                showTriggerButton
              >
                <span
                  className="kv-project-resource-tree__project-mark"
                  aria-hidden="true"
                >
                  <ProjectBookIcon />
                </span>
                <span className="kv-project-resource-tree__project-copy">
                  <strong>
                    {displayName(project.name, "write_workspace")}
                  </strong>
                  <small>{totalFileCount} 个文件</small>
                </span>
                <span
                  className="kv-kun-sidebar-tree__disclosure"
                  aria-hidden="true"
                >
                  <ChevronDownIcon />
                </span>
              </ProjectRootContextMenu>
            </summary>

            <div
              className="kv-project-resource-tree__sortable-menu"
              role="list"
              aria-label="项目菜单"
            >
              {DEFAULT_SIDEBAR_MENU_ORDER.map((menuId) => {
                const item = renderSidebarMenuItem(menuId);

                if (!item) return null;

                return (
                  <div
                    key={menuId}
                    className="kv-project-resource-tree__sortable-item"
                    role="listitem"
                  >
                    {item}
                  </div>
                );
              })}
            </div>
          </PersistentSidebarDetails>

          {normalizedQuery &&
          !documentHasSidebarMatches({
            query: normalizedQuery,
            labels: [
              "项目总览",
              "世界设定",
              "正文",
              "人物",
              "地点",
              "关系图",
              "连续性",
              "资料",
              "灵感笔记",
              "雪花步骤",
              "剧情树",
              "文风",
              "写作策略",
              "项目画布",
              "资源库",
              "废纸篓",
              ...chapterSidebarItems.map((item) => item.label),
              ...characterSidebarItems.map((item) => item.label),
              ...locationSidebarItems.map((item) => item.label),
              ...styleSidebarItems.map((item) => item.label),
              ...strategySidebarItems.map((item) => item.label),
              ...researchSidebarItems.map((item) => item.label),
              ...trashSidebarItems.map((item) => item.label),
            ],
          }) ? (
            <p className="kv-project-resource-tree__empty">
              没有匹配的文件或资源
            </p>
          ) : null}
        </div>
      </section>

      <div className="kv-kun-writing-sidebar__footer kv-project-resource-tree__footer">
        <Link
          href="/settings/ai"
          className="kv-kun-writing-sidebar__footer-link"
        >
          <MixerHorizontalIcon aria-hidden="true" />
          <span>设置</span>
        </Link>
      </div>
    </aside>
  );
}

function documentHasSidebarMatches({
  labels,
  query,
}: {
  labels: string[];
  query: string;
}) {
  return labels.some((label) =>
    label.toLocaleLowerCase("zh-CN").includes(query),
  );
}

function SidebarResourceLink({
  active,
  count,
  href,
  icon,
  label,
}: {
  active: boolean;
  count?: number;
  href: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <NavigationContextLink
      href={href}
      className={joinClassNames(
        "kv-kun-sidebar-tree__summary--root-link kv-project-resource-tree__resource-link",
      )}
      active={active}
      activeClassName="kv-kun-writing-sidebar__file--active"
      label={label}
    >
      <span
        className="kv-project-resource-tree__resource-icon"
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="kv-project-resource-tree__resource-label">{label}</span>
      {typeof count === "number" ? (
        <em className="kv-project-resource-tree__count">{count}</em>
      ) : null}
    </NavigationContextLink>
  );
}

function SidebarCollection({
  activeId,
  activeRoot,
  collapsible = true,
  collectionKind,
  count,
  defaultOpen,
  emptyLabel,
  forceOpen = false,
  heading,
  icon,
  items,
  projectId,
  rootHref,
  storageId,
}: {
  activeId?: string | null;
  activeRoot: boolean;
  collapsible?: boolean;
  collectionKind?: "note" | "research" | "trash";
  count?: number;
  defaultOpen: boolean;
  emptyLabel: string;
  forceOpen?: boolean;
  heading: string;
  icon: ReactNode;
  items: SidebarCollectionItem[];
  projectId?: string;
  rootHref: string;
  storageId: string;
}) {
  const storageKey = `kaminoval:project-sidebar:${storageId}`;
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);

    if (stored === "1" || stored === "0") {
      setOpen(stored === "1");
    }
  }, [storageKey]);

  function toggleOpen() {
    setOpen((current) => {
      const next = !current;
      window.localStorage.setItem(storageKey, next ? "1" : "0");
      return next;
    });
  }

  const rootLink = (
    <Link
      href={rootHref}
      className="kv-kun-sidebar-tree__summary-link"
      aria-current={activeRoot ? "page" : undefined}
    >
      <span
        className="kv-project-resource-tree__resource-icon"
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="kv-project-resource-tree__resource-label">
        {heading}
      </span>
      <em className="kv-project-resource-tree__count">
        {count ?? items.length}
      </em>
    </Link>
  );

  const expanded = forceOpen || (collapsible ? open : true);

  return (
    <section
      className="kv-kun-sidebar-tree"
      data-open={expanded ? "true" : "false"}
    >
      <div
        className={joinClassNames(
          "kv-kun-sidebar-tree__summary",
          "kv-kun-sidebar-tree__summary--root",
          activeRoot && "kv-kun-sidebar-tree__summary--active",
        )}
      >
        {collectionKind && projectId ? (
          <WorkspaceCollectionContextMenu
            className="kv-kun-sidebar-tree__summary-context"
            href={rootHref}
            kind={collectionKind}
            label={heading}
            projectId={projectId}
          >
            <div className="kv-kun-sidebar-tree__summary-context-content">
              {rootLink}
              {collapsible ? (
                <button
                  type="button"
                  className="kv-kun-sidebar-tree__toggle"
                  aria-expanded={open}
                  aria-label={`${open ? "收起" : "展开"}${heading}`}
                  onClick={toggleOpen}
                >
                  <span aria-hidden="true">
                    <ChevronDownIcon />
                  </span>
                </button>
              ) : null}
            </div>
          </WorkspaceCollectionContextMenu>
        ) : (
          <>
            {rootLink}
            {collapsible ? (
              <button
                type="button"
                className="kv-kun-sidebar-tree__toggle"
                aria-expanded={open}
                aria-label={`${open ? "收起" : "展开"}${heading}`}
                onClick={toggleOpen}
              >
                <span aria-hidden="true">
                  <ChevronDownIcon />
                </span>
              </button>
            ) : null}
          </>
        )}
      </div>
      {expanded ? (
        <div className="kv-kun-writing-sidebar__files">
          {items.length > 0 ? (
            items.map((item) =>
              item.kind && projectId ? (
                <WorkspaceItemContextLink
                  key={item.id}
                  active={item.id === activeId}
                  href={item.href}
                  itemId={item.id}
                  kind={item.kind}
                  label={item.label}
                  marker={item.marker}
                  projectId={projectId}
                />
              ) : item.nodeKind && projectId ? (
                <ProjectNodeContextLink
                  key={item.id}
                  active={item.id === activeId}
                  href={item.href}
                  kind={item.nodeKind}
                  label={item.label}
                  marker={item.marker}
                  nodeId={item.id}
                  projectId={projectId}
                />
              ) : (
                <NavigationContextLink
                  key={item.id}
                  href={item.href}
                  className={joinClassNames(
                    "kv-kun-writing-sidebar__file",
                    item.id === activeId &&
                      "kv-kun-writing-sidebar__file--active",
                  )}
                  active={item.id === activeId}
                  label={item.label}
                >
                  <span aria-hidden="true">{item.marker}</span>
                  <span>{item.label}</span>
                </NavigationContextLink>
              ),
            )
          ) : (
            <span className="kv-kun-writing-sidebar__file kv-kun-writing-sidebar__file--empty">
              <span aria-hidden="true">+</span>
              <span>{emptyLabel}</span>
            </span>
          )}
        </div>
      ) : null}
    </section>
  );
}
