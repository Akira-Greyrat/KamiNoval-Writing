import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GraphCanvasCore } from "../app/projects/[projectId]/graphs/graph-canvas-core";
import {
  clampGraphScale,
  formatGraphTransform,
  isGraphNodeActivationKey,
} from "../app/projects/[projectId]/graphs/use-graph-viewport";

const webRoot = join(__dirname, "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

describe("graph canvas viewport helpers", () => {
  it("clamps zoom to a usable inclusive range", () => {
    expect(clampGraphScale(0.1)).toBe(0.45);
    expect(clampGraphScale(0.45)).toBe(0.45);
    expect(clampGraphScale(1.25)).toBe(1.25);
    expect(clampGraphScale(2.4)).toBe(2.4);
    expect(clampGraphScale(9)).toBe(2.4);
  });

  it("formats translation before scale for SVG viewport coordinates", () => {
    expect(formatGraphTransform({ x: 12.5, y: -8 }, 1.2)).toBe(
      "translate(12.5 -8) scale(1.2)",
    );
  });

  it("recognizes only keyboard keys that activate a focused node", () => {
    expect(isGraphNodeActivationKey("Enter")).toBe(true);
    expect(isGraphNodeActivationKey(" ")).toBe(true);
    expect(isGraphNodeActivationKey("Spacebar")).toBe(true);
    expect(isGraphNodeActivationKey("Escape")).toBe(false);
  });

  it("ends a drag at the latest pointer-derived graph point", () => {
    const viewport = source(
      "app/projects/[projectId]/graphs/use-graph-viewport.ts",
    );

    expect(viewport).toMatch(/point\?: GraphCanvasPoint/);
    expect(viewport).toMatch(/session\.point =/);
    expect(viewport).toMatch(/onNodeDragEnd\?\.\(session\.id, session\.point/);
  });
});

describe("GraphCanvasCore contract", () => {
  it("renders the SVG as a labelled interactive group without hiding node buttons", () => {
    const markup = renderToStaticMarkup(
      createElement(GraphCanvasCore, {
        ariaLabel: "Relationship graph",
        edges: [],
        nodes: [{ data: { label: "Ada" }, id: "ada", x: 12, y: 24 }],
        onSelectedNodeChange: () => undefined,
        renderEdge: () => null,
        renderNode: ({ node }) => createElement("text", null, node.id),
        selectedNodeId: "ada",
        showViewportControls: false,
      }),
    );

    expect(markup).toContain('role="group"');
    expect(markup).not.toContain('role="img"');
    expect(markup).toContain('role="button"');
    expect(markup).toContain('aria-pressed="true"');
  });

  it("passes reduced-motion state into render slots at runtime", () => {
    const markup = renderToStaticMarkup(
      createElement(GraphCanvasCore, {
        ariaLabel: "Relationship graph",
        edges: [],
        nodes: [{ data: { label: "Ada" }, id: "ada", x: 12, y: 24 }],
        onSelectedNodeChange: () => undefined,
        renderEdge: () => null,
        renderNode: ({ motionReduced }) =>
          createElement("text", null, motionReduced ? "reduced" : "animated"),
        selectedNodeId: null,
        showViewportControls: false,
        underlay: ({ motionReduced }) =>
          createElement("span", null, motionReduced ? "static" : "live"),
      }),
    );

    expect(markup).toContain("live");
    expect(markup).toContain("animated");
  });

  it("exports generic node and edge types with graph identity and coordinates", () => {
    const types = source(
      "app/projects/[projectId]/graphs/graph-canvas-types.ts",
    );

    expect(types).toMatch(/export interface GraphCanvasNode<TData>/);
    expect(types).toMatch(/export interface GraphCanvasEdge<TEdge>/);
    expect(types).toMatch(/id: string/);
    expect(types).toMatch(/sourceId: string/);
    expect(types).toMatch(/targetId: string/);
    expect(types).toMatch(/x: number/);
    expect(types).toMatch(/y: number/);
  });

  it("exposes rendering, selection, drag, accessibility, and motion contracts", () => {
    const core = source(
      "app/projects/[projectId]/graphs/graph-canvas-core.tsx",
    );
    const viewport = source(
      "app/projects/[projectId]/graphs/use-graph-viewport.ts",
    );

    for (const prop of [
      "ariaLabel",
      "nodes",
      "edges",
      "selectedNodeId",
      "onSelectedNodeChange",
      "onNodeDragEnd",
      "onNodeDoubleClick",
      "renderNode",
      "renderEdge",
    ]) {
      expect(core).toContain(prop);
    }

    expect(viewport).toMatch(/ResizeObserver/);
    expect(core).toMatch(/tabIndex=\{0\}/);
    expect(core).toMatch(/onKeyDown=/);
    expect(core).toMatch(/data-reduced-motion=/);
    expect(core).toMatch(/role="group"/);
    expect(core).not.toMatch(/role="img"/);
    expect(viewport).toMatch(/setPointerCapture/);
    expect(core).toMatch(/onWheel=\{viewport\.handleWheel\}/);
    expect(core).toMatch(/viewport\.zoomIn/);
    expect(core).toMatch(/viewport\.zoomOut/);
  });
});

describe("character relation graph migration", () => {
  it("renders through GraphCanvasCore while retaining business graph features", () => {
    const relationGraph = source(
      "app/projects/[projectId]/relations/character-force-graph.tsx",
    );

    expect(relationGraph).toMatch(/import \{ GraphCanvasCore \}/);
    expect(relationGraph).toMatch(/import \{ StarfieldBackdrop \}/);
    expect(relationGraph).toMatch(/<GraphCanvasCore/);
    expect(relationGraph).toMatch(/function buildGraph/);
    expect(relationGraph).not.toMatch(/function StarfieldBackdrop/);
    expect(relationGraph).toMatch(/relatedOnly/);
    expect(relationGraph).toMatch(/router\.push/);
  });

  it("delegates generic viewport interactions and persists dragged positions", () => {
    const relationGraph = source(
      "app/projects/[projectId]/relations/character-force-graph.tsx",
    );

    for (const duplicate of [
      "function beginPan",
      "function pointFromEvent",
      "function moveDraggedNode",
      "function endDrag",
      "panningRef",
      "panRef",
      "svgRef",
      "containerRef",
    ]) {
      expect(relationGraph).not.toContain(duplicate);
    }

    expect(relationGraph).toMatch(/createGraphLayoutKey\("character-v2", \[projectId\]\)/);
    expect(relationGraph).toMatch(/loadGraphLayout/);
    expect(relationGraph).toMatch(/saveGraphLayout/);
    expect(relationGraph).toMatch(/onNodeDragEnd=/);
  });

  it("forwards reduced-motion state to the graph rendering slots", () => {
    const relationGraph = source(
      "app/projects/[projectId]/relations/character-force-graph.tsx",
    );

    const starfield = source(
      "app/projects/[projectId]/graphs/starfield-backdrop.tsx",
    );

    expect(starfield).toMatch(/function StarfieldBackdrop\(\{[\s\S]*motionReduced/);
    expect(starfield).toMatch(/if \(motionReduced\) \{\s*renderer\.render\(scene, camera\);/);
    expect(relationGraph).toMatch(/renderNode=\{\(\{ index, motionReduced,/);
    expect(relationGraph).toMatch(/motionReduced \|\| isDenseGraph/);
    expect(relationGraph).toMatch(/underlay=\{\(\{ motionReduced: canvasMotionReduced \}\)/);
  });
});
