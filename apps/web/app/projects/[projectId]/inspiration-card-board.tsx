"use client";

import {
  DragHandleDots2Icon,
  MagnifyingGlassIcon,
  MixerHorizontalIcon,
  PinTopIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { TagsInputNoEdit } from "@/components/ui/tags-input-no-edit";

import { NavigationContextLink, WorkspaceItemContextLink } from "./workspace-item-context-link";

type InspirationKind = "scene" | "line" | "dialogue" | "idea";
type SortMode = "manual" | "recent" | "pinned";

interface InspirationEntry {
  body: string;
  href: string;
  id: string;
  kind?: "note";
  meta: string;
  projectId: string;
  tags?: string[];
  title: string;
}

type InspirationBoardEntry = InspirationEntry & {
  inspirationKind: InspirationKind;
};

const kindCopy: Record<InspirationKind, string> = {
  dialogue: "对白",
  idea: "设想",
  line: "句子",
  scene: "画面",
};

const kindOrder: InspirationKind[] = ["scene", "line", "dialogue", "idea"];

function kindFromTags(tags?: string[]) {
  return kindOrder.find((kind) => tags?.includes(kindCopy[kind]));
}

function detectKind(entry: InspirationEntry): InspirationKind {
  const taggedKind = kindFromTags(entry.tags);
  if (taggedKind) return taggedKind;

  const content = `${entry.title}\n${entry.body}`;

  if (/[“”「」『』]|\b(?:他说|她说|问道|答道)\b/u.test(content)) return "dialogue";
  if (/(?:如果|也许|设想|可能|要不要|能否)/u.test(content)) return "idea";
  if (entry.body.trim().length <= 58) return "line";
  return "scene";
}

function preview(value: string) {
  const normalized = value.replace(/\s+/gu, " ").trim();
  if (!normalized) return "写下一点还未命名的念头。";
  return normalized.length > 132 ? `${normalized.slice(0, 129)}…` : normalized;
}

function tagsFor(entry: InspirationEntry, kind: InspirationKind) {
  const tags = [kindCopy[kind], ...(entry.tags ?? []).filter((tag) => !kindFromTags([tag]))];
  const source = `${entry.title} ${entry.body}`;
  const keywords = ["雨", "夜", "钟", "雾", "信", "时间", "记忆", "旧城"];

  for (const keyword of keywords) {
    if (source.includes(keyword) && !tags.includes(keyword)) tags.push(keyword);
    if (tags.length === 4) break;
  }

  return tags;
}

function orderedIds(entries: InspirationEntry[], persistedOrder: string[]) {
  const available = new Set(entries.map((entry) => entry.id));
  const retained = persistedOrder.filter((id) => available.has(id));
  const appended = entries.map((entry) => entry.id).filter((id) => !retained.includes(id));
  return [...retained, ...appended];
}

export function InspirationCardBoard({ entries, projectId }: { entries: InspirationEntry[]; projectId: string }) {
  const [activeKind, setActiveKind] = useState<InspirationKind | "all">("all");
  const [deleteTarget, setDeleteTarget] = useState<InspirationBoardEntry | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftBody, setDraftBody] = useState("");
  const [draftKind, setDraftKind] = useState<InspirationKind>("line");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<InspirationBoardEntry | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("manual");
  const router = useRouter();
  const storageKey = `kaminoval:inspiration-board:${projectId}`;
  const entriesWithKind = useMemo<InspirationBoardEntry[]>(
    () => entries.map((entry) => ({ ...entry, inspirationKind: detectKind(entry) })),
    [entries],
  );

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored) as { order?: string[]; pinnedIds?: string[]; sortMode?: SortMode };
      if (Array.isArray(parsed.order)) setOrder(parsed.order);
      if (Array.isArray(parsed.pinnedIds)) setPinnedIds(parsed.pinnedIds);
      if (parsed.sortMode === "manual" || parsed.sortMode === "recent" || parsed.sortMode === "pinned") {
        setSortMode(parsed.sortMode);
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }, [storageKey]);

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify({ order, pinnedIds, sortMode }));
  }, [order, pinnedIds, sortMode, storageKey]);

  const visibleEntries = useMemo(() => {
    const entryById = new Map(entriesWithKind.map((entry) => [entry.id, entry]));
    const manuallyOrdered = orderedIds(entriesWithKind, order)
      .map((id) => entryById.get(id))
      .filter((entry): entry is (typeof entriesWithKind)[number] => Boolean(entry));
    const needle = query.trim().toLocaleLowerCase();
    const filtered = manuallyOrdered.filter((entry) => {
      const matchesKind = activeKind === "all" || entry.inspirationKind === activeKind;
      const matchesQuery = !needle || `${entry.title}\n${entry.body}`.toLocaleLowerCase().includes(needle);
      return matchesKind && matchesQuery;
    });

    if (sortMode === "recent") return [...filtered].reverse();
    if (sortMode === "pinned") {
      return [...filtered].sort((left, right) => Number(pinnedIds.includes(right.id)) - Number(pinnedIds.includes(left.id)));
    }
    return filtered;
  }, [activeKind, entriesWithKind, order, pinnedIds, query, sortMode]);

  const countFor = (kind: InspirationKind | "all") =>
    kind === "all" ? entriesWithKind.length : entriesWithKind.filter((entry) => entry.inspirationKind === kind).length;

  function togglePinned(id: string) {
    setPinnedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function moveCard(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    const current = orderedIds(entriesWithKind, order);
    const sourceIndex = current.indexOf(sourceId);
    const targetIndex = current.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const next = [...current];
    next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, sourceId);
    setOrder(next);
    setSortMode("manual");
  }

  function openCard(entry: InspirationBoardEntry) {
    setEditError(null);
    setDraftBody(entry.body);
    setDraftKind(entry.inspirationKind);
    setDraftTitle(entry.title);
    setDraftTags(entry.tags ?? []);
    setSelectedEntry(entry);
  }

  function openNewCard() {
    setEditError(null);
    setDraftBody("");
    setDraftKind("line");
    setDraftTitle("");
    setDraftTags([]);
    setSelectedEntry({ body: "", href: "", id: "new", inspirationKind: "line", meta: "刚刚", projectId, title: "" });
  }

  async function saveCard() {
    if (!selectedEntry) return;

    const title = draftTitle.trim();
    const body = draftBody.trim();
    const tags = [
      kindCopy[draftKind],
      ...Array.from(new Set(draftTags.map((tag) => tag.trim()).filter((tag) => tag && !kindFromTags([tag])))),
    ];
    if (!title) {
      setEditError("请填写灵感标题。");
      return;
    }

    try {
      setSaving(true);
      setEditError(null);
      const endpoint = selectedEntry.kind
        ? `/api/projects/${encodeURIComponent(selectedEntry.projectId)}/workspace-items/${encodeURIComponent(selectedEntry.id)}`
        : `/api/projects/${encodeURIComponent(selectedEntry.projectId)}/workspace-items`;
      const response = await fetch(endpoint, {
        body: JSON.stringify(selectedEntry.kind ? { body, tags, title } : { body, kind: "note", tags, title }),
        headers: { "Content-Type": "application/json" },
        method: selectedEntry.kind ? "PATCH" : "POST",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "保存灵感失败。");

      setSelectedEntry(null);
      router.refresh();
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "保存灵感失败。");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCard() {
    if (!deleteTarget?.kind) {
      setDeleteTarget(null);
      return;
    }

    try {
      setSaving(true);
      setEditError(null);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(deleteTarget.projectId)}/workspace-items/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "删除灵感失败。");

      setDeleteTarget(null);
      setSelectedEntry(null);
      router.refresh();
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "删除灵感失败。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="kv-inspiration-board" aria-label="灵感卡片">
      <div className="kv-inspiration-board__toolbar">
        <div className="kv-inspiration-board__filters" role="group" aria-label="灵感类型筛选">
          <button type="button" className={activeKind === "all" ? "is-active" : ""} onClick={() => setActiveKind("all")}>
            全部 <span>{countFor("all")}</span>
          </button>
          {kindOrder.map((kind) => (
            <button
              key={kind}
              type="button"
              data-kind={kind}
              className={activeKind === kind ? "is-active" : ""}
              onClick={() => setActiveKind(kind)}
            >
              {kindCopy[kind]} <span>{countFor(kind)}</span>
            </button>
          ))}
        </div>
        <div className="kv-inspiration-board__search-controls">
          <button type="button" className="kv-inspiration-board__add" onClick={openNewCard}>＋ 新增灵感</button>
          <label className="kv-inspiration-board__search">
            <MagnifyingGlassIcon aria-hidden="true" />
            <span className="sr-only">检索灵感</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索灵感关键词、片段或标签"
            />
          </label>
          <div className="kv-inspiration-board__filter-menu">
            <button
              type="button"
              className="kv-inspiration-board__tool-button"
              aria-expanded={filterOpen}
              aria-label="筛选与排序"
              onClick={() => setFilterOpen((open) => !open)}
            >
              <MixerHorizontalIcon aria-hidden="true" />
            </button>
            {filterOpen ? (
              <div className="kv-inspiration-board__sort-popover" role="menu">
                <span>排列方式</span>
                {(["manual", "recent", "pinned"] as SortMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={sortMode === mode ? "is-selected" : ""}
                    onClick={() => {
                      setSortMode(mode);
                      setFilterOpen(false);
                    }}
                  >
                    {mode === "manual" ? "手动拖拽排序" : mode === "recent" ? "按最近记录" : "置顶优先"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {visibleEntries.length ? (
        <div className="kv-inspiration-board__grid" aria-label="可拖拽灵感卡片">
          {visibleEntries.map((entry) => {
            const pinned = pinnedIds.includes(entry.id);
            const card = (
              <>
                <div className="kv-inspiration-card__topline">
                  <span>{kindCopy[entry.inspirationKind]}</span>
                </div>
                <strong>{entry.title}</strong>
                <p>{preview(entry.body)}</p>
                <div className="kv-inspiration-card__tags" aria-label="灵感标签">
                  {tagsFor(entry, entry.inspirationKind).map((tag) => <span key={tag}>{tag}</span>)}
                </div>
                <small>{entry.meta}</small>
              </>
            );

            return (
              <article
                key={entry.id}
                className={`kv-inspiration-card kv-inspiration-card--${entry.inspirationKind}${draggingId === entry.id ? " is-dragging" : ""}${pinned ? " is-pinned" : ""}`}
                draggable
                role="button"
                tabIndex={0}
                aria-label={`打开灵感：${entry.title}`}
                onClickCapture={(event) => {
                  if ((event.target as HTMLElement).closest(".kv-inspiration-card__actions")) return;
                  event.preventDefault();
                  openCard(entry);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openCard(entry);
                  }
                }}
                onDragEnd={() => setDraggingId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", entry.id);
                  setDraggingId(entry.id);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  moveCard(event.dataTransfer.getData("text/plain") || draggingId || "", entry.id);
                  setDraggingId(null);
                }}
              >
                <div className="kv-inspiration-card__actions">
                  <span className="kv-inspiration-card__drag-handle" title="拖拽调整顺序" aria-label="拖拽调整顺序">
                    <DragHandleDots2Icon aria-hidden="true" />
                  </span>
                  <button
                    type="button"
                    className={pinned ? "is-active" : ""}
                    aria-label={pinned ? "取消置顶" : "置顶灵感"}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      togglePinned(entry.id);
                    }}
                  >
                    <PinTopIcon aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="kv-inspiration-card__delete"
                    aria-label={`删除灵感：${entry.title}`}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setDeleteTarget(entry);
                    }}
                  >
                    <TrashIcon aria-hidden="true" />
                  </button>
                </div>
                {entry.kind ? (
                  <WorkspaceItemContextLink
                    className="kv-inspiration-card__link"
                    href={entry.href}
                    itemId={entry.id}
                    kind="note"
                    label={entry.title}
                    marker="记"
                    projectId={entry.projectId}
                  >
                    {card}
                  </WorkspaceItemContextLink>
                ) : (
                  <NavigationContextLink className="kv-inspiration-card__link" href={entry.href} label={entry.title}>
                    {card}
                  </NavigationContextLink>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="kv-inspiration-board__empty" role="status">
          没有符合条件的灵感，换一个关键词或筛选条件试试。
        </div>
      )}

      {selectedEntry ? (
        <div className="kv-inspiration-dialog" role="presentation">
          <section
            className="kv-inspiration-dialog__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspiration-dialog-title"
          >
            <div className="kv-inspiration-dialog__heading">
              <div>
                <span>{kindCopy[draftKind]}灵感</span>
                <h2 id="inspiration-dialog-title">{selectedEntry.kind ? "编辑灵感卡片" : "新建灵感卡片"}</h2>
              </div>
              <button type="button" aria-label="关闭" onClick={() => setSelectedEntry(null)} disabled={saving}>×</button>
            </div>
            <label>
              <span>标题</span>
              <input value={draftTitle} maxLength={120} onChange={(event) => setDraftTitle(event.target.value)} />
            </label>
            <label>
              <span>内容</span>
              <textarea value={draftBody} rows={8} maxLength={200000} onChange={(event) => setDraftBody(event.target.value)} />
            </label>
            <fieldset className="kv-inspiration-dialog__kind-picker">
              <legend>灵感分类</legend>
              <div>
                {kindOrder.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    data-kind={kind}
                    className={draftKind === kind ? "is-selected" : ""}
                    aria-pressed={draftKind === kind}
                    onClick={() => setDraftKind(kind)}
                    disabled={saving}
                  >
                    {kindCopy[kind]}
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              <span>补充标签</span>
              <TagsInputNoEdit tags={draftTags} onChange={setDraftTags} disabled={saving} />
            </label>
            <div className="kv-inspiration-dialog__footer">
              <span>{selectedEntry.kind ? "保存后将更新项目中的灵感笔记。" : "保存后将作为项目灵感笔记收录。"}</span>
              <div>
                <button type="button" onClick={() => setSelectedEntry(null)} disabled={saving}>取消</button>
                <button type="button" className="is-primary" onClick={() => void saveCard()} disabled={saving}>{saving ? "保存中…" : selectedEntry.kind ? "保存修改" : "收录灵感"}</button>
              </div>
            </div>
            {editError ? <p className="kv-inspiration-dialog__error" role="alert">{editError}</p> : null}
          </section>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="kv-inspiration-dialog" role="presentation">
          <section className="kv-inspiration-dialog__panel kv-inspiration-dialog__panel--confirm" role="dialog" aria-modal="true" aria-labelledby="inspiration-delete-title">
            <div className="kv-inspiration-dialog__heading">
              <div>
                <span>删除灵感</span>
                <h2 id="inspiration-delete-title">移入废纸篓？</h2>
              </div>
              <button type="button" aria-label="关闭" onClick={() => setDeleteTarget(null)} disabled={saving}>×</button>
            </div>
            <p>“{deleteTarget.title}”将移入废纸篓，之后可在废纸篓中恢复或永久删除。</p>
            <div className="kv-inspiration-dialog__footer">
              <span />
              <div>
                <button type="button" onClick={() => setDeleteTarget(null)} disabled={saving}>取消</button>
                <button type="button" className="is-danger" onClick={() => void deleteCard()} disabled={saving}>{saving ? "处理中…" : "移入废纸篓"}</button>
              </div>
            </div>
            {editError ? <p className="kv-inspiration-dialog__error" role="alert">{editError}</p> : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}
