import { describe, expect, it } from "vitest";

import {
  createDefaultNarrativeMapDocument,
  createEmptyProject,
  narrativeMapDocumentSchema,
  narrativeMapPointSchema,
  projectDataSchema,
} from "../src";

describe("narrative map document", () => {
  it("migrates a legacy worldbuilding profile with an empty map document", () => {
    const project = createEmptyProject();
    const {
      mapDocument: _mapDocument,
      ...legacyWorldbuilding
    } = project.worldbuilding;

    const parsed = projectDataSchema.parse({
      ...project,
      worldbuilding: legacyWorldbuilding,
    });

    expect(parsed.worldbuilding.mapDocument.id).toBe("world-map");
    expect(parsed.worldbuilding.mapDocument.markers).toEqual([]);
    expect(parsed.worldbuilding.mapDocument.layers[0]?.kind).toBe("markers");
  });

  it("accepts relative points and rejects coordinates outside the image", () => {
    expect(narrativeMapPointSchema.parse({ x: 0.25, y: 0.75 })).toEqual({
      x: 0.25,
      y: 0.75,
    });
    expect(() => narrativeMapPointSchema.parse({ x: 1.01, y: 0.5 })).toThrow();
  });

  it("preserves linked location markers", () => {
    const document = createDefaultNarrativeMapDocument(
      "2026-07-28T08:00:00.000Z",
    );
    document.markers.push({
      id: "map_marker_gate",
      label: "北门",
      linkedLocationId: "location_north_gate",
      position: { x: 0.5, y: 0.2 },
    });

    expect(narrativeMapDocumentSchema.parse(document).markers[0]).toMatchObject({
      label: "北门",
      linkedLocationId: "location_north_gate",
      position: { x: 0.5, y: 0.2 },
    });
  });

  it("persists routes and independent layer locks", () => {
    const document = createDefaultNarrativeMapDocument();
    document.routes.push({
      id: "route_north",
      label: "北境商道",
      points: [
        { x: 0.15, y: 0.7 },
        { x: 0.5, y: 0.45 },
        { x: 0.82, y: 0.22 },
      ],
      stroke: "#38bdf8",
    });
    document.layers.push({
      id: "map-routes",
      name: "路线",
      kind: "routes",
      visible: true,
      locked: true,
    });

    const parsed = narrativeMapDocumentSchema.parse(document);
    expect(parsed.routes[0]?.points).toHaveLength(3);
    expect(parsed.layers.find((layer) => layer.kind === "routes")?.locked).toBe(
      true,
    );
  });

  it("persists editable region appearance and draggable map text styles", () => {
    const document = createDefaultNarrativeMapDocument();
    document.regions.push({
      id: "region_harbor",
      label: "雾港",
      points: [
        { x: 0.1, y: 0.1 },
        { x: 0.45, y: 0.18 },
        { x: 0.22, y: 0.55 },
      ],
      fill: "#ef4444",
      opacity: 0.35,
      tags: ["港口", "禁区"],
      labelPosition: { x: 0.25, y: 0.27 },
    });
    document.labels.push({
      id: "label_harbor",
      label: "雾港",
      position: { x: 0.25, y: 0.27 },
      color: "#f8fafc",
      fontSize: 34,
      fontWeight: "bold",
      fontStyle: "italic",
      fontFamily: "Inter",
      textAlign: "center",
    });

    const parsed = narrativeMapDocumentSchema.parse(document);
    expect(parsed.regions[0]).toMatchObject({
      fill: "#ef4444",
      opacity: 0.35,
      tags: ["港口", "禁区"],
      labelPosition: { x: 0.25, y: 0.27 },
    });
    expect(parsed.labels[0]).toMatchObject({
      color: "#f8fafc",
      fontSize: 34,
      fontWeight: "bold",
      fontStyle: "italic",
      fontFamily: "Inter",
    });
  });
});
