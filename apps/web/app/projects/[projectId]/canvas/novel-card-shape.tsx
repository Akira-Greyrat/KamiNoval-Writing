"use client";

import {
  BaseBoxShapeUtil,
  HTMLContainer,
  T,
  type RecordProps,
  type TLShape,
} from "tldraw";

export const NOVEL_CARD_SHAPE_TYPE = "novel-card" as const;

declare module "tldraw" {
  interface TLGlobalShapePropsMap {
    [NOVEL_CARD_SHAPE_TYPE]: {
      w: number;
      h: number;
      entityId: string;
      entityType: string;
      title: string;
      summary: string;
      href: string;
      accent: string;
    };
  }
}

export type NovelCardShape = TLShape<typeof NOVEL_CARD_SHAPE_TYPE>;

export class NovelCardShapeUtil extends BaseBoxShapeUtil<NovelCardShape> {
  static override type = NOVEL_CARD_SHAPE_TYPE;
  static override props: RecordProps<NovelCardShape> = {
    w: T.number,
    h: T.number,
    entityId: T.string,
    entityType: T.string,
    title: T.string,
    summary: T.string,
    href: T.string,
    accent: T.string,
  };

  override getDefaultProps(): NovelCardShape["props"] {
    return {
      w: 280,
      h: 164,
      entityId: "",
      entityType: "档案",
      title: "未命名档案",
      summary: "从左侧档案库把人物、地点、场景或文档放到画布。",
      href: "",
      accent: "#64748b",
    };
  }

  override canResize() {
    return true;
  }

  override isAspectRatioLocked() {
    return false;
  }

  component(shape: NovelCardShape) {
    const { accent, entityType, href, summary, title } = shape.props;
    return (
      <HTMLContainer
        id={shape.id}
        className="kv-tldraw-card-shape"
        style={{
          "--canvas-card-accent": accent,
          height: shape.props.h,
          pointerEvents: "all",
          width: shape.props.w,
        } as React.CSSProperties}
      >
        <div className="kv-tldraw-card-shape__mark" aria-hidden="true" />
        <span>{entityType}</span>
        <strong>{title}</strong>
        <p>{summary || "这张档案还没有摘要。"}</p>
        {href ? (
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              window.location.href = href;
            }}
          >
            打开档案 ↗
          </button>
        ) : null}
      </HTMLContainer>
    );
  }

  getIndicatorPath(shape: NovelCardShape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 18);
    return path;
  }
}

export const novelCardShapeUtils = [NovelCardShapeUtil];
