import Link from "next/link";

import { GlassPanel, SectionLabel } from "@kaminoval/ui";

import type { ScenesWorkbenchStage } from "../../../../lib/inline-snowflake-workbench";

export function InlineSnowflakeChapterBinding(props: {
  id?: string;
  projectId: string;
  activeChapterId?: string;
  currentStage: ScenesWorkbenchStage;
  chapters: Array<{
    id: string;
    title: string;
    summary: string;
    sceneCount: number;
  }>;
  createChapterAction: (formData: FormData) => Promise<void>;
  buildChapterHref: (chapterId: string) => string;
}) {
  const activeChapter =
    props.chapters.find((chapter) => chapter.id === props.activeChapterId) ?? props.chapters[0];

  return (
    <div id={props.id}>
      <GlassPanel className="kv-inline-snowflake-binding">
        <SectionLabel>篇章绑定</SectionLabel>

        <div className="kv-inline-snowflake-binding__header">
          <div>
            <h3>{activeChapter?.title || "未绑定篇章"}</h3>
            <p>
              当前雪花阶段会围绕这章继续推进。你可以先新建空篇章，再持续补完阶段内容。
            </p>
          </div>

          <form action={props.createChapterAction} className="kv-inline-snowflake-binding__create">
            <input type="hidden" name="projectId" value={props.projectId} />
            <input type="hidden" name="stage" value={String(props.currentStage)} />
            <button type="submit">新建篇章</button>
          </form>
        </div>

        <div className="kv-inline-snowflake-binding__grid">
          {props.chapters.map((chapter) => (
            <Link
              key={chapter.id}
              href={props.buildChapterHref(chapter.id)}
              className={chapter.id === props.activeChapterId ? "is-active" : ""}
            >
              <strong>{chapter.title}</strong>
              <span>{chapter.sceneCount > 0 ? `${chapter.sceneCount} 个场景` : "空篇章"}</span>
              <small>{chapter.summary.trim() || "后续可在雪花步骤中继续补章节摘要与结构。"}</small>
            </Link>
          ))}
        </div>
      </GlassPanel>
    </div>
  );
}
