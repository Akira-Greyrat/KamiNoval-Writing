"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PointerEvent as ReactPointerEvent,
  RefObject,
  WheelEvent as ReactWheelEvent,
} from "react";

import type { GraphCanvasPoint } from "./graph-canvas-types";

export const MIN_GRAPH_SCALE = 0.45;
export const MAX_GRAPH_SCALE = 2.4;

export function clampGraphScale(scale: number) {
  return Math.min(MAX_GRAPH_SCALE, Math.max(MIN_GRAPH_SCALE, scale));
}

export function formatGraphTransform(pan: GraphCanvasPoint, scale: number) {
  return `translate(${pan.x} ${pan.y}) scale(${scale})`;
}

export function isGraphNodeActivationKey(key: string) {
  return key === "Enter" || key === " " || key === "Spacebar";
}

interface GraphViewportSize {
  height: number;
  width: number;
}

export interface GraphViewportState {
  pan: GraphCanvasPoint;
  scale: number;
}

interface UseGraphViewportOptions {
  initialViewport?: GraphViewportState;
  logicalMinHeight: number;
  logicalMinWidth: number;
  nodes: ReadonlyArray<GraphCanvasPoint & { id: string }>;
  onMotionReducedChange?: (motionReduced: boolean) => void;
  onNodeDragEnd?: (id: string, point: GraphCanvasPoint) => void;
  onNodeDragMove?: (id: string, point: GraphCanvasPoint) => void;
  onNodeDragStart?: (id: string) => void;
  onSelectedNodeChange: (id: string | null) => void;
  onSizeChange?: (size: GraphViewportSize) => void;
  onViewportChange?: (viewport: GraphViewportState) => void;
}

interface PointerSession {
  id?: string;
  lastClientX: number;
  lastClientY: number;
  point?: GraphCanvasPoint;
  pointerId: number;
  type: "node" | "pan";
}

function eventPoint(
  event: Pick<ReactPointerEvent<SVGElement>, "clientX" | "clientY">,
  svg: SVGSVGElement,
  size: GraphViewportSize,
) {
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  return {
    x: ((event.clientX - rect.left) / rect.width) * size.width,
    y: ((event.clientY - rect.top) / rect.height) * size.height,
  };
}

export function useGraphViewport({
  initialViewport,
  logicalMinHeight,
  logicalMinWidth,
  nodes,
  onMotionReducedChange,
  onNodeDragEnd,
  onNodeDragMove,
  onNodeDragStart,
  onSelectedNodeChange,
  onSizeChange,
  onViewportChange,
}: UseGraphViewportOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sessionRef = useRef<PointerSession | null>(null);
  const capturedElementRef = useRef<SVGElement | null>(null);
  const viewportRef = useRef<GraphViewportState>({
    pan: initialViewport?.pan ?? { x: 0, y: 0 },
    scale: clampGraphScale(initialViewport?.scale ?? 1),
  });
  const [size, setSize] = useState<GraphViewportSize>({
    height: logicalMinHeight,
    width: logicalMinWidth,
  });
  const [viewport, setViewport] = useState(viewportRef.current);
  const [motionReduced, setMotionReduced] = useState(false);

  const updateViewport = useCallback((next: typeof viewportRef.current) => {
    viewportRef.current = next;
    setViewport(next);
    onViewportChange?.(next);
  }, [onViewportChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = (rect: Pick<DOMRectReadOnly, "height" | "width">) => {
      const next = {
        height: Math.max(logicalMinHeight, Math.round(rect.height)),
        width: Math.max(logicalMinWidth, Math.round(rect.width)),
      };
      setSize(next);
      onSizeChange?.(next);
    };

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) updateSize(rect);
    });
    observer.observe(container);
    updateSize(container.getBoundingClientRect());
    return () => observer.disconnect();
  }, [logicalMinHeight, logicalMinWidth, onSizeChange]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setMotionReduced(media.matches);
      onMotionReducedChange?.(media.matches);
    };
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [onMotionReducedChange]);

  const beginPan = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.target !== event.currentTarget) return;
      onSelectedNodeChange(null);
      sessionRef.current = {
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        pointerId: event.pointerId,
        type: "pan",
      };
      capturedElementRef.current = event.currentTarget;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [onSelectedNodeChange],
  );

  const beginNodeDrag = useCallback(
    (id: string, event: ReactPointerEvent<SVGGElement>) => {
      event.stopPropagation();
      onSelectedNodeChange(id);
      onNodeDragStart?.(id);
      sessionRef.current = {
        id,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
        pointerId: event.pointerId,
        type: "node",
      };
      capturedElementRef.current = event.currentTarget;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [onNodeDragStart, onSelectedNodeChange],
  );

  const movePointer = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      const session = sessionRef.current;
      const svg = svgRef.current;
      if (!session || !svg || event.pointerId !== session.pointerId) return;

      if (session.type === "pan") {
        const rect = svg.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dx =
          ((event.clientX - session.lastClientX) / rect.width) * size.width;
        const dy =
          ((event.clientY - session.lastClientY) / rect.height) * size.height;
        const { pan, scale } = viewportRef.current;
        updateViewport({
          pan: {
            x: Math.min(
              size.width * 0.75,
              Math.max(-size.width * 0.75, pan.x + dx),
            ),
            y: Math.min(
              size.height * 0.75,
              Math.max(-size.height * 0.75, pan.y + dy),
            ),
          },
          scale,
        });
        session.lastClientX = event.clientX;
        session.lastClientY = event.clientY;
        return;
      }

      const point = eventPoint(event, svg, size);
      if (!point || !session.id) return;
      const { pan, scale } = viewportRef.current;
      session.point = {
        x: (point.x - pan.x) / scale,
        y: (point.y - pan.y) / scale,
      };
      onNodeDragMove?.(session.id, session.point);
    },
    [onNodeDragMove, size, updateViewport],
  );

  const endPointer = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;

      const captured = capturedElementRef.current;
      if (captured?.hasPointerCapture(session.pointerId)) {
        captured.releasePointerCapture(session.pointerId);
      }

      if (session.type === "node" && session.id) {
        if (session.point) {
          onNodeDragEnd?.(session.id, session.point);
        } else {
          const node = nodes.find((candidate) => candidate.id === session.id);
          if (node) onNodeDragEnd?.(session.id, { x: node.x, y: node.y });
        }
      }
      capturedElementRef.current = null;
      sessionRef.current = null;
    },
    [nodes, onNodeDragEnd],
  );

  const zoomAt = useCallback(
    (cursor: GraphCanvasPoint, nextScale: number) => {
      const previous = viewportRef.current;
      const scale = clampGraphScale(nextScale);
      const contentX = (cursor.x - previous.pan.x) / previous.scale;
      const contentY = (cursor.y - previous.pan.y) / previous.scale;
      updateViewport({
        pan: { x: cursor.x - contentX * scale, y: cursor.y - contentY * scale },
        scale,
      });
    },
    [updateViewport],
  );

  const handleWheel = useCallback(
    (event: ReactWheelEvent<SVGSVGElement>) => {
      event.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;
      const cursor = eventPoint(event, svg, size);
      if (!cursor) return;
      zoomAt(
        cursor,
        viewportRef.current.scale * Math.exp(-event.deltaY * 0.0014),
      );
    },
    [size, zoomAt],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      zoomAt(
        {
          x: size.width / 2,
          y: size.height / 2,
        },
        viewportRef.current.scale * factor,
      );
    },
    [size.height, size.width, zoomAt],
  );

  const center = useCallback(() => {
    if (nodes.length === 0) {
      updateViewport({ pan: { x: 0, y: 0 }, scale: viewportRef.current.scale });
      return;
    }
    const bounds = nodes.reduce(
      (value, node) => ({
        maxX: Math.max(value.maxX, node.x),
        maxY: Math.max(value.maxY, node.y),
        minX: Math.min(value.minX, node.x),
        minY: Math.min(value.minY, node.y),
      }),
      { maxX: -Infinity, maxY: -Infinity, minX: Infinity, minY: Infinity },
    );
    const scale = viewportRef.current.scale;
    updateViewport({
      pan: {
        x: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
        y: size.height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
      },
      scale,
    });
  }, [nodes, size, updateViewport]);

  const reset = useCallback(
    () => updateViewport({ pan: { x: 0, y: 0 }, scale: 1 }),
    [updateViewport],
  );

  return {
    beginNodeDrag,
    beginPan,
    center,
    containerRef: containerRef as RefObject<HTMLDivElement>,
    endPointer,
    motionReduced,
    movePointer,
    handleWheel,
    reset,
    size,
    svgRef: svgRef as RefObject<SVGSVGElement>,
    transform: formatGraphTransform(viewport.pan, viewport.scale),
    viewport,
    zoomIn: () => zoomBy(1.16),
    zoomOut: () => zoomBy(1 / 1.16),
  };
}
