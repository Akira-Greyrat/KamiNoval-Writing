import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChapterSceneGraph as ChapterSceneGraphView } from "../app/projects/[projectId]/scenes/chapter-scene-graph";
import { buildScenesModeHref } from "./inline-snowflake-workbench";
import {
  buildChapterSceneGraph,
  createChapterSceneGraphLayoutKey,
  createChapterSceneGraphLayoutSeed,
  excerptChapterSceneText,
} from "./chapter-scene-graph";

const webRoot = join(__dirname, "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

function createProject() {
  return {
    id: "project-1",
    name: "A Story",
    chapters: [
      {
        id: "chapter-1",
        title: "Opening",
        summary: "The story begins in the undercity.",
        sceneIds: ["scene-1", "scene-2"],
      },
    ],
    scenes: [
      {
        id: "scene-1",
        title: "Market chase",
        chapterId: "chapter-1",
        locationId: "loc-1",
        context: "Kai follows a signal through the rain market.",
        conflict: "The guard spots Kai before the exchange is complete.",
        enrichment: {
          goal: "Find the courier",
          obstacle: "Too many watchers",
          turn: "A friend betrays the route",
          outcome: "Kai escapes with a partial clue",
        },
        characterIds: ["char-1"],
        dialoguePlan: {
          nodes: [{ id: "beat-1", characterId: "char-2" }],
        },
      },
      {
        id: "scene-2",
        title: "Rooftop oath",
        chapterId: "chapter-1",
        location: "Rain Market",
        context: "",
        characters: [{ characterId: "char-1" }, "char-3"],
      },
    ],
    characters: [
      {
        id: "char-1",
        name: "Kai",
        personality: "Restless courier.",
        motivation: "Protect the map.",
      },
      {
        id: "char-2",
        name: "Mira",
        personality: "Careful informant.",
        motivation: "Keep her secret.",
      },
    ],
    locations: [
      {
        id: "loc-1",
        name: "Rain Market",
        description: "A neon bazaar below the old rail.",
        atmosphere: "Humid and loud.",
      },
    ],
  };
}

describe("buildChapterSceneGraph", () => {
  it("emits scene, character, and location nodes with typed scene edges", () => {
    const graph = buildChapterSceneGraph(createProject(), {
      chapterId: "chapter-1",
    });

    expect(graph.nodes.map((node) => [node.id, node.data.kind])).toEqual([
      ["scene:scene-1", "scene"],
      ["scene:scene-2", "scene"],
      ["character:char-1", "character"],
      ["character:char-2", "character"],
      ["character:char-3", "character"],
      ["location:loc-1", "location"],
    ]);
    expect(graph.edges.map((edge) => [edge.id, edge.data.type])).toEqual([
      ["scene-sequence:scene-1:scene-2", "scene-sequence"],
      ["scene-character:scene-1:char-1", "scene-character"],
      ["scene-character:scene-1:char-2", "scene-character"],
      ["scene-location:scene-1:loc-1", "scene-location"],
      ["scene-character:scene-2:char-1", "scene-character"],
      ["scene-character:scene-2:char-3", "scene-character"],
      ["scene-location:scene-2:loc-1", "scene-location"],
    ]);
    expect(graph.nodes.find((node) => node.id === "scene:scene-1")?.data).toMatchObject({
      chapterId: "chapter-1",
      chapterTitle: "Opening",
      excerpt: "Find the courier",
      summary: "Find the courier",
      title: "Market chase",
    });
    expect(graph.nodes.find((node) => node.id === "character:char-3")?.data).toMatchObject({
      missing: true,
      title: "char-3",
    });
    expect(graph.nodes.find((node) => node.id === "scene:scene-1")).toMatchObject({
      x: 410,
      y: 267.08,
    });
    expect(
      graph.nodes
        .filter((node) => node.data.kind === "character")
        .every((node) => node.y < 310),
    ).toBe(true);
    expect(
      graph.nodes
        .filter((node) => node.data.kind === "location")
        .every((node) => node.y > 310),
    ).toBe(true);
  });

  it("uses deterministic fallback positions and handles missing project fields", () => {
    const sparseProject = {
      id: "project-2",
      scenes: [{ id: "lonely", title: "", context: "Only one card.", characters: [] }],
    };

    const first = buildChapterSceneGraph(sparseProject);
    const second = buildChapterSceneGraph(sparseProject);

    expect(first).toEqual(second);
    expect(first.nodes).toHaveLength(1);
    expect(first.nodes[0]).toMatchObject({
      data: {
        excerpt: "Only one card.",
        kind: "scene",
        summary: "Only one card.",
        title: "Untitled scene 1",
      },
      id: "scene:lonely",
      x: 410,
      y: 310,
    });
    expect(buildChapterSceneGraph({ id: "empty" })).toEqual({ edges: [], nodes: [] });
  });

  it("uses inline chapter scenes when a project has no top-level scenes", () => {
    const graph = buildChapterSceneGraph({
      chapters: [
        {
          id: "chapter-inline",
          title: "Inline chapter",
          scenes: [
            {
              id: "inline-scene",
              title: "Inline scene",
              locationIds: ["inline-location"],
              characterIds: ["inline-character"],
            },
          ],
        },
      ],
    });

    expect(graph.nodes.map((node) => node.id)).toEqual([
      "scene:inline-scene",
      "character:inline-character",
      "location:inline-location",
    ]);
    expect(graph.edges.map((edge) => edge.data.type)).toEqual([
      "scene-character",
      "scene-location",
    ]);
  });

  it("links object locationIds refs to existing locations by locationId", () => {
    const graph = buildChapterSceneGraph({
      locations: [{ id: "loc-1", name: "Known place" }],
      scenes: [
        {
          id: "scene-with-location-object",
          title: "Object location ref",
          locationIds: [{ locationId: "loc-1" }],
        },
      ],
    });

    expect(graph.nodes.find((node) => node.id === "location:loc-1")?.data).toMatchObject({
      kind: "location",
      missing: false,
      title: "Known place",
    });
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        data: { label: "Location", type: "scene-location" },
        id: "scene-location:scene-with-location-object:loc-1",
        sourceId: "scene:scene-with-location-object",
        targetId: "location:loc-1",
      }),
    );
  });

  it("links object location refs to existing locations by title", () => {
    const graph = buildChapterSceneGraph({
      locations: [{ id: "loc-1", name: "Rain Market" }],
      scenes: [
        {
          id: "scene-with-location-title-object",
          title: "Object location title ref",
          location: { name: "Rain Market" },
        },
      ],
    });
    const locationNodes = graph.nodes.filter((node) => node.data.kind === "location");

    expect(locationNodes.map((node) => node.id)).toEqual(["location:loc-1"]);
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        data: { label: "Location", type: "scene-location" },
        id: "scene-location:scene-with-location-title-object:loc-1",
        sourceId: "scene:scene-with-location-title-object",
        targetId: "location:loc-1",
      }),
    );
  });

  it("keeps non-Latin free-text missing locations distinct", () => {
    const first = buildChapterSceneGraph({
      scenes: [
        { id: "scene-rain", title: "Rain market", location: "雨市" },
        { id: "scene-tower", title: "Ruined tower", location: "废塔" },
      ],
    });
    const second = buildChapterSceneGraph({
      scenes: [
        { id: "scene-rain", title: "Rain market", location: "雨市" },
        { id: "scene-tower", title: "Ruined tower", location: "废塔" },
      ],
    });
    const locationNodes = first.nodes.filter((node) => node.data.kind === "location");
    const locationEdges = first.edges.filter(
      (edge) => edge.data.type === "scene-location",
    );

    expect(first).toEqual(second);
    expect(locationNodes.map((node) => node.data.title)).toEqual(["雨市", "废塔"]);
    expect(new Set(locationNodes.map((node) => node.id)).size).toBe(2);
    expect(locationNodes.every((node) => node.id !== "location:location")).toBe(true);
    expect(new Set(locationEdges.map((edge) => edge.targetId)).size).toBe(2);
  });

  it("creates chapter-aware layout storage keys", () => {
    expect(createChapterSceneGraphLayoutKey("project 1", "chapter/1")).toBe(
      "kaminoval:graph-layout:chapter-scene:project%201:chapter%2F1",
    );
    expect(createChapterSceneGraphLayoutKey("project 1")).toBe(
      "kaminoval:graph-layout:chapter-scene:project%201:all",
    );
  });

  it("creates stable layout seeds for shared canvas position merging", () => {
    const seed = createChapterSceneGraphLayoutSeed(["project-1"]);

    expect(seed("scene:scene-1", 0)).toEqual(seed("scene:scene-1", 0));
    expect(seed("character:char-1", 1)).not.toEqual(seed("location:loc-1", 1));
  });

  it("truncates excerpts and supplies a blank fallback", () => {
    expect(excerptChapterSceneText("")).toBe("No scene summary yet.");
    expect(excerptChapterSceneText("  short text  ", 20)).toBe("short text");
    expect(excerptChapterSceneText("x".repeat(80), 24)).toBe(`${"x".repeat(21)}...`);
  });
});

describe("ChapterSceneGraph component contract", () => {
  it("renders the accessible graph canvas with scene, character, and location nodes", () => {
    const markup = renderToStaticMarkup(
      createElement(ChapterSceneGraphView, {
        chapterId: "chapter-1",
        project: createProject(),
        projectId: "project-1",
      }),
    );

    expect(markup).toContain('aria-label="Chapter scene graph"');
    expect(markup).toContain('role="group"');
    expect(markup).toContain('role="button"');
    expect(markup).toContain("kv-chapter-scene-graph__canvas");
    expect(markup).toContain("kv-chapter-scene-graph__grid");
    expect(markup).toContain('aria-label="Scene: Market chase"');
    expect(markup).toContain('aria-label="Character: Kai"');
    expect(markup).toContain('aria-label="Location: Rain Market"');
    expect(markup).not.toContain("No chapter scenes to graph yet.");
    expect(markup).not.toContain("kv-overview-orbit-card");
    expect(markup).not.toContain("kv-overview-stage-location-card");
    expect(markup).not.toContain("kv-overview-project-card");
  });

  it("renders an explicit empty state when the chapter has no scene graph nodes", () => {
    const markup = renderToStaticMarkup(
      createElement(ChapterSceneGraphView, {
        chapterId: "chapter-empty",
        project: createProject(),
        projectId: "project-1",
      }),
    );

    expect(markup).toContain("kv-chapter-scene-graph__empty");
    expect(markup).toContain("No chapter scenes to graph yet.");
    expect(markup).not.toContain("kv-chapter-scene-graph__canvas");
  });

  it("uses the shared graph canvas and persisted layout helpers", () => {
    const component = source(
      "app/projects/[projectId]/scenes/chapter-scene-graph.tsx",
    );

    expect(component).toMatch(/"use client"/);
    expect(component).toMatch(/import \{ GraphCanvasCore \}/);
    expect(component).toMatch(/buildChapterSceneGraph/);
    expect(component).toMatch(/CHAPTER_SCENE_LAYOUT_VERSION/);
    expect(component).toMatch(/createChapterSceneGraphLayoutKey\(\s*projectId,/);
    expect(component).toMatch(/\$\{chapterId \?\? "all"\}:\$\{CHAPTER_SCENE_LAYOUT_VERSION\}/);
    expect(component).not.toMatch(/createGraphLayoutKey\("chapter-scene", \[projectId\]\)/);
    expect(component).toMatch(/loadGraphLayout/);
    expect(component).toMatch(/saveGraphLayout/);
    expect(component).toMatch(/mergeGraphPositions/);
    expect(component).toMatch(/\.\.\.loadGraphLayout\(layoutKey\)/);
    expect(component).toMatch(/onNodeDragEnd=/);
    expect(component).toMatch(/kv-chapter-scene-node__float/);
    expect(component).toMatch(/floatingStyleForNode/);
    expect(component).toMatch(/import \{ StarfieldBackdrop \}/);
    expect(component).toMatch(/<StarfieldBackdrop/);
    expect(component).not.toMatch(/onMouseEnter=/);
    expect(component).toMatch(/renderEdge=/);
    expect(component).toMatch(/renderNode=/);
  });

  it("keeps the project outline route wired to the canvas mode", () => {
    const page = source("app/projects/[projectId]/scenes/page.tsx");

    expect(
      buildScenesModeHref({
        projectId: "project_demo",
        chapterId: "chapter_1",
        mode: "chapter",
      }),
    ).toBe("/projects/project_demo/scenes?chapter=chapter_1&mode=chapter");
    expect(page).toMatch(
      /\{workbenchState\.mode === "snowflake" \? \([\s\S]*?\) : \(\s*<ProjectOutlineCanvas project=\{project\} \/>\s*\)\}/u,
    );
    expect(page).not.toContain('aria-label="篇章工作模式"');
    expect(page).not.toContain('kv-scenes-mode-switch');
    expect(page).toMatch(/const chapterWorkbenchHref = buildScenesModeHref\(\{\s*projectId: project\.id,\s*mode: "chapter"/);
    expect(page).toContain("<ProjectOutlineCanvas project={project} />");
  });

  it("renders one structured project outline instead of a per-chapter draggable canvas", () => {
    const page = source("app/projects/[projectId]/scenes/page.tsx");
    const styles = source("app/globals.css");
    const sidebar = source("app/projects/[projectId]/kun-project-sidebar.tsx");

    expect(page).toMatch(/import \{ ProjectOutlineCanvas \} from "\.\/project-outline-canvas"/);
    expect(page).toContain("<ProjectOutlineCanvas project={project} />");
    expect(page).not.toContain("<ChapterSceneGraph");
    expect(sidebar).toContain('label="项目画布"');
    expect(sidebar).toContain('href={canvasHref(project)}');
    expect(sidebar).not.toContain("canvasHref(project, chapter.id)");
    expect(page).not.toContain("ChapterCanvasViewport");
    expect(page).not.toContain("kv-overview-orbit-card");
    expect(page).not.toContain("kv-overview-stage-location-card");
    expect(page).not.toContain("kv-overview-project-card");
    expect(styles).not.toContain("kv-overview-orbit-card");
    expect(styles).not.toContain("kv-overview-stage-location-card");
    expect(styles).not.toContain("kv-overview-project-card");
    expect(styles).not.toContain("kv-overview-canvas-board");
    expect(styles).not.toContain("kv-overview-canvas__atlas");
    expect(styles).not.toContain("kv-overview-studio");
    expect(styles).not.toContain("kv-overview-character-rail");
    expect(styles).not.toContain("kv-overview-stage--chapter");
    expect(styles).not.toContain("kv-overview-stage__orbit");
    expect(styles).not.toContain("kv-overview-stage__locations");
    expect(styles).not.toContain("kv-overview-stage__lines");
    expect(styles).not.toContain(
      ".kv-project-workbench--chapter .kv-overview-stage-focus",
    );
    expect(
      existsSync(
        join(webRoot, "app/projects/[projectId]/scenes/chapter-canvas-viewport.tsx"),
      ),
    ).toBe(false);
    expect(styles).toContain(".kv-project-outline-canvas");
    expect(styles).toContain(".kv-project-outline-canvas__chapters");
  });
});
