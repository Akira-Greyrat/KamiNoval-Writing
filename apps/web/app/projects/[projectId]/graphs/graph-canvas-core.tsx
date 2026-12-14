"use client";

import React from "react";
import type { KeyboardEvent, ReactNode } from "react";

import type {
  GraphCanvasEdge,
  GraphCanvasEdgeRenderer,
  GraphCanvasNode,
  GraphCanvasNodeRenderer,
  GraphCanvasPoint,
} from "./graph-canvas-types";
import {
  isGraphNodeActivationKey,
  useGraphViewport,
  type GraphViewportState,
} from "./use-graph-viewport";

interface GraphCanvasMotionSlotArgs {
  motionReduced: boolean;
}

type GraphCanvasSlot = ReactNode | ((args: GraphCanvasMotionSlotArgs) => ReactNode);

export interface GraphCanvasCoreProps<TData, TEdge> {
  ariaLabel: string;
  className?: string;
  edges: GraphCanvasEdge<TEdge>[];
  initialViewport?: GraphViewportState;
  logicalMinHeight?: number;
  logicalMinWidth?: number;
  nodeClassName?: (node: GraphCanvasNode<TData>) => string;
  nodeLabel?: (node: GraphCanvasNode<TData>) => string;
  nodes: GraphCanvasNode<TData>[];
  onNodeDoubleClick?: (node: GraphCanvasNode<TData>) => void;
  onNodeDragEnd?: (id: string, point: GraphCanvasPoint) => void;
  onNodeDragMove?: (id: string, point: GraphCanvasPoint) => void;
  onNodeDragStart?: (id: string) => void;
  onSelectedNodeChange: (id: string | null) => void;
  onMotionReducedChange?: (motionReduced: boolean) => void;
  onSizeChange?: (size: { height: number; width: number }) => void;
  onViewportChange?: (viewport: GraphViewportState) => void;
  overlay?: GraphCanvasSlot;
  renderEdge: GraphCanvasEdgeRenderer<TData, TEdge>;
  renderNode: GraphCanvasNodeRenderer<TData>;
  selectedNodeId: string | null;
  showViewportControls?: boolean;
  svgClassName?: string;
  underlay?: GraphCanvasSlot;
}

function renderGraphCanvasSlot(
  slot: GraphCanvasSlot | undefined,
  motionReduced: boolean,
) {
  return typeof slot === "function" ? slot({ motionReduced }) : slot;
}

export function GraphCanvasCore<TData, TEdge>({
  ariaLabel,
  className,
  edges,
  initialViewport,
  logicalMinHeight = 620,
  logicalMinWidth = 820,
  nodeClassName,
  nodeLabel,
  nodes,
  onNodeDoubleClick,
  onNodeDragEnd,
  onNodeDragMove,
  onNodeDragStart,
  onMotionReducedChange,
  onSelectedNodeChange,
  onSizeChange,
  onViewportChange,
  overlay,
  renderEdge,
  renderNode,
  selectedNodeId,
  showViewportControls = true,
  svgClassName,
  underlay,
}: GraphCanvasCoreProps<TData, TEdge>) {
  const viewport = useGraphViewport({
    initialViewport,
    logicalMinHeight,
    logicalMinWidth,
    nodes,
    onNodeDragEnd,
    onNodeDragMove,
    onNodeDragStart,
    onMotionReducedChange,
    onSelectedNodeChange,
    onSizeChange,
    onViewportChange,
  });
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  function activateNode(
    node: GraphCanvasNode<TData>,
    event: KeyboardEvent<SVGGElement>,
  ) {
    if (!isGraphNodeActivationKey(event.key)) return;
    event.preventDefault();
    onSelectedNodeChange(node.id);
  }

  return (
    <div
      ref={viewport.containerRef}
      className={["kv-graph-canvas", className].filter(Boolean).join(" ")}
      data-reduced-motion={viewport.motionReduced ? "true" : "false"}
    >
      {renderGraphCanvasSlot(underlay, viewport.motionReduced)}
      <svg
        ref={viewport.svgRef}
        aria-label={ariaLabel}
        className={["kv-graph-canvas__svg", svgClassName]
          .filter(Boolean)
          .join(" ")}
        role="group"
        viewBox={`0 0 ${viewport.size.width} ${viewport.size.height}`}
        onPointerCancel={viewport.endPointer}
        onPointerDown={viewport.beginPan}
        onPointerMove={viewport.movePointer}
        onPointerUp={viewport.endPointer}
        onWheel={viewport.handleWheel}
      >
        <g transform={viewport.transform}>
          <g className="kv-graph-canvas__edges">
            {edges.map((edge) => {
              const source = nodeById.get(edge.sourceId);
              const target = nodeById.get(edge.targetId);
              if (!source || !target) return null;

              return (
                <g key={edge.id}>
                  {renderEdge({
                    edge,
                    motionReduced: viewport.motionReduced,
                    path: `M ${source.x} ${source.y} L ${target.x} ${target.y}`,
                    selected:
                      selectedNodeId === edge.sourceId ||
                      selectedNodeId === edge.targetId,
                    source,
                    target,
                  })}
                </g>
              );
            })}
          </g>
          <g className="kv-graph-canvas__nodes">
            {nodes.map((node, index) => (
              <g
                key={node.id}
                className="kv-graph-canvas__node-position"
                transform={`translate(${node.x} ${node.y})`}
              >
                <g
                  aria-label={nodeLabel?.(node) ?? node.id}
                  aria-pressed={node.id === selectedNodeId}
                  className={nodeClassName?.(node)}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectedNodeChange(node.id)}
                  onDoubleClick={() => onNodeDoubleClick?.(node)}
                  onKeyDown={(event) => activateNode(node, event)}
                  onPointerDown={(event) =>
                    viewport.beginNodeDrag(node.id, event)
                  }
                >
                  {renderNode({
                    index,
                    motionReduced: viewport.motionReduced,
                    node,
                    selected: node.id === selectedNodeId,
                  })}
                </g>
              </g>
            ))}
          </g>
        </g>
      </svg>
      {showViewportControls ? (
        <div className="kv-graph-canvas__controls" aria-label="图谱视口控制">
          <button type="button" onClick={viewport.zoomOut} title="缩小图谱">
            −
          </button>
          <button type="button" onClick={viewport.zoomIn} title="放大图谱">
            +
          </button>
          <button type="button" onClick={viewport.center} title="居中图谱">
            居中
          </button>
          <button type="button" onClick={viewport.reset} title="复位图谱视口">
            复位
          </button>
        </div>
      ) : null}
      {renderGraphCanvasSlot(overlay, viewport.motionReduced)}
    </div>
  );
}
