import { describe, expect, it } from "vitest";

import {
  createDefaultProjectCanvasDocument,
  projectCanvasDocumentSchema,
} from "../src/schemas/canvas";

describe("project canvas document", () => {
  it("creates an empty single-user canvas", () => {
    expect(createDefaultProjectCanvasDocument("2026-07-28T00:00:00.000Z")).toEqual({
      id: "project-canvas",
      media: [],
      snapshot: null,
      modifiedAt: "2026-07-28T00:00:00.000Z",
    });
  });

  it("accepts an opaque tldraw document snapshot", () => {
    const parsed = projectCanvasDocumentSchema.parse({
      id: "project-canvas",
      snapshot: {
        store: {
          "shape:card": {
            id: "shape:card",
            typeName: "shape",
            type: "novel-card",
          },
        },
        schema: { schemaVersion: 2 },
      },
      modifiedAt: "2026-07-28T00:00:00.000Z",
    });

    expect(parsed.snapshot).toMatchObject({
      store: {
        "shape:card": { type: "novel-card" },
      },
    });
    expect(parsed.media).toEqual([]);
  });

  it("persists reusable local and remote media metadata", () => {
    const parsed = projectCanvasDocumentSchema.parse({
      id: "project-canvas",
      media: [
        {
          createdAt: "2026-07-28T00:00:00.000Z",
          fileSize: 2048,
          id: "canvas-media-1",
          mimeType: "image/png",
          name: "地图.png",
          publicPath: "/project-assets/project-1/canvas/map.png",
          source: "local",
        },
      ],
      snapshot: null,
      modifiedAt: "2026-07-28T00:00:00.000Z",
    });

    expect(parsed.media[0]).toMatchObject({
      id: "canvas-media-1",
      source: "local",
    });
  });
});
