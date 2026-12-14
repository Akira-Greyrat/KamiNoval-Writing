import type { ReactNode } from "react";

export interface GraphCanvasPoint {
  x: number;
  y: number;
}

export interface GraphCanvasNode<TData> extends GraphCanvasPoint {
  data: TData;
  id: string;
}

export interface GraphCanvasEdge<TEdge> {
  data: TEdge;
  id: string;
  sourceId: string;
  targetId: string;
}

export interface GraphCanvasRenderNodeArgs<TData> {
  index: number;
  motionReduced: boolean;
  node: GraphCanvasNode<TData>;
  selected: boolean;
}

export interface GraphCanvasRenderEdgeArgs<TData, TEdge> {
  edge: GraphCanvasEdge<TEdge>;
  motionReduced: boolean;
  path: string;
  selected: boolean;
  source: GraphCanvasNode<TData>;
  target: GraphCanvasNode<TData>;
}

export type GraphCanvasNodeRenderer<TData> = (
  args: GraphCanvasRenderNodeArgs<TData>,
) => ReactNode;

export type GraphCanvasEdgeRenderer<TData, TEdge> = (
  args: GraphCanvasRenderEdgeArgs<TData, TEdge>,
) => ReactNode;
