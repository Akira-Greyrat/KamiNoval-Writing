"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type {
  MarketCategory,
  marketSummary,
} from "../../../../lib/market-storage";

type MarketEntry = ReturnType<typeof marketSummary>;
type MarketResult = { items: MarketEntry[] };

const categories: Array<{
  id: "all" | MarketCategory;
  label: string;
  mark: string;
  note: string;
}> = [
  { id: "all", label: "全部", mark: "✦", note: "查看本机所有资源" },
  { id: "character", label: "角色", mark: "角", note: "人物动机、关系与弧光" },
  { id: "location", label: "地点", mark: "地", note: "可行走、可感知的场景" },
  {
    id: "writing-style",
    label: "文风",
    mark: "文",
    note: "叙述节奏与语言质地",
  },
  {
    id: "worldbuilding",
    label: "世界观",
    mark: "世",
    note: "规则、制度与传说",
  },
];

const categoryLabel: Record<MarketCategory, string> = {
  character: "角色",
  location: "地点",
  "writing-style": "文风",
  worldbuilding: "世界观",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function safeDownloadFileName(title: string) {
  return `${
    title
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .slice(0, 80) || "本地资源"
  }.json`;
}

function responseError(payload: unknown, fallback: string) {
  return typeof (payload as { error?: unknown } | null)?.error === "string"
    ? (payload as { error: string }).error
    : fallback;
}

export function MarketClient({ projectId }: { projectId: string }) {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [activeCategory, setActiveCategory] = useState<"all" | MarketCategory>(
    "all",
  );
  const [entries, setEntries] = useState<MarketEntry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadCategory, setUploadCategory] =
    useState<MarketCategory>("character");
  const [uploadFileName, setUploadFileName] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"latest" | "popular">("latest");
  const [mineOnly, setMineOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  async function loadEntries() {
    setState("loading");
    try {
      const params = new URLSearchParams({ sort });
      if (activeCategory !== "all") params.set("category", activeCategory);
      if (query.trim()) params.set("q", query.trim());
      const response = await fetch(`/api/market?${params}`, {
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as {
        data?: MarketResult;
        error?: string;
      } | null;
      if (!response.ok || !payload?.data)
        throw new Error(responseError(payload, "本地资源库暂时无法加载。"));
      setEntries(Array.isArray(payload.data.items) ? payload.data.items : []);
      setState("ready");
    } catch (error) {
      setState("error");
      setNotice(
        error instanceof Error ? error.message : "本地资源库暂时无法加载。",
      );
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void loadEntries(), query ? 280 : 0);
    return () => window.clearTimeout(timer);
  }, [activeCategory, query, sort]);

  const visibleEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          (!mineOnly || entry.isMine) && (!favoritesOnly || entry.isFavorited),
      ),
    [entries, favoritesOnly, mineOnly],
  );

  async function downloadEntry(entry: MarketEntry) {
    try {
      const response = await fetch(
        `/api/market/${encodeURIComponent(entry.id)}/download`,
        { cache: "no-store" },
      );
      const result = (await response.json().catch(() => null)) as {
        data?: {
          entry?: { category: MarketCategory; payload: unknown; title: string };
        };
        error?: string;
      } | null;
      const resource = result?.data?.entry;
      if (!response.ok || !resource)
        throw new Error(responseError(result, "下载失败，请稍后再试。"));
      const blob = new Blob(
        [
          JSON.stringify(
            {
              schema: "kaminoval.market-resource.v1",
              category: resource.category,
              market: { id: entry.id, createdAt: entry.createdAt },
              payload: resource.payload,
              summary: entry.summary,
              tags: entry.tags,
              title: resource.title,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const fileName = safeDownloadFileName(entry.title);
      if (window.kamiDesktop) {
        const targetPath = await window.kamiDesktop.pickProjectExportTarget({
          defaultPath: fileName,
          title: "保存资源",
        });
        if (targetPath === null) return;
        const saved = await window.kamiDesktop.saveProjectExportFile({
          blob,
          fileName,
          projectId,
          targetPath: targetPath || undefined,
        });
        setNotice(`已保存「${entry.title}」到：${saved.filePath}。`);
      } else {
        downloadBlob(blob, fileName);
        setNotice(`已下载「${entry.title}」。`);
      }
      setEntries((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, downloads: item.downloads + 1 }
            : item,
        ),
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "下载失败，请稍后再试。",
      );
    }
  }

  async function favoriteEntry(entry: MarketEntry) {
    const targetValue = !entry.isFavorited;
    setEntries((current) =>
      current.map((item) =>
        item.id === entry.id ? { ...item, isFavorited: targetValue } : item,
      ),
    );
    try {
      const response = await fetch(
        `/api/market/${encodeURIComponent(entry.id)}/favorite`,
        { method: targetValue ? "POST" : "DELETE" },
      );
      const result = (await response.json().catch(() => null)) as {
        data?: { entry?: MarketEntry };
        error?: string;
      } | null;
      if (!response.ok || !result?.data?.entry)
        throw new Error(responseError(result, "收藏操作失败。"));
      setEntries((current) =>
        current.map((item) =>
          item.id === entry.id ? result.data!.entry! : item,
        ),
      );
    } catch (error) {
      setEntries((current) =>
        current.map((item) => (item.id === entry.id ? entry : item)),
      );
      setNotice(error instanceof Error ? error.message : "收藏操作失败。");
    }
  }

  async function deleteEntry(entry: MarketEntry) {
    if (!window.confirm(`确定删除「${entry.title}」吗？删除后不可恢复。`))
      return;
    try {
      const response = await fetch(
        `/api/market/${encodeURIComponent(entry.id)}`,
        { method: "DELETE" },
      );
      const result = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok)
        throw new Error(responseError(result, "删除失败，请稍后再试。"));
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      setNotice(`已删除「${entry.title}」。`);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "删除失败，请稍后再试。",
      );
    }
  }

  async function submitUpload(formData: FormData) {
    const file = formData.get("resource");
    if (!(file instanceof File) || !file.size) {
      setNotice("请选择一个 JSON 资源文件。");
      return;
    }
    if (file.size > 1024 * 1024) {
      setNotice("资源文件不能超过 1 MB。");
      return;
    }
    let payload: unknown;
    try {
      const parsed = JSON.parse(await file.text());
      payload =
        parsed?.schema === "kaminoval.market-resource.v1"
          ? parsed.payload
          : parsed;
    } catch {
      setNotice("导入文件必须是有效 JSON。");
      return;
    }
    setUploading(true);
    try {
      const response = await fetch("/api/market", {
        body: JSON.stringify({
          category: uploadCategory,
          payload,
          summary: String(formData.get("summary") ?? ""),
          tags: String(formData.get("tags") ?? "")
            .split(/[，,]/u)
            .map((item) => item.trim())
            .filter(Boolean),
          title: String(formData.get("title") ?? ""),
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const result = (await response.json().catch(() => null)) as {
        data?: { entry?: MarketEntry };
        error?: string;
      } | null;
      if (!response.ok || !result?.data?.entry)
        throw new Error(responseError(result, "导入失败，请检查资源内容。"));
      setEntries((current) => [result.data!.entry!, ...current]);
      setUploadOpen(false);
      setUploadFileName("");
      setNotice(`「${result.data.entry.title}」已保存到本地资源库。`);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "导入失败，请稍后再试。",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="kv-market">
      <header className="kv-market__hero">
        <div>
          <span className="kv-market__eyebrow">本地资源库</span>
          <h2>
            让一个好设定，<em>继续生长</em>
          </h2>
          <p>在项目之间复用角色、地点、文风和世界观。导入文件仅保存在本机。</p>
        </div>
        <div className="kv-market__hero-actions">
          <button
            type="button"
            className="kv-market__upload-trigger kv-desktop-action-fill kv-desktop-action-fill--light"
            onClick={() => setUploadOpen(true)}
          >
            <span aria-hidden="true">＋</span> 导入资源
          </button>
        </div>
      </header>

      <section className="kv-market__toolbar" aria-label="本地资源库筛选">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索资源、标签或故事灵感"
          aria-label="搜索资源"
        />
        <div className="kv-market__filter-group">
          <button
            type="button"
            className={sort === "latest" ? "is-active" : undefined}
            onClick={() => setSort("latest")}
          >
            最新导入
          </button>
          <button
            type="button"
            className={sort === "popular" ? "is-active" : undefined}
            onClick={() => setSort("popular")}
          >
            常用资源
          </button>
          <button
            type="button"
            className={mineOnly ? "is-active" : undefined}
            onClick={() => setMineOnly((value) => !value)}
          >
            我的导入
          </button>
          <button
            type="button"
            className={favoritesOnly ? "is-active" : undefined}
            onClick={() => setFavoritesOnly((value) => !value)}
          >
            我的收藏
          </button>
        </div>
      </section>

      <nav className="kv-market__categories" aria-label="资源分类">
        {categories.map((category) => (
          <button
            type="button"
            key={category.id}
            className={activeCategory === category.id ? "is-active" : undefined}
            onClick={() => setActiveCategory(category.id)}
          >
            <strong>{category.mark}</strong>
            <span>{category.label}</span>
            <small>{category.note}</small>
          </button>
        ))}
      </nav>

      {notice ? (
        <p className="kv-market__notice" role="status">
          {notice}
        </p>
      ) : null}
      {state === "loading" ? (
        <div className="kv-market__loading">正在翻阅本地资源库…</div>
      ) : null}
      {state === "error" ? (
        <div className="kv-market__loading">
          资源库暂时无法响应。
          <button type="button" onClick={() => void loadEntries()}>
            重新尝试
          </button>
        </div>
      ) : null}
      {state === "ready" ? (
        <section className="kv-market__grid" aria-live="polite">
          {visibleEntries.map((entry) => (
            <article className="kv-market-card" key={entry.id}>
              <div
                className={`kv-market-card__seal kv-market-card__seal--${entry.category}`}
              >
                {categoryLabel[entry.category].slice(0, 1)}
              </div>
              <div className="kv-market-card__copy">
                <div className="kv-market-card__meta">
                  <span>{categoryLabel[entry.category]}</span>
                  <span>{entry.isMine ? "本地" : "内置"}</span>
                  <span>{formatDate(entry.createdAt)} 导入</span>
                </div>
                <h3>{entry.title}</h3>
                <p>{entry.summary}</p>
                <div className="kv-market-card__tags">
                  {entry.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              </div>
              <footer>
                <span>
                  由 {entry.author} 提供 · {entry.downloads} 次取阅
                </span>
                <div className="kv-market-card__actions">
                  <button
                    type="button"
                    className={entry.isFavorited ? "is-favorited" : undefined}
                    onClick={() => void favoriteEntry(entry)}
                  >
                    {entry.isFavorited ? "已收藏" : "收藏"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadEntry(entry)}
                  >
                    导出
                  </button>
                  {entry.isMine ? (
                    <button
                      type="button"
                      className="is-danger"
                      onClick={() => void deleteEntry(entry)}
                    >
                      删除
                    </button>
                  ) : null}
                </div>
              </footer>
            </article>
          ))}
          {!visibleEntries.length ? (
            <div className="kv-market__loading">
              这里还没有符合条件的资源。试试其他关键词或导入一份 JSON 文件。
            </div>
          ) : null}
        </section>
      ) : null}

      {uploadOpen ? (
        <div className="kv-market__modal-backdrop">
          <form
            className="kv-market__modal"
            onSubmit={(event) => {
              event.preventDefault();
              void submitUpload(new FormData(event.currentTarget));
            }}
          >
            <div className="kv-market__modal-head">
              <div>
                <span>导入资源</span>
                <h3>把你的设定交给下一个故事</h3>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setUploadOpen(false)}
              >
                ×
              </button>
            </div>
            <fieldset className="kv-market__category-choice">
              <legend>分类</legend>
              {categories.slice(1).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={
                    uploadCategory === item.id ? "is-selected" : undefined
                  }
                  onClick={() => setUploadCategory(item.id as MarketCategory)}
                >
                  <strong>{item.mark}</strong>
                  {item.label}
                </button>
              ))}
            </fieldset>
            <label>
              资源名称
              <input
                name="title"
                required
                maxLength={80}
                placeholder="例如：孤岛旅店的夜班前台"
              />
            </label>
            <label>
              一句简介
              <textarea
                name="summary"
                required
                maxLength={500}
                rows={3}
                placeholder="说明它适合怎样的故事，包含哪些关键元素。"
              />
            </label>
            <label>
              标签
              <input name="tags" placeholder="悬疑，地点，雨夜" />
            </label>
            <label>
              JSON 资源文件
              <div className="kv-market-file-picker">
                <input
                  ref={uploadInputRef}
                  name="resource"
                  required
                  accept="application/json,.json"
                  type="file"
                  onChange={(event) =>
                    setUploadFileName(
                      event.currentTarget.files?.[0]?.name ?? "",
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                >
                  选择 JSON 文件
                </button>
                <span>{uploadFileName || "尚未选择文件（最大 1 MB）"}</span>
              </div>
            </label>
            <p className="kv-market__publish-tip">资源由本机的所有项目共享。</p>
            <div className="kv-market__modal-actions">
              <button type="button" onClick={() => setUploadOpen(false)}>
                暂不导入
              </button>
              <button disabled={uploading} type="submit">
                {uploading ? "正在导入…" : "确认导入"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
