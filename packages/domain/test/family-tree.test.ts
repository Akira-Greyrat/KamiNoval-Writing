import { describe, expect, it } from "vitest";

import {
  createDefaultFamilyTreeDocument,
  createEmptyProject,
  familyTreeDocumentSchema,
  projectDataSchema,
} from "../src";

describe("family tree document", () => {
  it("migrates legacy projects with an empty tree", () => {
    const { familyTree: _familyTree, ...legacyProject } = createEmptyProject();
    const parsed = projectDataSchema.parse(legacyProject);

    expect(parsed.familyTree).toMatchObject({
      id: "family-tree",
      nodes: [],
      relations: [],
      camera: { panX: 0, panY: 0, scale: 1 },
    });
  });

  it("supports multiple parents, spouses and placeholder people", () => {
    const document = createDefaultFamilyTreeDocument(
      "2026-07-28T09:00:00.000Z",
    );
    document.nodes = [
      { id: "a", characterId: "character_a", name: "甲", x: 100, y: 100 },
      { id: "b", name: "占位人物", x: 360, y: 100 },
      { id: "c", characterId: "character_c", name: "丙", x: 230, y: 320 },
    ];
    document.relations = [
      { id: "spouse", sourceId: "a", targetId: "b", kind: "spouse" },
      { id: "parent-a", sourceId: "a", targetId: "c", kind: "parent" },
      { id: "parent-b", sourceId: "b", targetId: "c", kind: "adopted" },
    ];
    document.strokes = [
      {
        color: "#263746",
        id: "stroke",
        points: [
          { x: 10, y: 10 },
          { x: 20, y: 30 },
        ],
        width: 3,
      },
    ];
    document.texts = [
      {
        color: "#17202a",
        fontSize: 28,
        id: "text",
        text: "第一代",
        x: 140,
        y: 40,
      },
    ];

    const parsed = familyTreeDocumentSchema.parse(document);
    expect(parsed.relations).toHaveLength(3);
    expect(parsed.strokes).toHaveLength(1);
    expect(parsed.texts[0]?.text).toBe("第一代");
  });

  it("supports the complete kinship vocabulary and generic cards", () => {
    const document = createDefaultFamilyTreeDocument();
    document.nodes = [
      {
        id: "character",
        entityId: "character_a",
        entityType: "character",
        name: "甲",
        x: 0,
        y: 0,
      },
      {
        id: "location",
        entityId: "location_a",
        entityType: "location",
        name: "旧宅",
        x: 260,
        y: 0,
      },
    ];
    document.relations = [
      {
        id: "custom",
        sourceId: "character",
        targetId: "location",
        kind: "custom",
        customLabel: "守护之地",
      },
    ];

    expect(
      familyTreeDocumentSchema.parse(document).relations[0]?.customLabel,
    ).toBe("守护之地");
  });

  it("persists a bounded family-tree camera", () => {
    const document = createDefaultFamilyTreeDocument();
    document.camera = { panX: 128.5, panY: -42, scale: 1.6 };

    expect(familyTreeDocumentSchema.parse(document).camera).toEqual(
      document.camera,
    );
    expect(() =>
      familyTreeDocumentSchema.parse({
        ...document,
        camera: { ...document.camera, scale: 4 },
      }),
    ).toThrow();
  });

  it("rejects dangling and self-referencing relationships", () => {
    expect(() =>
      familyTreeDocumentSchema.parse({
        id: "family-tree",
        modifiedAt: "2026-07-28T09:00:00.000Z",
        nodes: [{ id: "a", name: "甲", x: 0, y: 0 }],
        relations: [
          { id: "bad", sourceId: "a", targetId: "missing", kind: "parent" },
        ],
      }),
    ).toThrow();

    expect(() =>
      familyTreeDocumentSchema.parse({
        id: "family-tree",
        modifiedAt: "2026-07-28T09:00:00.000Z",
        nodes: [{ id: "a", name: "甲", x: 0, y: 0 }],
        relations: [
          { id: "bad", sourceId: "a", targetId: "a", kind: "spouse" },
        ],
      }),
    ).toThrow();
  });
});
