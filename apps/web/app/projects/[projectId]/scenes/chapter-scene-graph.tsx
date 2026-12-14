"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";

import {
  buildChapterSceneGraph,
  createChapterSceneGraphLayoutKey,
  createChapterSceneGraphLayoutSeed,
} from "../../../../lib/chapter-scene-graph";
import type {
  ChapterSceneGraph,
  ChapterSceneGraphEdgeData,
  ChapterSceneGraphNodeData,
  ProjectLike,
} from "../../../../lib/chapter-scene-graph";
import {
  loadGraphLayout,
  mergeGraphPositions,
  saveGraphLayout,
} from "../../../../lib/graph-layout-storage";
import { GraphCanvasCore } from "../graphs/graph-canvas-core";
import { StarfieldBackdrop } from "../graphs/starfield-backdrop";
import type {
  GraphCanvasEdge,
  GraphCanvasNode,
  GraphCanvasPoint,
} from "../graphs/graph-canvas-types";

interface ChapterSceneGraphProps {
  chapterId?: string;
  className?: string;
  graph?: ChapterSceneGraph;
  project?: ProjectLike | null;
  projectId: string;
}

const NODE_WIDTH = 218;
const NODE_HEIGHT = 96;
const SCENE_NODE_WIDTH = 276;
const SCENE_NODE_HEIGHT = 126;
const MIN_WIDTH = 820;
const MIN_HEIGHT = 620;
const CHAPTER_SCENE_LAYOUT_VERSION = "orbit-v3";

const kindLabel: Record<ChapterSceneGraphNodeData["kind"], string> = {
  character: "Character",
  location: "Location",
  scene: "Scene",
};

const edgeLabel: Record<ChapterSceneGraphEdgeData["type"], string> = {
  "scene-character": "Cast",
  "scene-location": "Place",
  "scene-sequence": "Next",
};

function leadingGlyph(value: string, fallback: string) {
  const normalized = value.trim();
  return normalized ? (Array.from(normalized)[0] ?? fallback) : fallback;
}

function nodeClassName({ data }: GraphCanvasNode<ChapterSceneGraphNodeData>) {
  return [
    "kv-chapter-scene-node",
    `kv-chapter-scene-node--${data.kind}`,
    data.missing ? "is-missing" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function nodeSize(kind: ChapterSceneGraphNodeData["kind"]) {
  return kind === "scene"
    ? { height: SCENE_NODE_HEIGHT, width: SCENE_NODE_WIDTH }
    : { height: NODE_HEIGHT, width: NODE_WIDTH };
}

function hashString(value: string) {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 9973;
  }

  return hash;
}

function floatingStyleForNode(id: string, index: number): CSSProperties {
  const hash = hashString(id);
  const x = ((hash % 13) - 6) * 0.3;
  const y = (((hash >> 3) % 15) - 7) * 0.26;
  const rotate = ((hash % 9) - 4) * 0.14;
  const duration = 6.2 + (hash % 8) * 0.34;
  const delay = -((index % 6) * 0.38 + (hash % 5) * 0.12);

  return {
    "--kv-float-mid-rotate": `${rotate * -0.55}deg`,
    "--kv-float-mid-x": `${x * -0.46}rem`,
    "--kv-float-mid-y": `${y * -0.42}rem`,
    "--kv-float-rotate": `${rotate}deg`,
    "--kv-float-x": `${x}rem`,
    "--kv-float-y": `${y}rem`,
    animationDelay: `${delay}s`,
    animationDuration: `${duration}s`,
  } as CSSProperties;
}

export function ChapterSceneGraph({
  chapterId,
  className,
  graph: providedGraph,
  project,
  projectId,
}: ChapterSceneGraphProps) {
  const graph = useMemo(
    () =>
      providedGraph ??
      buildChapterSceneGraph(project, {
        chapterId,
      }),
    [chapterId, project, providedGraph],
  );
  const layoutKey = useMemo(
    () =>
      createChapterSceneGraphLayoutKey(
        projectId,
        `${chapterId ?? "all"}:${CHAPTER_SCENE_LAYOUT_VERSION}`,
      ),
    [chapterId, projectId],
  );
  const fallbackSeed = useMemo(
    () => createChapterSceneGraphLayoutSeed([projectId, chapterId ?? "all"]),
    [chapterId, projectId],
  );
  const [positions, setPositions] = useState<Record<string, GraphCanvasPoint>>(
    {},
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const graphPositions = Object.fromEntries(
      graph.nodes.map((node) => [node.id, { x: node.x, y: node.y }]),
    );
    const stored = loadGraphLayout(layoutKey);

    setPositions(
      mergeGraphPositions(
        graph.nodes.map((node) => node.id),
        stored,
        (id, index) => graphPositions[id] ?? fallbackSeed(id, index),
      ),
    );
  }, [fallbackSeed, graph.nodes, layoutKey]);

  function updateNodePosition(id: string, point: GraphCanvasPoint) {
    setPositions((current) => ({
      ...current,
      [id]: { x: point.x, y: point.y },
    }));
  }

  function finishNodeDrag(id: string, point: GraphCanvasPoint) {
    const next = {
      ...loadGraphLayout(layoutKey),
      ...positions,
      [id]: { x: point.x, y: point.y },
    };

    setPositions(next);
    saveGraphLayout(layoutKey, next);
  }

  const canvasNodes: GraphCanvasNode<ChapterSceneGraphNodeData>[] = useMemo(
    () =>
      graph.nodes.map((node) => ({
        data: node.data,
        id: node.id,
        x: positions[node.id]?.x ?? node.x,
        y: positions[node.id]?.y ?? node.y,
      })),
    [graph.nodes, positions],
  );
  const canvasEdges: GraphCanvasEdge<ChapterSceneGraphEdgeData>[] = useMemo(
    () =>
      graph.edges.map((edge) => ({
        data: edge.data,
        id: edge.id,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
      })),
    [graph.edges],
  );
  const detailNode = canvasNodes.find((node) => node.id === selectedId) ?? null;

  if (graph.nodes.length === 0) {
    return (
      <div
        className={["kv-chapter-scene-graph__empty", className]
          .filter(Boolean)
          .join(" ")}
      >
        No chapter scenes to graph yet.
      </div>
    );
  }

  return (
    <div className={["kv-chapter-scene-graph", className].filter(Boolean).join(" ")}>
      <GraphCanvasCore
        ariaLabel="Chapter scene graph"
        className="kv-relation-graph__canvas kv-chapter-scene-graph__canvas"
        edges={canvasEdges}
        logicalMinHeight={MIN_HEIGHT}
        logicalMinWidth={MIN_WIDTH}
        nodeClassName={nodeClassName}
        nodeLabel={({ data }) => `${kindLabel[data.kind]}: ${data.title}`}
        nodes={canvasNodes}
        onNodeDragEnd={finishNodeDrag}
        onNodeDragMove={updateNodePosition}
        onSelectedNodeChange={setSelectedId}
        renderEdge={({ edge: { data }, selected, source, target }) => {
          const midX = (source.x + target.x) / 2;
          const midY = (source.y + target.y) / 2;

          return (
            <g
              className={[
                "kv-chapter-scene-edge",
                `kv-chapter-scene-edge--${data.type}`,
                selected ? "is-highlighted" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <line
                className="kv-chapter-scene-edge__glow"
                x1={source.x}
                x2={target.x}
                y1={source.y}
                y2={target.y}
              />
              <line
                className="kv-chapter-scene-edge__line"
                x1={source.x}
                x2={target.x}
                y1={source.y}
                y2={target.y}
              />
              <text x={midX} y={midY - 10}>
                {data.label || edgeLabel[data.type]}
              </text>
            </g>
          );
        }}
        renderNode={({ index, motionReduced, node, selected }) => {
          const size = nodeSize(node.data.kind);

          return (
            <foreignObject
              className="kv-chapter-scene-node__foreign"
              x={-size.width / 2}
              y={-size.height / 2}
              width={size.width}
              height={size.height}
            >
              <div
                className="kv-chapter-scene-node__float"
                style={
                  motionReduced
                    ? undefined
                    : floatingStyleForNode(node.id, index)
                }
              >
                <div
                  className={[
                    "kv-chapter-scene-node-card",
                    `kv-chapter-scene-node-card--${node.data.kind}`,
                    selected ? "is-selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  title={node.data.title}
                >
                  <span className="kv-chapter-scene-node-card__glyph" aria-hidden="true">
                    {leadingGlyph(
                      node.data.title,
                      node.data.kind === "scene"
                        ? "S"
                        : node.data.kind === "character"
                          ? "C"
                          : "L",
                    )}
                  </span>
                  <span className="kv-chapter-scene-node-card__body">
                    <span>{kindLabel[node.data.kind]}</span>
                    <strong>{node.data.title}</strong>
                    <small>{node.data.excerpt}</small>
                  </span>
                </div>
              </div>
            </foreignObject>
          );
        }}
        selectedNodeId={selectedId}
        svgClassName="kv-relation-graph__svg kv-chapter-scene-graph__svg"
        underlay={({ motionReduced: canvasMotionReduced }) => (
          <>
            <StarfieldBackdrop
              intensity={Math.max(1, canvasEdges.length + canvasNodes.length / 2)}
              motionReduced={canvasMotionReduced}
            />
            <div className="kv-relation-graph__scanline" aria-hidden="true" />
            <div className="kv-chapter-scene-graph__grid" aria-hidden="true" />
          </>
        )}
      />
      <aside
        className={[
          "kv-chapter-scene-detail",
          detailNode ? "" : "kv-chapter-scene-detail--empty",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="Chapter scene graph detail"
      >
        {detailNode ? (
          <>
            <span>{kindLabel[detailNode.data.kind]}</span>
            <strong>{detailNode.data.title}</strong>
            {detailNode.data.subtitle ? <em>{detailNode.data.subtitle}</em> : null}
            <p>{detailNode.data.excerpt}</p>
            {detailNode.data.missing ? (
              <small>This item is referenced by a scene but has no full card yet.</small>
            ) : null}
          </>
        ) : (
          <>
            <span>Selection</span>
            <strong>点击画布卡片查看详情</strong>
            <p>详情显示在画布下方，不再遮挡节点布局。</p>
          </>
        )}
      </aside>
    </div>
  );
}
