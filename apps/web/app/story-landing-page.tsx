"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useGSAP } from "@gsap/react";
import { ArrowRightIcon, Cross1Icon, FileTextIcon, GlobeIcon, MagnifyingGlassIcon, PlusIcon } from "@radix-ui/react-icons";
import gsap from "gsap";

type ProjectPreview = {
  id: string;
  name: string;
  description: string;
  genre: string;
  modifiedAt: string;
  stage: number;
};

type StoryLandingPageProps = {
  createProjectAction: (formData: FormData) => void | Promise<void>;
  projects: ProjectPreview[];
};

const workspaces = [
  { id: "archive", label: "档案", title: "让每个设定都有归处", copy: "角色、地点、线索与传说不再散落在不同笔记里。为它们建立可生长的档案，并在创作中随时回看。", tags: ["角色档案", "地点卡", "设定关联"] },
  { id: "atlas", label: "地图", title: "把故事放进可抵达的地理", copy: "从一枚路标开始，标出城市、边境与那些不该被写进地图的地方。每个标记都能回到它的故事。", tags: ["地图标记", "区域注释", "地点跳转"] },
  { id: "weave", label: "关系", title: "看见人物之间的暗线", copy: "把承诺、冲突和秘密连起来。关系不是表格，而是故事下一次转折的方向。", tags: ["人物关系", "冲突线", "悬念追踪"] },
  { id: "snowflake", label: "结构", title: "让长篇在动笔前站稳", copy: "从一句故事核心逐步展开人物、冲突与场景。每一步都留下可调整的结构，而不是锁死创作方向。", tags: ["雪花步骤", "场景规划", "章节结构"] },
  { id: "draft", label: "写作", title: "在需要的地方回到正文", copy: "设定与结构始终在手边，正文仍然是创作的中心。把注意力留给句子，而不是窗口切换。", tags: ["专注编辑", "上下文参考", "章节推进"] },
];

const entries = [
  { id: "harbor", label: "雾港码头", type: "地点", note: "潮汐退去时，旧船票会浮到石阶上。" },
  { id: "keeper", label: "守钟人 · 周明远", type: "角色", note: "他只修停在三点十七分的钟。" },
  { id: "accord", label: "第十二钟区公约", type: "设定", note: "午夜之后，任何名字都不得被完整说出。" },
];
const draftEntry = { id: "draft-entry", label: "未命名条目", type: "草稿", note: "先留下一句还没有解释清楚的线索。" };

const mapPins = [
  { id: "harbor", label: "雾港", x: "26%", y: "62%" },
  { id: "tower", label: "钟塔", x: "59%", y: "29%" },
  { id: "bridge", label: "雾桥", x: "73%", y: "56%" },
  { id: "market", label: "旧市集", x: "46%", y: "72%" },
];

function formatRecentDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "刚刚更新";
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" }).format(date);
}

export function StoryLandingPage({ createProjectAction, projects }: StoryLandingPageProps) {
  const root = useRef<HTMLElement>(null);
  const [activeWorkspace, setActiveWorkspace] = useState(workspaces[0].id);
  const [selectedEntry, setSelectedEntry] = useState(entries[0].id);
  const [selectedPin, setSelectedPin] = useState(mapPins[0].id);
  const [composerOpen, setComposerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [draftVisible, setDraftVisible] = useState(false);
  const [entryExpanded, setEntryExpanded] = useState(false);
  const activeFeature = workspaces.find((item) => item.id === activeWorkspace) ?? workspaces[0];
  const visibleEntries = draftVisible ? [...entries, draftEntry] : entries;
  const filteredEntries = visibleEntries.filter((entry) => entry.label.includes(searchQuery.trim()));
  const selectedEntryData = visibleEntries.find((item) => item.id === selectedEntry) ?? entries[0];
  const selectedPinData = mapPins.find((item) => item.id === selectedPin) ?? mapPins[0];
  const projectCountLabel = projects.length ? `${projects.length} 部正在生长的作品` : "为第一部作品留出位置";

  useEffect(() => {
    let animationFrame = 0;
    const updateProgress = () => {
      animationFrame = 0;
      const pageHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = pageHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / pageHeight)) : 0;
      root.current?.style.setProperty("--story-progress", `${progress * 100}%`);
    };
    const handleScroll = () => {
      if (!animationFrame) animationFrame = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  useGSAP(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
    timeline
      .from(".kv-landing__nav", { y: -18, opacity: 0, duration: 0.55 })
      .from(".kv-landing__hero-copy > *", { y: 30, opacity: 0, duration: 0.65, stagger: 0.09 }, "-=0.18")
      .from(".kv-story-demo", { y: 36, opacity: 0, scale: 0.975, duration: 0.85 }, "-=0.5")
      .from(".kv-landing__signal", { y: 14, opacity: 0, duration: 0.45 }, "-=0.42");

    const revealItems = gsap.utils.toArray<HTMLElement>("[data-story-reveal]");
    const observers: IntersectionObserver[] = [];
    revealItems.forEach((item) => {
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        gsap.fromTo(item, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, ease: "power3.out" });
        observer.disconnect();
      }, { threshold: 0.16 });
      observers.push(observer);
      observer.observe(item);
    });
    return () => observers.forEach((observer) => observer.disconnect());
  }, { scope: root });

  function selectEntry(id: string) {
    setSelectedEntry(id);
    setEntryExpanded(false);
  }

  function addDraftEntry() {
    setDraftVisible(true);
    setSelectedEntry(draftEntry.id);
    setEntryExpanded(false);
  }

  function handleFeatureKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? workspaces.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + workspaces.length) % workspaces.length;
    const nextFeature = workspaces[nextIndex];
    setActiveWorkspace(nextFeature.id);
    document.getElementById(`story-feature-tab-${nextFeature.id}`)?.focus();
  }

  function renderFeatureScene() {
    if (activeFeature.id === "atlas") return <MiniMap />;
    if (activeFeature.id === "weave") return <RelationshipScene />;
    if (activeFeature.id === "snowflake") return <SnowflakeScene />;
    if (activeFeature.id === "draft") return <DraftScene />;
    return <ArchiveScene />;
  }

  return (
    <main className="kv-landing" ref={root}>
      <aside className="kv-landing__spine" aria-hidden="true">
        <span>STORY / WORLD</span>
        <i />
      </aside>
      <section className="kv-landing__hero" aria-labelledby="story-hero-title">
        <nav className="kv-landing__nav" aria-label="首页导航">
          <Link className="kv-landing__brand" href="/" aria-label="KamiNoval 首页">
            <span className="kv-landing__brand-mark" aria-hidden="true">K</span>
            <span>KAMI<span>/</span>NOVAL</span>
          </Link>
          <div className="kv-landing__nav-links">
            <a href="#toolkit">创作工具</a>
            <a href="#atlas">世界地图</a>
            <a href="#projects">我的故事</a>
          </div>
          <a className="kv-landing__nav-action" href="#new-project">开始新故事 <ArrowRightIcon /></a>
        </nav>

        <div className="kv-landing__hero-grid">
          <div className="kv-landing__hero-copy">
            <p className="kv-landing__eyebrow"><span />给长篇创作者的世界工作台</p>
            <h1 id="story-hero-title">让一个念头<br /><em>长成它自己的世界。</em></h1>
            <p className="kv-landing__lede">KamiNoval 把人物、地点、情节与正文放在同一张创作桌上。你只需要继续往下写。</p>
            <div className="kv-landing__hero-actions">
              <a className="kv-landing__primary-action" href="#new-project">建立故事档案 <ArrowRightIcon /></a>
              <a className="kv-landing__text-action" href="#toolkit">先看看工作方式 <span>↓</span></a>
            </div>
          </div>

          <section className="kv-story-demo" aria-label="KamiNoval 创作工作台演示">
            <div className="kv-story-demo__bar">
              <span className="kv-story-demo__dots" aria-hidden="true"><i /><i /><i /></span>
              <span>雾港档案 · 世界设定</span>
              <button type="button" aria-label={searchOpen ? "关闭档案搜索" : "搜索档案"} aria-pressed={searchOpen} onClick={() => setSearchOpen((open) => !open)}><MagnifyingGlassIcon /></button>
            </div>
            <div className="kv-story-demo__body">
              <aside className="kv-story-demo__rail">
                {searchOpen ? <label className="kv-story-demo__search"><span>搜索档案</span><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="输入名称…" /></label> : <span className="kv-story-demo__rail-title">我的世界</span>}
                {filteredEntries.map((entry) => (
                  <button key={entry.id} type="button" className={entry.id === selectedEntry ? "is-active" : ""} aria-pressed={entry.id === selectedEntry} onClick={() => selectEntry(entry.id)}>
                    <FileTextIcon /><span>{entry.label}</span>
                  </button>
                ))}
                {filteredEntries.length === 0 ? <span className="kv-story-demo__no-results">没有匹配的档案</span> : null}
                <button type="button" className="kv-story-demo__new-entry" onClick={addDraftEntry} disabled={draftVisible}><PlusIcon />{draftVisible ? "草稿已建立" : "新建条目"}</button>
              </aside>
              <article className="kv-story-demo__entry" key={selectedEntryData.id} aria-live="polite">
                <p>{selectedEntryData.type} <span>已关联 3 处</span></p>
                <h2>{selectedEntryData.label}</h2>
                <div className="kv-story-demo__entry-rule" />
                <h3>摘录</h3>
                <p className="kv-story-demo__entry-copy">{selectedEntryData.note}</p>
                {entryExpanded ? <p className="kv-story-demo__entry-more">钟楼档案记录：这条线索会在第三章与雾桥下的失踪名单交汇。</p> : null}
                <div className="kv-story-demo__chips"><span>潮汐历</span><span>第一章</span><span>关键线索</span></div>
                <div className="kv-story-demo__entry-foot"><span>最后修改于今天</span><button type="button" aria-expanded={entryExpanded} onClick={() => setEntryExpanded((expanded) => !expanded)}>{entryExpanded ? "收起补充记录" : "查看补充记录"} <ArrowRightIcon /></button></div>
              </article>
            </div>
          </section>
        </div>
        <p className="kv-landing__signal"><span>✦</span> 世界不是背景。它会反过来推动故事。</p>
      </section>

      <section className="kv-landing__toolkit" id="toolkit" data-story-reveal>
        <div className="kv-landing__section-intro">
          <p className="kv-landing__eyebrow"><span />同一张创作桌</p>
          <h2>思路不该在工具之间<br />来回搬运。</h2>
          <p>从第一个人物，到最后一章，所有线索都保持彼此可见。</p>
        </div>
        <div className="kv-feature-stage">
          <div className="kv-feature-stage__tabs" role="tablist" aria-label="创作工具">
            {workspaces.map((feature, index) => (
              <button key={feature.id} id={`story-feature-tab-${feature.id}`} type="button" role="tab" aria-selected={activeWorkspace === feature.id} aria-controls="story-feature-panel" tabIndex={activeWorkspace === feature.id ? 0 : -1} className={activeWorkspace === feature.id ? "is-active" : ""} onKeyDown={(event) => handleFeatureKeyDown(event, index)} onClick={() => setActiveWorkspace(feature.id)}>
                <span>{feature.label}</span><ArrowRightIcon />
              </button>
            ))}
          </div>
          <div className="kv-feature-stage__copy" id="story-feature-panel" role="tabpanel" aria-labelledby={`story-feature-tab-${activeFeature.id}`} key={activeFeature.id}>
            <p className="kv-feature-stage__number">当前工作区 · {activeFeature.label}</p>
            <h3>{activeFeature.title}</h3>
            <p>{activeFeature.copy}</p>
            <div>{activeFeature.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
          </div>
          <div className={`kv-feature-stage__scene kv-feature-stage__scene--${activeFeature.id}`} aria-hidden="true">
            <div className="kv-feature-stage__paper kv-feature-stage__paper--one" />
            <div className="kv-feature-stage__paper kv-feature-stage__paper--two" />
            <div className="kv-feature-stage__canvas">
              {renderFeatureScene()}
            </div>
          </div>
        </div>
      </section>

      <section className="kv-landing__atlas" id="atlas" data-story-reveal>
        <div className="kv-landing__atlas-topline"><p className="kv-landing__eyebrow"><span />可漫游的地理</p><span>盐雾海岸 · 04 个地点</span></div>
        <div className="kv-landing__atlas-grid">
          <div>
            <h2>故事发生的地方，<br /><em>终于可以被抵达。</em></h2>
            <p>让地点与事件、人物和文字互相连通。每一个标记，都是通向下一段叙事的入口。</p>
            <div className="kv-landing__pin-detail" aria-live="polite"><span>当前地点</span><strong>{selectedPinData.label}</strong><small>点击地图中的标记，查看它在故事中的位置。</small></div>
          </div>
          <div className="kv-story-map" role="group" aria-label="盐雾海岸互动地图">
            <div className="kv-story-map__contour kv-story-map__contour--one" /><div className="kv-story-map__contour kv-story-map__contour--two" /><div className="kv-story-map__river" />
            {mapPins.map((pin) => <button key={pin.id} type="button" className={pin.id === selectedPin ? "is-selected" : ""} aria-pressed={pin.id === selectedPin} style={{ left: pin.x, top: pin.y }} onClick={() => setSelectedPin(pin.id)}><span /><b>{pin.label}</b></button>)}
            <div className="kv-story-map__legend"><GlobeIcon />盐雾海岸图 · 仅供创作</div>
          </div>
        </div>
      </section>

      <section className="kv-landing__projects" id="projects" data-story-reveal>
        <div className="kv-landing__projects-heading"><div><p className="kv-landing__eyebrow"><span />你的书架</p><h2>正在生长的故事</h2></div><Link href="/projects">查看全部 <ArrowRightIcon /></Link></div>
        <p className="kv-landing__projects-count">{projectCountLabel}</p>
        {projects.length ? <div className="kv-landing__project-list">{projects.map((project, index) => <Link href={`/projects/${project.id}`} className="kv-landing__project" key={project.id}><span>0{index + 1}</span><div><h3>{project.name}</h3><p>{project.description || "还没有写下项目简介。"}</p></div><small>{project.genre || "未分类"}<br />{formatRecentDate(project.modifiedAt)} 更新</small><b>雪花步骤 {project.stage}/7</b><ArrowRightIcon /></Link>)}</div> : <div className="kv-landing__empty-projects"><p>书架还是空的。</p><span>从一段模糊的念头开始，也足够。</span><a href="#new-project">现在创建 <ArrowRightIcon /></a></div>}
      </section>

      <section className="kv-landing__composer" id="new-project" data-story-reveal>
        <div className="kv-landing__composer-copy"><p className="kv-landing__eyebrow"><span />从这里起笔</p><h2>给下一个世界<br />留一盏灯。</h2><p>名称、题材和一句设定就够了。其余的部分，可以在写作里慢慢长出来。</p></div>
        <div className="kv-landing__composer-card">
          <button type="button" className="kv-landing__composer-toggle" aria-expanded={composerOpen} onClick={() => setComposerOpen((open) => !open)}>{composerOpen ? <><Cross1Icon />收起创建面板</> : <><PlusIcon />开始一部新作品</>}<ArrowRightIcon /></button>
          {composerOpen ? <form action={createProjectAction} className="kv-landing__project-form"><label>作品名称<input autoFocus name="name" placeholder="例如：潮汐退去以后" /></label><label>题材<input name="genre" placeholder="悬疑 / 奇幻 / 都市" /></label><label>一句设定<textarea name="description" rows={3} placeholder="先把最想写的那个画面留在这里。" /></label><button type="submit">创建并进入工作台 <ArrowRightIcon /></button></form> : <p>项目创建后会直接带你进入专属工作台。</p>}
        </div>
      </section>
      <footer className="kv-landing__footer"><span>KAMI/NOVAL</span><span>为正在写长故事的人而做</span><a href="#story-hero-title">回到开头 ↑</a></footer>
    </main>
  );
}

function ArchiveScene() { return <><div className="kv-mini-archive__head"><span>世界档案</span><i>＋</i></div><div className="kv-mini-archive__row is-current"><span>◆</span><b>雾港码头</b><small>地点</small></div><div className="kv-mini-archive__row"><span>◇</span><b>守钟人</b><small>角色</small></div><div className="kv-mini-archive__row"><span>◇</span><b>潮汐历</b><small>设定</small></div><div className="kv-mini-archive__note"><span>地点笔记</span><strong>所有离港的船，都要在钟塔下留下一个名字。</strong></div></> }
function MiniMap() { return <><div className="kv-mini-map__moon" /><div className="kv-mini-map__coast" /><div className="kv-mini-map__route" /><i className="kv-mini-map__pin kv-mini-map__pin--a">雾港</i><i className="kv-mini-map__pin kv-mini-map__pin--b">钟塔</i><i className="kv-mini-map__pin kv-mini-map__pin--c">旧市集</i><span className="kv-mini-map__caption">盐雾海岸</span></> }
function RelationshipScene() { return <><div className="kv-mini-weave__line kv-mini-weave__line--a" /><div className="kv-mini-weave__line kv-mini-weave__line--b" /><div className="kv-mini-weave__line kv-mini-weave__line--c" /><div className="kv-mini-weave__node kv-mini-weave__node--a"><b>周明远</b><span>守钟人</span></div><div className="kv-mini-weave__node kv-mini-weave__node--b"><b>岑遥</b><span>档案员</span></div><div className="kv-mini-weave__node kv-mini-weave__node--c"><b>潮汐会</b><span>组织</span></div><small className="kv-mini-weave__note">未兑现的约定</small></> }
function SnowflakeScene() { return <div className="kv-mini-snowflake"><div className="kv-mini-snowflake__steps"><span className="is-done">核心</span><span className="is-done">冲突</span><span className="is-current">人物</span><span>场景</span><span>章节</span></div><p>Step 03 · 主要人物</p><h4>守钟人为什么不能离开雾港？</h4><div className="kv-mini-snowflake__answer">每修好一座钟，他就会失去一段关于妹妹的记忆。</div><small>结构完整度 42%</small></div> }
function DraftScene() { return <div className="kv-mini-draft"><header><span>第一章 · 退潮</span><small>812 字</small></header><p>凌晨三点十七分，雾港所有的钟同时停了。</p><p>周明远站在码头尽头，看见一张本不该出现的旧船票，被海水推上最后一级石阶。</p><p className="kv-mini-draft__cursor">票背写着他的名字。</p><aside><span>上下文</span><b>雾港码头</b><small>已引用 3 条设定</small></aside></div> }
