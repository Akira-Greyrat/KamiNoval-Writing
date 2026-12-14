"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { DEFAULT_RESEARCH_MARKDOWN, DEFAULT_RESEARCH_TITLE } from "../../../lib/research-template";

interface ResearchWorkspaceItem {
  body: string;
  id: string;
  modifiedAt: string;
  title: string;
}

interface ResearchSection {
  body: string[];
  heading: string;
  items: string[];
}

function markdownText(value: string) {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(`{1,3}|\*{1,3}|_{1,3}|~~)/g, "")
    .trim();
}

function coverFor(title: string) {
  return title.includes("跳笔")
    ? "/research-illustrations/jump-cut.png"
    : "/research-illustrations/narrative-rhythm.png";
}

function researchVisualKind(title: string) {
  return title.includes("跳笔") ? "jump-cut" : title.includes("节奏") ? "rhythm" : "notebook";
}

function parseResearchSections(body: string) {
  const knownHeadings = new Set([
    "核心命题", "三维检查", "写作应用", "章节自检", "可用于生成提示", "两种常用方式", "适用场景", "使用原则", "练习方法",
    "节奏设计的层次", "段落级调速", "从章节到全书", "常见误区", "一章的复盘流程", "如何判断是否该跳",
    "从阅读到写作的操作步骤", "跳笔失效的信号", "常见失误与修复", "练习变体", "编辑注解",
  ]);
  const sections: ResearchSection[] = [];
  let current: ResearchSection | null = null;

  for (const rawLine of body.split("\n")) {
    const line = rawLine.trim();
    if (!line || /^---+$/.test(line) || line.startsWith("研究笔记｜")) continue;

    const markdownHeading = line.match(/^#{1,6}\s+(.+)$/)?.[1];
    const content = markdownText(markdownHeading ?? line);
    if (markdownHeading || knownHeadings.has(content)) {
      current = { body: [], heading: content, items: [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { body: [], heading: "研究摘要", items: [] };
      sections.push(current);
    }
    if (/^(?:[-*+•]|\d+[.、])\s*/.test(line)) {
      current.items.push(markdownText(line.replace(/^(?:[-*+•]|\d+[.、])\s*/, "")));
    } else {
      current.body.push(content);
    }
  }
  return sections;
}

function ResearchVisual({ title }: { title: string }) {
  const kind = researchVisualKind(title);
  const cover = coverFor(title);
  if (kind === "rhythm") {
    return <figure className="kv-research-visual kv-research-visual--rhythm" aria-label="叙事节奏图解">
      <figcaption>阅读导图 · 让速度、密度与起伏共同服务情绪</figcaption>
      <img className="kv-research-visual__cover" src={cover} alt="叙事节奏研究插图" />
      <div className="kv-research-visual__intro"><strong>先确定读者此刻应当怎样呼吸，再选择句子与段落的速度。</strong><span>节奏不是快慢的单选题，而是压力、转折与回响组成的阅读路径。</span></div>
      <div className="kv-research-flow" aria-label="叙事节奏流程">
        <article><span>01 · 蓄压</span><strong>放慢并聚焦</strong><p>延迟行动，留下环境、犹豫与重复动作。</p></article><i aria-hidden="true">→</i>
        <article><span>02 · 转折</span><strong>缩短并推进</strong><p>短句、动词前置；每句只完成一个动作。</p></article><i aria-hidden="true">→</i>
        <article><span>03 · 余韵</span><strong>留白并落地</strong><p>减少解释，让一个感官细节承接后果。</p></article>
      </div>
      <div className="kv-research-rhythm-meter"><div><span>句长</span><b className="kv-research-rhythm-meter__line--wide" /></div><div><span>冲突</span><b className="kv-research-rhythm-meter__line--peak" /></div><div><span>留白</span><b className="kv-research-rhythm-meter__line--soft" /></div></div>
      <p className="kv-research-visual__note">写作时可先标出“压力峰值”，再倒推前后的蓄压和回响，而不是全章维持同一种速度。</p>
    </figure>;
  }
  if (kind === "jump-cut") {
    return <figure className="kv-research-visual kv-research-visual--jump-cut" aria-label="跳笔图解">
      <figcaption>阅读导图 · 用一个钩子跨越时空，让读者完成补全</figcaption>
      <img className="kv-research-visual__cover" src={cover} alt="跳笔技法研究插图" />
      <div className="kv-research-visual__intro"><strong>跳过读者已经能推断的部分，把力量留给两个最有张力的画面。</strong><span>省略的是过程，不是理解场景所必需的信息。</span></div>
      <div className="kv-research-jump-cut"><article><span>01 · 起笔</span><strong>建立具体画面</strong><p>先给读者可见、可听、可触的落点。</p></article><article><span>02 · 钩子</span><strong>保留一枚意象</strong><p>物件、动作、词语或情绪互相呼应。</p></article><article><span>03 · 跳切</span><strong>直接抵达另一幕</strong><p>删去可推断的过渡，让空白发生作用。</p></article><article><span>04 · 落地</span><strong>补一处感官细节</strong><p>让新场景重新获得重量与方向。</p></article></div>
      <div className="kv-research-visual__example"><span>雨夜站台 · 伞尖落水</span><i aria-hidden="true">⋯</i><span>多年后 · 信纸被水洇开</span></div>
      <p className="kv-research-visual__note">检查方法：拿掉中间过程后，读者仍能说出人物关系或情绪如何变化，跳切才真正成立。</p>
    </figure>;
  }
  return <figure className="kv-research-visual kv-research-visual--notebook" aria-label="研究资料卡片"><figcaption>资料阅读卡 · 事实、线索与创作用途</figcaption><img className="kv-research-visual__cover" src={cover} alt="研究资料默认头图" /></figure>;
}

function ResearchMarkdownContent({ body }: { body: string }) {
  const sections = parseResearchSections(body);
  return <div className="kv-research-document__sections">
    {sections.map((section, index) => <section key={`${section.heading}-${index}`} className={`kv-research-document__section${section.heading === "核心命题" || section.heading === "可用于生成提示" ? " kv-research-document__section--wide" : ""}`}>
      <h4>{section.heading}</h4>
      {section.body.map((paragraph, paragraphIndex) => <p key={`${paragraph}-${paragraphIndex}`}>{paragraph}</p>)}
      {section.items.length ? <ol>{section.items.map((entry, itemIndex) => <li key={`${entry}-${itemIndex}`}>{entry}</li>)}</ol> : null}
    </section>)}
  </div>;
}

export function ResearchWorkspace({ item, projectId, initialEditing = false }: { item?: ResearchWorkspaceItem | null; projectId: string; initialEditing?: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState(item?.body ?? DEFAULT_RESEARCH_MARKDOWN);
  const [editing, setEditing] = useState(initialEditing);
  const [busy, setBusy] = useState<"create" | "delete" | "save" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setBody(item?.body ?? DEFAULT_RESEARCH_MARKDOWN);
    setEditing(initialEditing);
    setMessage(null);
  }, [initialEditing, item?.body, item?.id, item?.title]);

  const changed = Boolean(item && body !== item.body);

  async function createResearch() {
    try {
      setBusy("create"); setMessage(null);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/workspace-items`, { body: JSON.stringify({ body: DEFAULT_RESEARCH_MARKDOWN, kind: "research", title: DEFAULT_RESEARCH_TITLE }), headers: { "Content-Type": "application/json" }, method: "POST" });
      const payload = (await response.json().catch(() => null)) as { error?: string; id?: string } | null;
      if (!response.ok || !payload?.id) throw new Error(payload?.error ?? "新建资料失败。");
      router.push(`/projects/${encodeURIComponent(projectId)}/research?item=${encodeURIComponent(payload.id)}&edit=1`);
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "新建资料失败。"); } finally { setBusy(null); }
  }

  async function saveResearch() {
    if (!item) return;
    try {
      setBusy("save"); setMessage(null);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(item.id)}`, { body: JSON.stringify({ body, title: item.title || DEFAULT_RESEARCH_TITLE }), headers: { "Content-Type": "application/json" }, method: "PATCH" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "保存资料失败。");
      setEditing(false); setMessage("已保存");
      router.replace(`/projects/${encodeURIComponent(projectId)}/research?item=${encodeURIComponent(item.id)}`);
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存资料失败。"); } finally { setBusy(null); }
  }

  async function deleteResearch() {
    if (!item || !window.confirm(`删除“${item.title}”？资料会移入废纸篓。`)) return;
    try {
      setBusy("delete");
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/workspace-items/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        remainingInSourceCollection?: number;
      } | null;
      if (!response.ok) throw new Error(payload?.error ?? "删除资料失败。");
      // A collection with no readable research pages should close back to the
      // project overview rather than leave an empty document tab selected.
      const destination = payload?.remainingInSourceCollection === 0
        ? `/projects/${encodeURIComponent(projectId)}`
        : `/projects/${encodeURIComponent(projectId)}/research`;
      router.replace(destination); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "删除资料失败。"); } finally { setBusy(null); }
  }

  if (!item) return <section className="kv-research-empty" aria-label="研究资料库"><p>还没有可阅读的研究资料。</p><button type="button" onClick={() => void createResearch()} disabled={busy !== null}>{busy === "create" ? "正在新建..." : "新增资料"}</button>{message ? <p role="status">{message}</p> : null}</section>;

  return <section className="kv-research-reader" aria-label="研究资料阅读">
    <ResearchVisual title={item.title} />
    <div className="kv-research-reader__content">
      {editing ? (
        <label className="kv-research-reader__markdown">
          <span>Markdown 正文</span>
          <textarea value={body} onChange={(event) => setBody(event.target.value)} spellCheck={false} placeholder={DEFAULT_RESEARCH_MARKDOWN} />
        </label>
      ) : <ResearchMarkdownContent body={body} />}
      <footer className="kv-research-reader__footer">
        <span role="status">{message ?? (editing && changed ? "有未保存的修改" : "")}</span>
        <div>
          {editing ? <button type="button" onClick={() => { setBody(item.body); setEditing(false); }} disabled={busy !== null}>取消</button> : <button type="button" onClick={() => setEditing(true)} disabled={busy !== null}>编辑 Markdown</button>}
          {editing ? <button type="button" className="kv-research-reader__save" onClick={() => void saveResearch()} disabled={busy !== null || !changed}>{busy === "save" ? "保存中..." : "保存并完成"}</button> : null}
          <button type="button" className="kv-research-reader__delete" onClick={() => void deleteResearch()} disabled={busy !== null}>删除</button>
        </div>
      </footer>
    </div>
  </section>;
}
