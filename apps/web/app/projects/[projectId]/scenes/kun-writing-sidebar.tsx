import Link from "next/link";

import type { Chapter, ProjectData, Scene } from "@kaminoval/domain";

import { formatChapterDisplayTitle } from "../../../../lib/chapter-display";
import { navigateDesktopDocumentLink } from "../../../../lib/desktop-native-navigation";
import { ProjectRootContextMenu } from "../../../workspace-project-context-link";
import { NavigationContextLink, ProjectNodeContextLink } from "../workspace-item-context-link";

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function sceneHref(projectId: string, chapterId: string, sceneId: string) {
  return `/projects/${projectId}/scenes?chapter=${chapterId}&scene=${sceneId}&mode=edit`;
}

function canvasHref(projectId: string) {
  return `/projects/${projectId}/canvas`;
}

function writingStartHref(projectId: string, chapterId?: string) {
  return chapterId
    ? `/projects/${projectId}/scenes?chapter=${chapterId}&mode=edit`
    : `/projects/${projectId}/scenes?mode=edit`;
}

function displayChapterTitle(chapter: Chapter, index: number) {
  return formatChapterDisplayTitle(chapter.title, index);
}

function displaySceneTitle(scene: Scene, index: number) {
  return scene.title.trim() || `scene-${index + 1}.md`;
}

export function KunWritingSidebar({
  activeCanvas = false,
  activeChapterId,
  activeSceneId,
  project,
}: {
  activeCanvas?: boolean;
  activeChapterId?: string;
  activeSceneId?: string;
  project: ProjectData;
}) {
  const activeChapter = project.chapters.find((chapter) => chapter.id === activeChapterId);
  const fallbackChapter = activeChapter ?? project.chapters[0] ?? null;
  const activeScene = project.scenes.find((scene) => scene.id === activeSceneId) ?? null;
  const overviewHref = `/projects/${project.id}`;
  const writingHref = writingStartHref(project.id, fallbackChapter?.id);

  return (
    <aside
      className="kv-kun-writing-sidebar"
      onClickCapture={navigateDesktopDocumentLink}
    >
      <div className="kv-kun-writing-sidebar__mode-tabs kv-kun-writing-sidebar__mode-tabs--single" aria-label={"\u5de5\u4f5c\u53f0"}>
        <Link
          href={overviewHref}
          className="kv-kun-writing-sidebar__mode-tab kv-kun-writing-sidebar__mode-tab--active kv-kun-writing-sidebar__mode-tab--single"
        >
          <span aria-hidden="true">{"\u270e"}</span>
          <span>{"\u521b\u4f5c\u5de5\u4f5c\u53f0"}</span>
        </Link>
      </div>

      <div className="kv-kun-writing-sidebar__commands">
        <Link href={writingHref} className="kv-kun-writing-sidebar__command">
          <span aria-hidden="true">+</span>
          <span>新建文件</span>
        </Link>
      </div>

      <section className="kv-kun-writing-sidebar__tree" aria-label="写作空间">
        <div className="kv-kun-writing-sidebar__section-heading">
          <span>写作空间</span>
        </div>

        <div className="kv-kun-writing-sidebar__workspace">
          <details className="kv-kun-sidebar-tree" open>
            <summary
              className={joinClassNames(
                "kv-kun-writing-sidebar__workspace-root",
                !activeScene && "kv-kun-writing-sidebar__workspace-root--active",
              )}
            >
              <ProjectRootContextMenu projectId={project.id} label={project.name.trim() || "write_workspace"}>
                <span aria-hidden="true">▾</span>
                <span aria-hidden="true">□</span>
                <strong>{project.name.trim() || "write_workspace"}</strong>
              </ProjectRootContextMenu>
            </summary>

            <div className="kv-kun-writing-sidebar__workspace-path">默认写作空间</div>

            <div className="kv-kun-writing-sidebar__chapters">
              {project.chapters.map((chapter, chapterIndex) => {
                const chapterScenes = project.scenes.filter((scene) => scene.chapterId === chapter.id);
                const chapterActive = chapter.id === activeChapterId;

                return (
                  <details
                    key={chapter.id}
                    className="kv-kun-sidebar-tree kv-kun-sidebar-tree--nested"
                    open={chapterActive ? true : undefined}
                  >
                    <summary
                    className={joinClassNames(
                      "kv-kun-writing-sidebar__chapter-link",
                      chapterActive && !activeSceneId && !activeCanvas && "kv-kun-writing-sidebar__chapter-link--active",
                    )}
                    >
                      <span aria-hidden="true">▾</span>
                      <ProjectNodeContextLink
                        active={chapterActive && !activeSceneId && !activeCanvas}
                        activeClassName="kv-kun-writing-sidebar__chapter-link--active"
                        className="kv-kun-writing-sidebar__chapter-link kv-kun-sidebar-tree__chapter-title"
                        href={writingStartHref(project.id, chapter.id)}
                        kind="chapter"
                        label={displayChapterTitle(chapter, chapterIndex)}
                        nodeId={chapter.id}
                        projectId={project.id}
                      >
                        <span aria-hidden="true">□</span>
                        <strong>{displayChapterTitle(chapter, chapterIndex)}</strong>
                      </ProjectNodeContextLink>
                    </summary>

                    <div className="kv-kun-writing-sidebar__files">
                      {chapterScenes.length > 0 ? (
                        chapterScenes.map((scene, sceneIndex) => (
                          <NavigationContextLink
                            key={scene.id}
                            href={sceneHref(project.id, chapter.id, scene.id)}
                            className={joinClassNames(
                              "kv-kun-writing-sidebar__file",
                              scene.id === activeSceneId && "kv-kun-writing-sidebar__file--active",
                            )}
                            active={scene.id === activeSceneId}
                            label={displaySceneTitle(scene, sceneIndex)}
                          >
                            <span aria-hidden="true">文</span>
                            <span>{displaySceneTitle(scene, sceneIndex)}</span>
                          </NavigationContextLink>
                        ))
                      ) : (
                        <Link
                          href={writingStartHref(project.id, chapter.id)}
                          className="kv-kun-writing-sidebar__file kv-kun-writing-sidebar__file--empty"
                        >
                          <span aria-hidden="true">+</span>
                          <span>创建第一份草稿</span>
                        </Link>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </details>

          <details className="kv-kun-sidebar-tree" open>
            <summary className="kv-kun-sidebar-tree__summary">
              <span aria-hidden="true">▾</span>
              <span>画布</span>
              <em>2</em>
            </summary>
            <div className="kv-kun-writing-sidebar__files">
              <NavigationContextLink href={`/projects/${project.id}/relations`} className="kv-kun-writing-sidebar__file" label="角色关系图谱">
                <span aria-hidden="true">谱</span>
                <span>角色关系图谱</span>
              </NavigationContextLink>
              <NavigationContextLink
                active={activeCanvas}
                activeClassName="kv-kun-writing-sidebar__file--active"
                href={canvasHref(project.id)}
                className="kv-kun-writing-sidebar__file"
                label="项目画布"
              >
                <span aria-hidden="true">纲</span>
                <span>项目画布</span>
              </NavigationContextLink>
            </div>
          </details>
        </div>
      </section>

      <div className="kv-kun-writing-sidebar__footer">
        <Link href="/settings/ai?section=runtime" className="kv-kun-writing-sidebar__footer-link">
          <span aria-hidden="true">AI</span>
          <span>连接手机</span>
        </Link>
        <Link href="/settings/ai?section=projects" className="kv-kun-writing-sidebar__footer-link">
          <span aria-hidden="true">设</span>
          <span>设置</span>
        </Link>
      </div>
    </aside>
  );
}
