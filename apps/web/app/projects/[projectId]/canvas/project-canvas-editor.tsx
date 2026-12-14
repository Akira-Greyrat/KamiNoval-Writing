"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type {
  ProjectCanvasDocument,
  ProjectCanvasMediaAsset,
  ProjectThemeMode,
} from "@kaminoval/domain";
import {
  AssetRecordType,
  Tldraw,
  toRichText,
  type Editor,
  type TLComponents,
  type TLShapeId,
} from "tldraw";

import {
  NOVEL_CARD_SHAPE_TYPE,
  novelCardShapeUtils,
} from "./novel-card-shape";

export interface ProjectCanvasEntity {
  accent: string;
  href: string;
  id: string;
  label: string;
  summary: string;
  type: "人物" | "地点" | "场景" | "章节" | "文档";
}

interface ProjectCanvasEditorProps {
  entities: ProjectCanvasEntity[];
  initialDocument: ProjectCanvasDocument;
  projectId: string;
  themeMode: ProjectThemeMode;
}

const CANVAS_OPTIONS = { maxPages: 1 };
const CANVAS_COMPONENTS = {
  ActionsMenu: null,
  HelperButtons: null,
  HelpMenu: null,
  MainMenu: null,
  MenuPanel: null,
  PageMenu: null,
  QuickActions: null,
  StylePanel: null,
  TopPanel: null,
} satisfies TLComponents;
const SAVE_DELAY_MS = 700;

function excerpt(value: string, maxLength = 92) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return "还没有摘要，可打开档案继续补充。";
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1).trimEnd()}…`
    : normalized;
}

export function ProjectCanvasEditor({
  entities,
  initialDocument,
  projectId,
  themeMode,
}: ProjectCanvasEditorProps) {
  const editorRef = useRef<Editor | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const dirtyRef = useRef(false);
  const canvasDocumentRef = useRef(initialDocument);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ProjectCanvasEntity["type"] | "全部">(
    "全部",
  );
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [media, setMedia] = useState(initialDocument.media);
  const [remoteUrl, setRemoteUrl] = useState("");
  const [remoteUrlOpen, setRemoteUrlOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<{
    kind: "idle" | "busy" | "error" | "success";
    message: string;
  }>({
    kind: "idle",
    message: initialDocument.snapshot
      ? "项目画布已从本地项目数据恢复。"
      : "从档案库添加卡片，或使用 Tldraw 工具自由绘制。",
  });

  const filteredEntities = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("zh-CN");
    return entities.filter(
      (entity) =>
        (filter === "全部" || entity.type === filter) &&
        (!normalized ||
          `${entity.type} ${entity.label} ${entity.summary}`
            .toLocaleLowerCase("zh-CN")
            .includes(normalized)),
    );
  }, [entities, filter, query]);

  useEffect(
    () => () => {
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      const editor = editorRef.current;
      if (dirtyRef.current && editor) {
        const canvasDocument: ProjectCanvasDocument = {
          ...canvasDocumentRef.current,
          snapshot: editor.getSnapshot().document as unknown as Record<
            string,
            unknown
          >,
          modifiedAt: new Date().toISOString(),
        };
        void fetch(`/api/projects/${encodeURIComponent(projectId)}/canvas`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ canvasDocument }),
          keepalive: true,
        }).catch(() => undefined);
      }
    },
    [initialDocument, projectId],
  );

  async function persist(editor: Editor, quiet = false) {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const snapshot = editor.getSnapshot().document as unknown as Record<
      string,
      unknown
    >;
    const next: ProjectCanvasDocument = {
      ...canvasDocumentRef.current,
      snapshot,
      modifiedAt: new Date().toISOString(),
    };

    if (!quiet) {
      setStatus({ kind: "busy", message: "正在保存画布…" });
    }
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/canvas`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ canvasDocument: next }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { canvasDocument?: ProjectCanvasDocument; error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "保存项目画布失败。");
      }
      canvasDocumentRef.current = payload?.canvasDocument ?? next;
      dirtyRef.current = false;
      setStatus({
        kind: "success",
        message: quiet ? "所有更改已自动保存。" : "项目画布已保存。",
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "保存项目画布失败。",
      });
    }
  }

  function scheduleSave(editor: Editor) {
    dirtyRef.current = true;
    setStatus({ kind: "busy", message: "画布有更改，正在自动保存…" });
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void persist(editor, true);
    }, SAVE_DELAY_MS);
  }

  function addEntity(entity: ProjectCanvasEntity) {
    const editor = editorRef.current;
    if (!editor) return;
    const bounds = editor.getViewportPageBounds();
    const offset = editor.getCurrentPageShapes().length % 6;
    editor.markHistoryStoppingPoint("add novel asset");
    editor.createShape({
      type: NOVEL_CARD_SHAPE_TYPE,
      x: bounds.center.x - 140 + offset * 18,
      y: bounds.center.y - 82 + offset * 18,
      props: {
        w: 280,
        h: 164,
        entityId: entity.id,
        entityType: entity.type,
        title: entity.label,
        summary: excerpt(entity.summary),
        href: entity.href,
        accent: entity.accent,
      },
    });
    const created = editor.getCurrentPageShapes().at(-1);
    if (created) editor.select(created.id);
  }

  function addNote() {
    const editor = editorRef.current;
    if (!editor) return;
    const bounds = editor.getViewportPageBounds();
    editor.markHistoryStoppingPoint("add note");
    editor.createShape({
      type: "note",
      x: bounds.center.x - 110,
      y: bounds.center.y - 110,
      props: {
        richText: toRichText("新便签"),
      },
    });
  }

  async function insertImageAsset({
    fileSize,
    mimeType,
    name,
    publicPath,
  }: Pick<
    ProjectCanvasMediaAsset,
    "fileSize" | "mimeType" | "name" | "publicPath"
  >) {
    const editor = editorRef.current;
    if (!editor) return;

    const dimensions = await new Promise<{ height: number; width: number }>(
      (resolve, reject) => {
        const image = new Image();
        image.onload = () =>
          resolve({
            height: image.naturalHeight || 720,
            width: image.naturalWidth || 1080,
          });
        image.onerror = () => reject(new Error("图片已保存，但无法读取其尺寸。"));
        image.src = publicPath;
      },
    );
    const maxDimension = 560;
    const ratio = Math.min(
      1,
      maxDimension / Math.max(dimensions.width, dimensions.height),
    );
    const width = Math.max(80, Math.round(dimensions.width * ratio));
    const height = Math.max(80, Math.round(dimensions.height * ratio));
    const asset = AssetRecordType.create({
      type: "image",
      props: {
        fileSize,
        h: dimensions.height,
        isAnimated: mimeType === "image/gif",
        mimeType,
        name,
        src: publicPath,
        w: dimensions.width,
      },
    });
    const bounds = editor.getViewportPageBounds();

    editor.markHistoryStoppingPoint("add project image");
    editor.createAssets([asset]);
    editor.createShape({
      type: "image",
      x: bounds.center.x - width / 2,
      y: bounds.center.y - height / 2,
      props: {
        assetId: asset.id,
        h: height,
        w: width,
      },
    });
    const created = editor.getCurrentPageShapes().at(-1);
    if (created) editor.select(created.id);
  }

  async function uploadCanvasImage(file: File) {
    setMediaBusy(true);
    setStatus({ kind: "busy", message: "正在保存图片并放入画布…" });
    try {
      const formData = new FormData();
      formData.set("image", file);
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/canvas/media`,
        {
          body: formData,
          method: "POST",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; media?: ProjectCanvasMediaAsset; publicPath?: string }
        | null;
      if (!response.ok || !payload?.media) {
        throw new Error(payload?.error ?? "上传画布图片失败。");
      }
      const nextMedia = [payload.media, ...canvasDocumentRef.current.media];
      canvasDocumentRef.current = {
        ...canvasDocumentRef.current,
        media: nextMedia,
      };
      setMedia(nextMedia);
      await insertImageAsset(payload.media);
      setStatus({ kind: "success", message: "图片已保存到项目并加入画布。" });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "上传画布图片失败。",
      });
    } finally {
      setMediaBusy(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  }

  async function addRemoteImage(url: string) {
    if (!url.trim()) return;
    setMediaBusy(true);
    setStatus({ kind: "busy", message: "正在下载网络图片到本地项目…" });
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/canvas/media`,
        {
          body: JSON.stringify({ url: url.trim() }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { error?: string; media?: ProjectCanvasMediaAsset; publicPath?: string }
        | null;
      if (!response.ok || !payload?.media) {
        throw new Error(payload?.error ?? "导入网络图片失败。");
      }
      const nextMedia = [payload.media, ...canvasDocumentRef.current.media];
      canvasDocumentRef.current = {
        ...canvasDocumentRef.current,
        media: nextMedia,
      };
      setMedia(nextMedia);
      await insertImageAsset(payload.media);
      setRemoteUrl("");
      setRemoteUrlOpen(false);
      setStatus({
        kind: "success",
        message: "网络图片已下载到项目并加入画布。",
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "导入网络图片失败。",
      });
    } finally {
      setMediaBusy(false);
    }
  }

  async function removeMedia(mediaId: string) {
    setMediaBusy(true);
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/canvas/media`,
        {
          body: JSON.stringify({ mediaId }),
          headers: { "Content-Type": "application/json" },
          method: "DELETE",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "移除项目媒体失败。");
      }
      const nextMedia = canvasDocumentRef.current.media.filter(
        (item) => item.id !== mediaId,
      );
      canvasDocumentRef.current = {
        ...canvasDocumentRef.current,
        media: nextMedia,
      };
      setMedia(nextMedia);
      setStatus({
        kind: "success",
        message: "媒体已从项目媒体库移除；画布上的已有实例保持不变。",
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "移除项目媒体失败。",
      });
    } finally {
      setMediaBusy(false);
    }
  }

  function clearCanvas() {
    const editor = editorRef.current;
    if (
      !editor ||
      !window.confirm("清空画布上的全部形状？此操作可在离开页面前使用撤销恢复。")
    ) {
      return;
    }
    editor.markHistoryStoppingPoint("clear project canvas");
    editor.deleteShapes(
      editor.getCurrentPageShapes().map((shape) => shape.id as TLShapeId),
    );
  }

  return (
    <div
      className={`kv-project-canvas${assetsOpen ? " is-assets-open" : ""}`}
    >
      <aside
        className="kv-project-canvas__assets"
        data-tour="canvas-assets"
        aria-hidden={!assetsOpen}
      >
        <div className="kv-project-canvas__assets-head">
          <div>
            <span>Media library</span>
            <h3>项目媒体与档案</h3>
          </div>
          <div>
            <strong>{entities.length + media.length}</strong>
            <button
              type="button"
              aria-label="关闭项目媒体"
              onClick={() => setAssetsOpen(false)}
            >
              ×
            </button>
          </div>
        </div>
        {media.length ? (
          <section className="kv-project-canvas__saved-media" aria-label="已保存媒体">
            <header>
              <strong>已保存媒体</strong>
              <span>{media.length}</span>
            </header>
            <div>
              {media.map((item) => (
                <article key={item.id}>
                  <button
                    type="button"
                    className="kv-project-canvas__media-card"
                    disabled={!ready || mediaBusy}
                    onClick={() => void insertImageAsset(item)}
                    title={`将 ${item.name} 放入画布`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.publicPath} alt="" />
                    <span>
                      <strong>{item.name}</strong>
                      <small>{item.source === "local" ? "本地上传" : "网络导入"}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="kv-project-canvas__media-remove"
                    disabled={mediaBusy}
                    onClick={() => void removeMedia(item.id)}
                    aria-label={`从媒体库移除 ${item.name}`}
                    title="仅从媒体库移除，画布实例不受影响"
                  >
                    ×
                  </button>
                </article>
              ))}
            </div>
          </section>
        ) : null}
        <label className="kv-project-canvas__search">
          <span className="sr-only">搜索项目档案</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索人物、地点、场景…"
          />
        </label>
        <div className="kv-project-canvas__filters" aria-label="档案类型筛选">
          {(["全部", "人物", "地点", "场景", "章节", "文档"] as const).map(
            (type) => (
              <button
                key={type}
                type="button"
                className={filter === type ? "is-active" : ""}
                aria-pressed={filter === type}
                onClick={() => setFilter(type)}
              >
                {type}
              </button>
            ),
          )}
        </div>
        <div className="kv-project-canvas__asset-list">
          {filteredEntities.map((entity) => (
            <button
              key={`${entity.type}:${entity.id}`}
              type="button"
              className="kv-project-canvas__asset"
              data-entity-id={entity.id}
              onClick={() => addEntity(entity)}
            >
              <i style={{ backgroundColor: entity.accent }} />
              <span>
                <small>{entity.type}</small>
                <strong>{entity.label || `未命名${entity.type}`}</strong>
                <em>{excerpt(entity.summary, 58)}</em>
              </span>
              <b aria-hidden="true">＋</b>
            </button>
          ))}
          {filteredEntities.length === 0 ? (
            <p className="kv-project-canvas__asset-empty">没有匹配的项目档案。</p>
          ) : null}
        </div>
      </aside>

      <section className="kv-project-canvas__board" data-tour="canvas-board">
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void uploadCanvasImage(file);
          }}
        />
        <div className="kv-project-canvas__media-rail" aria-label="画布媒体工具">
          <button
            type="button"
            aria-expanded={assetsOpen}
            title="项目媒体"
            onClick={() => setAssetsOpen((current) => !current)}
          >
            ▧
            <span>媒体</span>
          </button>
          <button
            type="button"
            disabled={!ready || mediaBusy}
            title="从网址添加图片"
            aria-expanded={remoteUrlOpen}
            onClick={() => setRemoteUrlOpen((current) => !current)}
          >
            G
            <span>网络图片</span>
          </button>
          <button
            type="button"
            disabled={!ready || mediaBusy}
            title="上传本地图片"
            onClick={() => uploadInputRef.current?.click()}
          >
            ⇧
            <span>{mediaBusy ? "处理中" : "上传"}</span>
          </button>
        </div>
        {remoteUrlOpen ? (
          <form
            className="kv-project-canvas__remote-media"
            onSubmit={(event) => {
              event.preventDefault();
              void addRemoteImage(remoteUrl);
            }}
          >
            <label>
              <span className="sr-only">网络图片地址</span>
              <input
                type="url"
                inputMode="url"
                required
                autoFocus
                value={remoteUrl}
                onChange={(event) => setRemoteUrl(event.target.value)}
                placeholder="https://example.com/image.png"
              />
            </label>
            <button type="submit" disabled={mediaBusy}>
              {mediaBusy ? "导入中…" : "导入"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRemoteUrl("");
                setRemoteUrlOpen(false);
              }}
            >
              取消
            </button>
          </form>
        ) : null}
        <div className="kv-project-canvas__toolbar" data-tour="canvas-toolbar">
          <div>
            <button type="button" disabled={!ready} onClick={addNote}>
              ＋ 便签
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => editorRef.current?.zoomToFit({ animation: { duration: 180 } })}
            >
              适应内容
            </button>
          </div>
          <div>
            <button
              type="button"
              disabled={!ready}
              onClick={() => editorRef.current && void persist(editorRef.current)}
            >
              立即保存
            </button>
            <button
              type="button"
              className="is-danger"
              disabled={!ready}
              onClick={clearCanvas}
            >
              清空
            </button>
          </div>
        </div>
        <div className="kv-project-canvas__tldraw">
          <Tldraw
            autoFocus
            colorScheme={themeMode}
            components={CANVAS_COMPONENTS}
            locale="zh-cn"
            options={CANVAS_OPTIONS}
            shapeUtils={novelCardShapeUtils}
            onMount={(editor) => {
              editorRef.current = editor;
              if (initialDocument.snapshot) {
                editor.loadSnapshot({
                  document: initialDocument.snapshot as never,
                });
              }
              unsubscribeRef.current = editor.store.listen(
                () => scheduleSave(editor),
                { scope: "document" },
              );
              setReady(true);
            }}
          />
        </div>
      </section>

      <div
        className={`kv-project-canvas__status is-${status.kind}`}
        role="status"
        data-tour="canvas-status"
      >
        <span aria-hidden="true" />
        <p>{status.message}</p>
        {dirtyRef.current ? <small>未保存</small> : <small>已同步到项目</small>}
      </div>
    </div>
  );
}
