import Link from "next/link";
import { notFound } from "next/navigation";

import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { loadProjectForRender } from "../../../../../lib/project-loader";
import { KunProjectSidebar } from "../../kun-project-sidebar";

interface SnowflakeGuidePageProps {
  params: Promise<{
    projectId: string;
  }>;
}

const methodStages = [
  {
    number: "01",
    title: "冰晶核心",
    tag: "约 50 字",
    description: "先用一句话说清主角、目标与核心冲突。它是之后每一次扩写都要回看的故事 DNA。",
  },
  {
    number: "02",
    title: "五句骨架",
    tag: "三幕转折",
    description: "把核心扩展成开端、三次升级与结局方向；先搭承重结构，不急着写漂亮句子。",
  },
  {
    number: "03",
    title: "人物动力",
    tag: "价值观 → 动机",
    description: "从价值观、抱负、目标到行动动机，为人物的关键选择建立可以追溯的原因。",
  },
  {
    number: "04",
    title: "故事扩写",
    tag: "500–1000 字",
    description: "将概要逐段放大，找出缺失的危机、因果与转折；发现问题时允许回到前一步修正。",
  },
  {
    number: "05",
    title: "人物详卡",
    tag: "角色弧光",
    description: "补齐背景、欲望、秘密、关系和变化。人物不是设定表，而是会反过来推动故事的变量。",
  },
  {
    number: "06",
    title: "完整大纲",
    tag: "分段概要",
    description: "把扩写内容组织为可检查的情节段落，明确每段冲突、结果和进入下一段的动力。",
  },
  {
    number: "07",
    title: "场景与落章",
    tag: "场景卡 → 初稿",
    description: "将大纲拆成场景卡；只有此时才决定章节数量、生成章节结构，并开始写第一稿。",
  },
];

const craftNotes = [
  {
    title: "关键时刻让读者亲眼看见",
    body: "高潮、冲突与关系转折使用场景：动作、对话、感官细节一起工作。过渡、背景和无关紧要的时间则用概括快速越过。",
    mark: "场景 / 概括",
  },
  {
    title: "人物要从选择里长出来",
    body: "重要人物的言语、行动和内心可以彼此照应甚至互相矛盾；越是关键的时刻，越让行动来证明人物。",
    mark: "行动 / 潜台词",
  },
  {
    title: "把创作模式和批评模式分开",
    body: "初稿阶段的任务是向前写，让故事存在；修改阶段才从结构、场景节奏到语言逐层重看。",
    mark: "生成 / 重修",
  },
];

export default async function SnowflakeGuidePage({ params }: SnowflakeGuidePageProps) {
  const { projectId } = await params;
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description="雪花写作法介绍：从一粒故事核心到可落笔的章节地图。"
      eyebrow="雪花写作法"
      leftRail={<KunProjectSidebar activeArea="snowflake" project={project} />}
      title={`${project.name} · 雪花写作法`}
      variant="detail"
    >
      <article className="kv-snowflake-guide">
        <GlassPanel className="kv-snowflake-guide__hero">
          <div className="kv-snowflake-guide__hero-copy">
            <SectionLabel>从一粒冰晶，到一部长篇</SectionLabel>
            <h2>不是一口气写完，<em>而是一层层长出来。</em></h2>
            <p>
              雪花写作法把小说构思拆成由简到繁的迭代：先确定故事的核心，再扩展人物、情节、场景与初稿。每一层都能回看、修正，再继续向外生长。
            </p>
            <Link href={`/projects/${project.id}/snowflake`} className="kv-snowflake-guide__start-link">
              进入雪花步骤 <span aria-hidden="true">→</span>
            </Link>
          </div>

          <figure className="kv-snowflake-guide__map" aria-labelledby="snowflake-map-caption">
            <div className="kv-snowflake-guide__map-core">一句话<br />核心</div>
            <div className="kv-snowflake-guide__map-ring kv-snowflake-guide__map-ring--one">
              <span>人物</span><span>概要</span><span>冲突</span>
            </div>
            <div className="kv-snowflake-guide__map-ring kv-snowflake-guide__map-ring--two">
              <span>大纲</span><span>场景</span><span>初稿</span><span>修改</span>
            </div>
            <figcaption id="snowflake-map-caption">每一次扩写都保留回到上一步的通道。</figcaption>
          </figure>
        </GlassPanel>

        <section className="kv-snowflake-guide__principles" aria-label="方法原则">
          <div>
            <span>01</span>
            <strong>先确定精度，再增加细节</strong>
            <p>50 字时只解决故事核心，不用替 3000 字的大纲焦虑。</p>
          </div>
          <div>
            <span>02</span>
            <strong>每一步都允许回溯</strong>
            <p>角色动机不成立，就回到人物摘要；危机缺失，就回到大纲补结构。</p>
          </div>
          <div>
            <span>03</span>
            <strong>最后才进入落章</strong>
            <p>场景卡确认后才设置目标章数，避免用未成形的设定过早生成正文。</p>
          </div>
        </section>

        <GlassPanel className="kv-snowflake-guide__method">
          <div className="kv-snowflake-guide__section-head">
            <div>
              <SectionLabel>方法地图</SectionLabel>
              <h3>在 KamiNoval 中，七步这样落地</h3>
            </div>
            <p>原方法的“逐层扩展”被收束为七个可编辑阶段；第七步兼任场景拆分与落章入口。</p>
          </div>

          <ol className="kv-snowflake-guide__stages">
            {methodStages.map((stage) => (
              <li key={stage.number}>
                <span className="kv-snowflake-guide__stage-number">{stage.number}</span>
                <div>
                  <span className="kv-snowflake-guide__stage-tag">{stage.tag}</span>
                  <h4>{stage.title}</h4>
                  <p>{stage.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </GlassPanel>

        <section className="kv-snowflake-guide__craft" aria-label="写作工艺提醒">
          {craftNotes.map((note) => (
            <GlassPanel key={note.title} className="kv-snowflake-guide__craft-card">
              <span>{note.mark}</span>
              <h3>{note.title}</h3>
              <p>{note.body}</p>
            </GlassPanel>
          ))}
        </section>

        <GlassPanel className="kv-snowflake-guide__closing">
          <SectionLabel>写作不是直线</SectionLabel>
          <p>
            先写一点，回头看，再向前推进。雪花步骤给你的不是必须照做的流水线，而是一张随时能修改、始终知道下一步该做什么的故事地图。
          </p>
          <Link href={`/projects/${project.id}/snowflake`}>
            从第 {project.snowflake.currentStage} 步继续 <span aria-hidden="true">→</span>
          </Link>
        </GlassPanel>
      </article>
    </WorkbenchShell>
  );
}
