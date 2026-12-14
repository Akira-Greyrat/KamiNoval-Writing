"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { Character } from "@kaminoval/domain";

import { resolveCharacterPortrait } from "../../../../lib/character-portrait";
import {
  createGraphLayoutKey,
  loadGraphLayout,
  saveGraphLayout,
} from "../../../../lib/graph-layout-storage";
import { GraphCanvasCore } from "../graphs/graph-canvas-core";
import { StarfieldBackdrop } from "../graphs/starfield-backdrop";
import type {
  GraphCanvasEdge,
  GraphCanvasNode,
  GraphCanvasPoint,
} from "../graphs/graph-canvas-types";

interface CharacterForceGraphProps {
  characters: Character[];
  initialCharacterId?: string;
  projectId: string;
}

interface GraphCharacter extends Character {
  missing?: boolean;
}

interface GraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  tone: RelationTone;
  intensity: number;
  history: string[];
}

interface LayoutNode extends GraphCharacter {
  x: number;
  y: number;
}

type RelationTone = "family" | "hostile" | "ambiguous" | "neutral";

const NODE_CARD_WIDTH = 232;
const NODE_CARD_HEIGHT = 108;
const NODE_HALF_WIDTH = NODE_CARD_WIDTH / 2;
const NODE_HALF_HEIGHT = NODE_CARD_HEIGHT / 2;
const MIN_WIDTH = 1_260;
const MIN_HEIGHT = 660;
const NODE_HORIZONTAL_GUTTER = 108;
const NODE_VERTICAL_GUTTER = 96;
const NODE_OUTER_MARGIN = 48;
const CARD_RENDER_LIMIT = 180;
const STARFIELD_INTENSITY_LIMIT = 180;

function normalizeRelationTone(type: string): RelationTone {
  const normalized = type.trim().toLowerCase();

  if (
    /(family|parent|child|sibling|spouse|blood|kin|亲|家人|父|母|兄|弟|姐|妹)/i.test(
      normalized,
    )
  ) {
    return "family";
  }

  if (
    /(enemy|rival|antagonist|hostile|opponent|foe|敌|仇|对手|宿敌)/i.test(
      normalized,
    )
  ) {
    return "hostile";
  }

  if (
    /(romance|lover|crush|ambiguous|tension|flirt|暧昧|恋|爱|情愫)/i.test(
      normalized,
    )
  ) {
    return "ambiguous";
  }

  return "neutral";
}

function relationLabel(edge: Pick<GraphEdge, "tone" | "type">) {
  const type = edge.type.trim();

  if (type) {
    return type;
  }

  if (edge.tone === "family") return "亲人";
  if (edge.tone === "hostile") return "敌对";
  if (edge.tone === "ambiguous") return "暧昧";
  return "关系";
}

function createGhostCharacter(targetId: string): GraphCharacter {
  return {
    id: targetId,
    name: targetId.replace(/^character_/, "").replace(/[_-]+/g, " "),
    appearance: "这个关系指向的角色档案暂未出现在当前项目角色列表中。",
    backstory: "",
    behaviorPatterns: [],
    capabilities: [],
    flavorTags: [],
    imagePath: "",
    missing: true,
    motivation: "补齐角色档案后即可跳转详情与时间线。",
    periods: [],
    personality: "档案缺失",
    relationships: [],
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function layoutColumnCount(total: number) {
  if (total <= 1) return 1;

  // Keep a dense graph broad enough that cards still have a dedicated lane.
  // At 1,000 characters this yields 38 columns instead of a 5-column tower.
  return Math.min(48, Math.max(2, Math.ceil(Math.sqrt(total * 1.4))));
}

function minimumLayoutSize(total: number) {
  const columns = layoutColumnCount(total);
  const rows = Math.max(1, Math.ceil(total / columns));

  return {
    height: Math.max(
      MIN_HEIGHT,
      rows * NODE_CARD_HEIGHT +
        Math.max(0, rows - 1) * NODE_VERTICAL_GUTTER +
        NODE_OUTER_MARGIN * 2,
    ),
    width: Math.max(
      MIN_WIDTH,
      columns * NODE_CARD_WIDTH +
        Math.max(0, columns - 1) * NODE_HORIZONTAL_GUTTER +
        NODE_OUTER_MARGIN * 2,
    ),
  };
}

function defaultNodePosition(
  index: number,
  total: number,
  size: { height: number; width: number },
) {
  const columns = layoutColumnCount(total);
  const rows = Math.max(1, Math.ceil(total / columns));
  const column = index % columns;
  const row = Math.floor(index / columns);
  const usableWidth = size.width - NODE_OUTER_MARGIN * 2 - NODE_CARD_WIDTH;
  const usableHeight = size.height - NODE_OUTER_MARGIN * 2 - NODE_CARD_HEIGHT;
  const horizontalStep = columns <= 1 ? 0 : usableWidth / (columns - 1);
  const verticalStep = rows <= 1 ? 0 : usableHeight / (rows - 1);
  const originX = NODE_OUTER_MARGIN + NODE_HALF_WIDTH;
  const originY = NODE_OUTER_MARGIN + NODE_HALF_HEIGHT;

  return {
    x: originX + column * horizontalStep,
    y: originY + row * verticalStep,
  };
}

function initials(name: string) {
  const clean = name.trim();

  if (!clean) {
    return "角";
  }

  const parts = clean.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return clean.slice(0, 2).toUpperCase();
}

function relationKey(sourceId: string, targetId: string, type: string) {
  return [...[sourceId, targetId].sort(), type.trim().toLowerCase()].join("::");
}

function buildGraph(characters: Character[]) {
  const characterById = new Map<string, GraphCharacter>(
    characters.map((character) => [
      character.id,
      {
        ...character,
        imagePath: resolveCharacterPortrait(character),
      },
    ]),
  );
  const edgeByKey = new Map<string, GraphEdge>();

  for (const character of characters) {
    for (const relationship of character.relationships) {
      if (!relationship.targetId || relationship.targetId === character.id) {
        continue;
      }

      if (!characterById.has(relationship.targetId)) {
        characterById.set(
          relationship.targetId,
          createGhostCharacter(relationship.targetId),
        );
      }

      const key = relationKey(
        character.id,
        relationship.targetId,
        relationship.type,
      );
      const existing = edgeByKey.get(key);

      if (existing) {
        existing.intensity = Math.max(
          existing.intensity,
          relationship.intensity || 0.45,
        );
        existing.history = [...existing.history, ...relationship.history]
          .filter(Boolean)
          .slice(0, 4);
        continue;
      }

      edgeByKey.set(key, {
        id: key,
        sourceId: character.id,
        targetId: relationship.targetId,
        type: relationship.type,
        tone: normalizeRelationTone(relationship.type),
        intensity: relationship.intensity || 0.45,
        history: relationship.history.filter(Boolean),
      });
    }
  }

  return {
    edges: Array.from(edgeByKey.values()),
    nodes: Array.from(characterById.values()),
  };
}

function orderCharactersForLayout(
  characters: GraphCharacter[],
  edges: GraphEdge[],
  focusId: string | null,
) {
  const characterById = new Map(
    characters.map((character) => [character.id, character]),
  );
  const neighbours = new Map<string, string[]>();

  for (const character of characters) {
    neighbours.set(character.id, []);
  }

  for (const edge of edges) {
    neighbours.get(edge.sourceId)?.push(edge.targetId);
    neighbours.get(edge.targetId)?.push(edge.sourceId);
  }

  const ordered: GraphCharacter[] = [];
  const visited = new Set<string>();
  const seeds = [...characters]
    .sort((left, right) => {
      const degreeDelta =
        (neighbours.get(right.id)?.length ?? 0) -
        (neighbours.get(left.id)?.length ?? 0);
      return degreeDelta || left.id.localeCompare(right.id);
    })
    .map((character) => character.id);

  if (focusId && characterById.has(focusId)) {
    seeds.unshift(focusId);
  }

  for (const seed of seeds) {
    if (visited.has(seed) || !characterById.has(seed)) continue;

    const queue = [seed];
    visited.add(seed);

    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const id = queue[cursor];
      const character = characterById.get(id);
      if (character) ordered.push(character);

      for (const neighbourId of neighbours.get(id) ?? []) {
        if (!visited.has(neighbourId) && characterById.has(neighbourId)) {
          visited.add(neighbourId);
          queue.push(neighbourId);
        }
      }
    }
  }

  return ordered;
}

function connectedIds(edges: GraphEdge[], focusId?: string | null) {
  const ids = new Set<string>();

  if (!focusId) {
    return ids;
  }

  ids.add(focusId);

  for (const edge of edges) {
    if (edge.sourceId === focusId) ids.add(edge.targetId);
    if (edge.targetId === focusId) ids.add(edge.sourceId);
  }

  return ids;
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
  const x = ((hash % 11) - 5) * 0.08;
  const y = (((hash >> 3) % 13) - 6) * 0.07;
  const rotate = ((hash % 7) - 3) * 0.07;
  const duration = 7.8 + (hash % 7) * 0.42;
  const delay = -((index % 6) * 0.42 + (hash % 5) * 0.11);

  return {
    "--kv-float-rotate": `${rotate}deg`,
    "--kv-float-x": `${x}rem`,
    "--kv-float-y": `${y}rem`,
    animationDelay: `${delay}s`,
    animationDuration: `${duration}s`,
  } as CSSProperties;
}

function cardEdgePoint(
  source: GraphCanvasPoint,
  target: GraphCanvasPoint,
  offset: number,
) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const scale = Math.min(
    NODE_HALF_WIDTH / Math.max(Math.abs(dx), 0.001),
    NODE_HALF_HEIGHT / Math.max(Math.abs(dy), 0.001),
  );

  return {
    x: source.x + dx * scale + (dx / distance) * offset,
    y: source.y + dy * scale + (dy / distance) * offset,
  };
}

function relationPath(source: GraphCanvasPoint, target: GraphCanvasPoint) {
  const start = cardEdgePoint(source, target, 7);
  const end = cardEdgePoint(target, source, 7);
  return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
}

function nodeSummary(node: GraphCharacter) {
  return (
    node.personality.trim() ||
    node.motivation.trim() ||
    node.appearance.trim() ||
    "角色设定待补充。"
  );
}

export function CharacterForceGraph({
  characters,
  initialCharacterId,
  projectId,
}: CharacterForceGraphProps) {
  const router = useRouter();
  const graph = useMemo(() => buildGraph(characters), [characters]);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCharacterId ?? null,
  );
  const focusId = initialCharacterId ?? null;
  const relatedOnly = Boolean(focusId);
  const [size, setSize] = useState({ height: MIN_HEIGHT, width: MIN_WIDTH });
  const [nodes, setNodes] = useState<LayoutNode[]>([]);
  const nodesRef = useRef<LayoutNode[]>([]);
  const draggingIdRef = useRef<string | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const pendingDraggedNodeRef = useRef<{
    id: string;
    point: GraphCanvasPoint;
  } | null>(null);
  const pinnedIdsRef = useRef(new Set<string>());
  const layoutKey = useMemo(
    // The prior force-directed coordinates can contain overlapping cards.
    // Start this collision-safe layout in a fresh namespace while keeping
    // every subsequent user drag persisted under the new layout version.
    () => createGraphLayoutKey("character-v2", [projectId]),
    [projectId],
  );

  const visibleIds = useMemo(() => {
    if (!relatedOnly || !focusId) {
      return new Set(graph.nodes.map((node) => node.id));
    }

    return connectedIds(graph.edges, focusId);
  }, [focusId, graph.edges, graph.nodes, relatedOnly]);

  const visibleEdges = useMemo(
    () =>
      graph.edges.filter(
        (edge) =>
          visibleIds.has(edge.sourceId) && visibleIds.has(edge.targetId),
      ),
    [graph.edges, visibleIds],
  );

  const visibleCharacters = useMemo(
    () => graph.nodes.filter((node) => visibleIds.has(node.id)),
    [graph.nodes, visibleIds],
  );
  const layoutCharacters = useMemo(
    () => orderCharactersForLayout(visibleCharacters, visibleEdges, focusId),
    [focusId, visibleCharacters, visibleEdges],
  );
  const layoutMinimumSize = useMemo(
    () => minimumLayoutSize(visibleCharacters.length),
    [visibleCharacters.length],
  );
  const isDenseGraph = visibleCharacters.length > CARD_RENDER_LIMIT;
  const relationshipCountById = useMemo(() => {
    const counts = new Map<string, number>();

    for (const edge of visibleEdges) {
      counts.set(edge.sourceId, (counts.get(edge.sourceId) ?? 0) + 1);
      counts.set(edge.targetId, (counts.get(edge.targetId) ?? 0) + 1);
    }

    return counts;
  }, [visibleEdges]);
  const cardNodeIds = useMemo(() => {
    if (!isDenseGraph) {
      return new Set(layoutCharacters.map((character) => character.id));
    }

    const ids = new Set(
      layoutCharacters
        .slice(0, CARD_RENDER_LIMIT)
        .map((character) => character.id),
    );
    const detailIds = [selectedId, focusId].filter((id): id is string =>
      Boolean(id),
    );

    for (const id of detailIds) ids.add(id);

    for (const edge of visibleEdges) {
      if (ids.size >= CARD_RENDER_LIMIT + 24) break;
      if (detailIds.includes(edge.sourceId)) ids.add(edge.targetId);
      if (detailIds.includes(edge.targetId)) ids.add(edge.sourceId);
    }

    return ids;
  }, [focusId, isDenseGraph, layoutCharacters, selectedId, visibleEdges]);

  useEffect(
    () => () => {
      if (dragFrameRef.current !== null) {
        window.cancelAnimationFrame(dragFrameRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const previous = new Map(nodesRef.current.map((node) => [node.id, node]));
    const stored = loadGraphLayout(layoutKey);
    const nextNodes = layoutCharacters.map((character, index): LayoutNode => {
      const existing = previous.get(character.id);

      if (existing && pinnedIdsRef.current.has(character.id)) {
        return {
          ...character,
          x: clamp(
            existing.x,
            NODE_HALF_WIDTH + 20,
            size.width - NODE_HALF_WIDTH - 20,
          ),
          y: clamp(
            existing.y,
            NODE_HALF_HEIGHT + 20,
            size.height - NODE_HALF_HEIGHT - 20,
          ),
        };
      }

      const storedPoint = stored[character.id];

      if (storedPoint) {
        return {
          ...character,
          x: clamp(
            storedPoint.x,
            NODE_HALF_WIDTH + 20,
            size.width - NODE_HALF_WIDTH - 20,
          ),
          y: clamp(
            storedPoint.y,
            NODE_HALF_HEIGHT + 20,
            size.height - NODE_HALF_HEIGHT - 20,
          ),
        };
      }

      const seeded = defaultNodePosition(index, layoutCharacters.length, size);

      return {
        ...character,
        x: clamp(
          seeded.x,
          NODE_HALF_WIDTH + NODE_OUTER_MARGIN,
          size.width - NODE_HALF_WIDTH - NODE_OUTER_MARGIN,
        ),
        y: clamp(
          seeded.y,
          NODE_HALF_HEIGHT + NODE_OUTER_MARGIN,
          size.height - NODE_HALF_HEIGHT - NODE_OUTER_MARGIN,
        ),
      };
    });

    nodesRef.current = nextNodes;
    setNodes(nextNodes);
    pinnedIdsRef.current = new Set([
      ...[...pinnedIdsRef.current].filter((id) => visibleIds.has(id)),
      ...Object.keys(stored).filter((id) => visibleIds.has(id)),
    ]);
  }, [
    focusId,
    layoutKey,
    layoutCharacters,
    size.height,
    size.width,
    visibleIds,
  ]);

  function applyDraggedNode(id: string, point: GraphCanvasPoint) {
    const next = nodesRef.current.map((node) =>
      node.id === id
        ? {
            ...node,
            x: clamp(
              point.x,
              NODE_HALF_WIDTH + 20,
              size.width - NODE_HALF_WIDTH - 20,
            ),
            y: clamp(
              point.y,
              NODE_HALF_HEIGHT + 20,
              size.height - NODE_HALF_HEIGHT - 20,
            ),
          }
        : node,
    );
    nodesRef.current = next;
    setNodes(next);
    return next;
  }

  function scheduleDraggedNodeUpdate(id: string, point: GraphCanvasPoint) {
    pendingDraggedNodeRef.current = { id, point };

    if (dragFrameRef.current !== null) {
      return;
    }

    dragFrameRef.current = window.requestAnimationFrame(() => {
      dragFrameRef.current = null;
      const pending = pendingDraggedNodeRef.current;
      pendingDraggedNodeRef.current = null;
      if (pending) {
        applyDraggedNode(pending.id, pending.point);
      }
    });
  }

  function finishNodeDrag(id: string, point: GraphCanvasPoint) {
    if (dragFrameRef.current !== null) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    pendingDraggedNodeRef.current = null;
    const next = applyDraggedNode(id, point);
    pinnedIdsRef.current.add(id);
    draggingIdRef.current = null;
    const stored = loadGraphLayout(layoutKey);
    const dragged = next.find((node) => node.id === id);

    if (!dragged) return;

    saveGraphLayout(layoutKey, {
      ...stored,
      [id]: { x: dragged.x, y: dragged.y },
    });
  }

  function openCharacter(node: GraphCharacter) {
    if (!node.missing) {
      router.push(`/projects/${projectId}/characters?characterId=${node.id}`);
    }
  }

  const canvasNodes: GraphCanvasNode<LayoutNode>[] = nodes.map((node) => ({
    data: node,
    id: node.id,
    x: node.x,
    y: node.y,
  }));
  const canvasEdges: GraphCanvasEdge<GraphEdge>[] = visibleEdges.map(
    (edge) => ({
      data: edge,
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
    }),
  );
  const selectedCharacter = selectedId
    ? (nodes.find((node) => node.id === selectedId) ?? null)
    : null;
  const selectedRelationships = selectedCharacter
    ? visibleEdges.filter(
        (edge) =>
          edge.sourceId === selectedCharacter.id ||
          edge.targetId === selectedCharacter.id,
      )
    : [];

  return (
    <div className="kv-relation-graph kv-relation-graph--cards">
      <GraphCanvasCore
        ariaLabel="角色关系力导向图"
        className="kv-relation-graph__canvas"
        edges={canvasEdges}
        logicalMinHeight={layoutMinimumSize.height}
        logicalMinWidth={layoutMinimumSize.width}
        nodeClassName={({ data: node }) =>
          `kv-relation-node${node.id === selectedId ? " is-active" : ""}${node.id === focusId ? " is-focused" : ""}${node.missing ? " is-missing" : ""}`
        }
        nodeLabel={({ data: node }) => node.name || node.id}
        nodes={canvasNodes}
        onNodeDoubleClick={({ data: node }) => openCharacter(node)}
        onNodeDragEnd={finishNodeDrag}
        onNodeDragMove={scheduleDraggedNodeUpdate}
        onNodeDragStart={(id) => {
          draggingIdRef.current = id;
        }}
        onSelectedNodeChange={setSelectedId}
        onSizeChange={setSize}
        renderEdge={({ edge: { data: edge }, selected, source, target }) => {
          const path = relationPath(source, target);

          if (isDenseGraph) {
            return (
              <g
                className={`kv-relation-edge kv-relation-edge--${edge.tone}${selected ? " is-highlighted" : ""} kv-relation-edge--dense`}
              >
                <path className="kv-relation-edge__line" d={path} />
              </g>
            );
          }

          const midX = (source.x + target.x) / 2;
          const midY = (source.y + target.y) / 2;

          return (
            <g
              className={`kv-relation-edge kv-relation-edge--${edge.tone}${selected ? " is-highlighted" : ""}`}
            >
              <path className="kv-relation-edge__glow" d={path} />
              <path className="kv-relation-edge__line" d={path} />
              <text x={midX} y={midY - 12}>
                {relationLabel(edge)}
              </text>
            </g>
          );
        }}
        renderNode={({ index, motionReduced, node: { data: node } }) => {
          const showCard = cardNodeIds.has(node.id);

          if (!showCard) {
            return (
              <circle
                className="kv-relation-node__overview-marker"
                r={node.id === selectedId ? 9 : 5}
                aria-hidden="true"
              />
            );
          }

          const hasImage = Boolean(node.imagePath?.trim()) && !node.missing;
          const relationshipCount = relationshipCountById.get(node.id) ?? 0;

          return (
            <foreignObject
              className="kv-relation-node__foreign"
              x={-NODE_HALF_WIDTH}
              y={-NODE_HALF_HEIGHT}
              width={NODE_CARD_WIDTH}
              height={NODE_CARD_HEIGHT}
            >
              <div
                className="kv-relation-node__float"
                style={
                  motionReduced || isDenseGraph
                    ? undefined
                    : floatingStyleForNode(node.id, index)
                }
              >
                <div
                  className="kv-relation-node-card"
                  title={node.name || node.id}
                >
                  <span
                    className="kv-relation-node-card__portrait"
                    aria-hidden="true"
                  >
                    {hasImage ? (
                      <img src={node.imagePath} alt="" />
                    ) : (
                      <b>{initials(node.name || node.id)}</b>
                    )}
                  </span>
                  <span className="kv-relation-node-card__content">
                    <strong className="kv-relation-node-card__name">
                      {node.name || node.id}
                    </strong>
                    <span className="kv-relation-node-card__meta">
                      {node.missing
                        ? "待补角色档案"
                        : `${relationshipCount} 条关联`}
                    </span>
                    <span className="kv-relation-node-card__summary">
                      {nodeSummary(node)}
                    </span>
                  </span>
                </div>
              </div>
            </foreignObject>
          );
        }}
        selectedNodeId={selectedId}
        svgClassName="kv-relation-graph__svg"
        underlay={({ motionReduced: canvasMotionReduced }) => (
          <>
            <StarfieldBackdrop
              intensity={Math.min(
                STARFIELD_INTENSITY_LIMIT,
                visibleEdges.length + visibleCharacters.length / 2,
              )}
              motionReduced={canvasMotionReduced || isDenseGraph}
            />
            <div className="kv-relation-graph__scanline" aria-hidden="true" />
          </>
        )}
      />
      <aside
        className={[
          "kv-relation-card",
          "kv-relation-card--compact",
          "kv-relation-card--below",
          selectedCharacter ? "" : "kv-relation-card--empty",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="角色关系图谱详情"
      >
        {selectedCharacter ? (
          <>
            <div className="kv-relation-card__head">
              <span>{selectedCharacter.missing ? "待补档案" : "角色档案"}</span>
              <strong>{selectedCharacter.name || selectedCharacter.id}</strong>
            </div>
            <div className="kv-relation-card__body">
              {selectedCharacter.imagePath && !selectedCharacter.missing ? (
                <img
                  src={selectedCharacter.imagePath}
                  alt=""
                  className="kv-relation-card__portrait"
                />
              ) : (
                <div
                  className="kv-relation-card__portrait kv-relation-card__portrait--fallback"
                  aria-hidden="true"
                >
                  {initials(selectedCharacter.name || selectedCharacter.id)}
                </div>
              )}
              <p>
                {selectedCharacter.appearance ||
                  selectedCharacter.personality ||
                  "暂无角色摘要。"}
              </p>
            </div>
            <div className="kv-relation-card__details">
              <section>
                <span>外观</span>
                <p>{selectedCharacter.appearance || "暂无外观记录。"}</p>
              </section>
              <section>
                <span>性格</span>
                <p>{selectedCharacter.personality || "暂无性格记录。"}</p>
              </section>
              <section>
                <span>核心驱动</span>
                <p>{selectedCharacter.motivation || "暂无动机记录。"}</p>
              </section>
              <section>
                <span>背景</span>
                <p>{selectedCharacter.backstory || "暂无背景故事。"}</p>
              </section>
              {selectedRelationships.length > 0 ? (
                <section>
                  <span>关系线索</span>
                  <p>
                    {selectedRelationships
                      .map((edge) => edge.history[0] || relationLabel(edge))
                      .filter(Boolean)
                      .slice(0, 2)
                      .join(" / ")}
                  </p>
                </section>
              ) : null}
              <div>
                <dt>关系</dt>
                <dd>{selectedRelationships.length}</dd>
              </div>
              <div>
                <dt>时期</dt>
                <dd>{selectedCharacter.periods.length}</dd>
              </div>
              <div>
                <dt>能力</dt>
                <dd>{selectedCharacter.capabilities.length}</dd>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openCharacter(selectedCharacter)}
              disabled={selectedCharacter.missing}
            >
              查看详情 / 时间线
            </button>
          </>
        ) : (
          <>
            <div className="kv-relation-card__head">
              <span>Selection</span>
              <strong>点击角色卡片查看详情</strong>
            </div>
            <p>详情显示在画布下方，不再遮挡星图空间。</p>
          </>
        )}
      </aside>
    </div>
  );
}
