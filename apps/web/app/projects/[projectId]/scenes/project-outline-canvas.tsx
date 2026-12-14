"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import type {
  PlotTreeAct,
  PlotTreeLongLineKind,
  PlotTreeVolume,
  ProjectData,
} from "@kaminoval/domain";

import {
  createGraphLayoutKey,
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

const VOLUME_OVERVIEW_THRESHOLD = 12;
const LAYOUT_VERSION = "plot-tree-spine-v1";
const CANVAS_BOTTOM_SAFE_AREA = 224;

const LONG_LINE_META: Record<PlotTreeLongLineKind, { label: string; lane: number }> = {
  main: { label: "主线推进", lane: 116 },
  growth: { label: "主角成长线", lane: -142 },
  suspense: { label: "悬疑线索线", lane: -108 },
  truth: { label: "真相揭露线", lane: 142 },
  relationship: { label: "关系 / 情感线", lane: 176 },
};

type OutlineNodeKind = "anchor" | "act" | "volume";

interface OutlineNodeData {
  act?: PlotTreeAct;
  actIndex?: number;
  kind: OutlineNodeKind;
  summary: string;
  title: string;
  volumeIndex?: number;
}

interface OutlineGraph {
  edges: GraphCanvasEdge<
    | { kind: "progression" }
    | { kind: "long-line"; lineKind: PlotTreeLongLineKind }
  >[];
  height: number;
  nodes: GraphCanvasNode<OutlineNodeData>[];
  width: number;
}

function excerpt(value: string, fallback: string, maxLength = 76) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return fallback;
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1).trimEnd()}…`
    : normalized;
}

function actLabel(act: PlotTreeAct, index: number) {
  return act.title.trim() || `第 ${index + 1} 幕`;
}

function actRange(act: PlotTreeAct) {
  return `第 ${act.chapterStart}–${act.chapterEnd} 章`;
}

function nodeDimensions(kind: OutlineNodeKind) {
  if (kind === "act" || kind === "volume") return { height: 178, width: 252 };
  return { height: 0, width: 0 };
}

function confirmedActsForVolume(project: ProjectData, volume: PlotTreeVolume) {
  return project.plotTree.acts.filter(
    (act) => act.volumeId === volume.id && act.outlineConfirmed,
  );
}

function buildStoryOutline(
  project: ProjectData,
  expandedVolumeIndex: number | null,
): OutlineGraph {
  const volumes = [...project.plotTree.volumes]
    .sort((left, right) => left.order - right.order)
    .map((volume) => ({ volume, acts: confirmedActsForVolume(project, volume) }))
    .filter(({ acts }) => acts.length > 0);
  const confirmedActs = volumes.flatMap(({ acts }) => acts);
  const showVolumes = confirmedActs.length >= VOLUME_OVERVIEW_THRESHOLD && expandedVolumeIndex === null;
  const visible = showVolumes
    ? volumes.map(({ volume, acts }, volumeIndex) => ({
        id: `volume:${volume.id}`,
        kind: "volume" as const,
        summary: `${acts.length} 幕已确认 · ${acts[0] ? actRange(acts[0]) : ""}${acts.at(-1) ? ` 至 ${actRange(acts.at(-1)!)}` : ""}`,
        title: volume.title || `第 ${volumeIndex + 1} 卷`,
        volumeIndex,
      }))
    : (expandedVolumeIndex === null ? confirmedActs : (volumes[expandedVolumeIndex]?.acts ?? [])).map((act) => {
        const actIndex = project.plotTree.acts.findIndex((entry) => entry.id === act.id);
        return {
          act,
          actIndex,
          id: `act:${act.id}`,
          kind: "act" as const,
          summary: excerpt(act.summary, "等待补充本幕的推进与转折。"),
          title: actLabel(act, actIndex),
        };
      });

  const centralY = 410;
  const firstX = 150;
  const step = 270;
  const width = 1280;
  const height = 710;
  const nodes: GraphCanvasNode<OutlineNodeData>[] = [
    { id: "anchor:start", x: 44, y: centralY, data: { kind: "anchor", summary: "", title: "" } },
    { id: "anchor:end", x: Math.max(firstX + 140, firstX + Math.max(0, visible.length - 1) * step + 220), y: centralY, data: { kind: "anchor", summary: "", title: "" } },
  ];
  const edges: OutlineGraph["edges"] = [];

  visible.forEach((entry, index) => {
    nodes.push({
      id: entry.id,
      x: firstX + index * step,
      y: centralY,
      data: {
        act: "act" in entry ? entry.act : undefined,
        actIndex: "actIndex" in entry ? entry.actIndex : undefined,
        kind: entry.kind,
        summary: entry.summary,
        title: entry.title,
        volumeIndex: "volumeIndex" in entry ? entry.volumeIndex : undefined,
      },
    });
    edges.push({
      data: { kind: "progression" },
      id: `spine:${index}`,
      sourceId: index === 0 ? "anchor:start" : visible[index - 1]!.id,
      targetId: entry.id,
    });
  });

  if (visible.length) {
    edges.push({ data: { kind: "progression" }, id: "spine:end", sourceId: visible.at(-1)!.id, targetId: "anchor:end" });
  }

  // Long lines deliberately connect only acts in which that line actually
  // changes. A missing category means "no material movement", not a gap that
  // needs AI-invented story information.
  if (!showVolumes) {
    const visibleActs = visible.flatMap((entry) => (
      entry.kind === "act" && "act" in entry ? [{ act: entry.act, id: entry.id }] : []
    ));
    for (const lineKind of Object.keys(LONG_LINE_META) as PlotTreeLongLineKind[]) {
      const changedActs = visibleActs.filter(({ act }) =>
        (act.longLineChanges ?? []).some((change) => change.kind === lineKind),
      );
      for (let index = 1; index < changedActs.length; index += 1) {
        edges.push({
          data: { kind: "long-line", lineKind },
          id: `long-line:${lineKind}:${changedActs[index - 1]!.id}:${changedActs[index]!.id}`,
          sourceId: changedActs[index - 1]!.id,
          targetId: changedActs[index]!.id,
        });
      }
    }
  }

  return { edges, height, nodes, width };
}

function longLinePath(
  source: GraphCanvasPoint,
  target: GraphCanvasPoint,
  lineKind: PlotTreeLongLineKind,
) {
  const distance = target.x - source.x;
  const lane = LONG_LINE_META[lineKind].lane;
  const controlY = (source.y + target.y) / 2 + lane;
  return `M ${source.x} ${source.y} C ${source.x + distance * 0.3} ${controlY}, ${target.x - distance * 0.3} ${controlY}, ${target.x} ${target.y}`;
}

function nodeClassName({ data }: GraphCanvasNode<OutlineNodeData>) {
  return `kv-story-outline-node kv-story-outline-node--${data.kind}`;
}

export function ProjectOutlineCanvas({ project }: { project: ProjectData }) {
  const router = useRouter();
  const [expandedVolumeIndex, setExpandedVolumeIndex] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const graph = useMemo(
    () => buildStoryOutline(project, expandedVolumeIndex),
    [expandedVolumeIndex, project],
  );
  const scope = expandedVolumeIndex === null ? "overview" : `volume-${expandedVolumeIndex}`;
  const layoutKey = useMemo(
    () => createGraphLayoutKey("story-outline", [project.id, LAYOUT_VERSION, scope]),
    [project.id, scope],
  );
  const [positions, setPositions] = useState<Record<string, GraphCanvasPoint>>({});

  useEffect(() => {
    const defaults = Object.fromEntries(graph.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));
    setPositions(mergeGraphPositions(graph.nodes.map((node) => node.id), loadGraphLayout(layoutKey), (id) => defaults[id] ?? { x: 0, y: 0 }));
  }, [graph.nodes, layoutKey]);

  const nodes = graph.nodes.map((node) => ({ ...node, ...(positions[node.id] ?? {}) }));
  const canvasHeight = useMemo(
    () => Math.max(graph.height, ...nodes.map(({ data, y }) => y + nodeDimensions(data.kind).height / 2 + CANVAS_BOTTOM_SAFE_AREA)),
    [graph.height, nodes],
  );
  const selectedNode = nodes.find((node) => node.id === selectedId) ?? nodes.find((node) => node.data.kind === "act" || node.data.kind === "volume");
  const confirmedActCount = project.plotTree.acts.filter((act) => act.outlineConfirmed).length;
  const selectedAct = selectedNode?.data.act;
  const selectedActChapters = selectedAct
    ? project.chapters.filter((chapter) => chapter.plotTreeActId === selectedAct.id)
    : [];
  const selectedActLongLineChanges = selectedAct?.longLineChanges ?? [];

  function updateNodePosition(id: string, point: GraphCanvasPoint) {
    if (!id.startsWith("anchor:")) setPositions((current) => ({ ...current, [id]: point }));
  }

  function saveNodePosition(id: string, point: GraphCanvasPoint) {
    if (id.startsWith("anchor:")) return;
    updateNodePosition(id, point);
    saveGraphLayout(layoutKey, { ...loadGraphLayout(layoutKey), [id]: point });
  }

  function selectNode(id: string | null) {
    if (!id || id.startsWith("anchor:")) return;
    const node = nodes.find((entry) => entry.id === id);
    if (!node) return;
    if (node.data.kind === "volume" && node.data.volumeIndex !== undefined) {
      setExpandedVolumeIndex(node.data.volumeIndex);
      setSelectedId(null);
      return;
    }
    setSelectedId(id);
  }

  return (
    <section className="kv-story-outline" aria-label="项目画布">
      <div className="kv-story-outline__canvas-wrap">
        <GraphCanvasCore
          ariaLabel="剧情树大纲图"
          className="kv-story-outline__canvas"
          edges={graph.edges}
          logicalMinHeight={canvasHeight}
          logicalMinWidth={graph.width}
          nodeClassName={nodeClassName}
          nodeLabel={({ data }) => data.title}
          nodes={nodes}
          onNodeDoubleClick={(node) => { if (node.data.act) router.push(`/projects/${project.id}/plot-tree?actId=${node.data.act.id}`); }}
          onNodeDragEnd={saveNodePosition}
          onNodeDragMove={updateNodePosition}
          onSelectedNodeChange={selectNode}
          overlay={<div className="kv-story-outline__legend" aria-label="故事长线图例"><strong>故事长线</strong>{(Object.entries(LONG_LINE_META) as Array<[PlotTreeLongLineKind, typeof LONG_LINE_META[PlotTreeLongLineKind]]>).map(([kind, meta]) => <span className={`is-${kind}`} key={kind}>{meta.label}</span>)}</div>}
          renderEdge={({ edge, source, target }) => (
            edge.data.kind === "long-line"
              ? <path className={`kv-story-outline-edge kv-story-outline-edge--${edge.data.lineKind}`} d={longLinePath(source, target, edge.data.lineKind)} />
              : <path className="kv-story-outline-edge kv-story-outline-edge--progression" d={`M ${source.x} ${source.y} L ${target.x} ${target.y}`} />
          )}
          renderNode={({ node: { data } }) => {
            if (data.kind === "anchor") return null;
            const dimensions = nodeDimensions(data.kind);
            return <foreignObject className="kv-story-outline-node__foreign" x={-dimensions.width / 2} y={-dimensions.height / 2} width={dimensions.width} height={dimensions.height}>
              <article className="kv-story-outline-card">
                <span className="kv-story-outline-card__eyebrow">{data.kind === "volume" ? "剧情分卷" : `第 ${(data.actIndex ?? 0) + 1} 幕 · 已确认`}</span>
                <strong>{data.title}</strong>
                <p>{data.summary}</p>
                {data.kind === "act" && data.act ? <><span className="kv-story-outline-card__lines">{(data.act.longLineChanges ?? []).slice(0, 2).map((change) => <i className={`is-${change.kind}`} key={`${change.kind}:${change.title}`}>{change.title}</i>)}</span><small>{`${actRange(data.act)} · 双击编辑大纲`}</small></> : null}
              </article>
            </foreignObject>;
          }}
          selectedNodeId={selectedId}
          svgClassName="kv-story-outline__svg"
          underlay={({ motionReduced }) => <StarfieldBackdrop intensity={Math.max(4, Math.min(14, graph.nodes.length / 3))} motionReduced={motionReduced} />}
        />
        {expandedVolumeIndex !== null ? <button className="kv-story-outline__back" type="button" onClick={() => { setExpandedVolumeIndex(null); setSelectedId(null); }}>返回剧情总览</button> : null}
      </div>

      <div className="kv-story-outline__metrics" aria-label="剧情树统计">
        <span><b>{confirmedActCount}</b>已确认幕</span>
        <span><b>{project.plotTree.acts.length}</b>剧情幕</span>
        <span><b>{project.plotTree.volumes.length}</b>卷</span>
      </div>

      <aside className="kv-story-outline__detail" aria-live="polite">
        <div className="kv-story-outline__detail-summary">
          <span>{selectedNode?.data.kind === "act" ? "当前剧情幕" : "当前节点"}</span>
          <strong>{selectedNode?.data.title || "等待确认剧情幕"}</strong>
          <p>{selectedNode?.data.summary || "确认剧情树中的幕大纲后，会自动同步到这里。"}</p>
        </div>
        {selectedAct ? <div className="kv-story-outline__detail-inspector">
          <section>
            <h2>包含章节</h2>
            {selectedActChapters.length ? <ol>{selectedActChapters.map((chapter) => {
              const chapterNumber = project.chapters.findIndex((entry) => entry.id === chapter.id) + 1;
              return <li key={chapter.id}>第 {chapterNumber} 章 · {chapter.title || "未命名章节"}</li>;
            })}</ol> : <p>已规划 {actRange(selectedAct)}，尚未创建章节工作区。</p>}
          </section>
          <section>
            <h2>本幕长线变化</h2>
            {selectedActLongLineChanges.length ? <ul>{selectedActLongLineChanges.map((change) => <li key={`${change.kind}:${change.title}`}><span className={`is-${change.kind}`}>{LONG_LINE_META[change.kind].label}</span><strong>{change.title}</strong><p>{change.change}</p></li>)}</ul> : <p>本幕没有需要单独标注的长线变化。</p>}
          </section>
        </div> : null}
        {selectedAct ? <Link href={`/projects/${project.id}/plot-tree?actId=${selectedAct.id}`}>打开剧情树</Link> : null}
      </aside>
    </section>
  );
}
