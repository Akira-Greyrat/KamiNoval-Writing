import { z } from "zod";

import type { FamilyTreeDocument } from "../models/family-tree";

export const familyRelationKindSchema = z.enum([
  "parent",
  "child",
  "spouse",
  "former_spouse",
  "sibling",
  "half_sibling",
  "adopted",
  "guardian",
  "step_parent",
  "step_child",
  "custom",
  "variant",
]);

export const familyTreeNodeSchema = z
  .object({
    id: z.string().min(1),
    characterId: z.string().min(1).optional(),
    entityId: z.string().min(1).optional(),
    entityType: z
      .enum(["character", "location", "scene", "chapter", "document"])
      .optional(),
    name: z.string().trim().min(1).max(120),
    portrait: z.string().optional(),
    x: z.number().finite(),
    y: z.number().finite(),
  })
  .refine((node) => Boolean(node.entityId) === Boolean(node.entityType), {
    message:
      "A generic family-tree card requires both entityId and entityType.",
  });

export const familyRelationSchema = z
  .object({
    id: z.string().min(1),
    sourceId: z.string().min(1),
    targetId: z.string().min(1),
    kind: familyRelationKindSchema,
    customLabel: z.string().trim().max(80).optional(),
  })
  .refine((relation) => relation.sourceId !== relation.targetId, {
    message: "A family relation must connect two different nodes.",
  });

export function createDefaultFamilyTreeDocument(
  modifiedAt = new Date().toISOString(),
): FamilyTreeDocument {
  return {
    id: "family-tree",
    nodes: [],
    relations: [],
    strokes: [],
    texts: [],
    camera: {
      panX: 0,
      panY: 0,
      scale: 1,
    },
    modifiedAt,
  };
}

export const familyTreeDocumentSchema = z
  .object({
    id: z.string().min(1).default("family-tree"),
    nodes: z.array(familyTreeNodeSchema).default([]),
    relations: z.array(familyRelationSchema).default([]),
    strokes: z
      .array(
        z.object({
          color: z.string().trim().default("#263746"),
          id: z.string().min(1),
          points: z
            .array(z.object({ x: z.number().finite(), y: z.number().finite() }))
            .min(2),
          width: z.number().finite().min(1).max(24).default(3),
        }),
      )
      .default([]),
    texts: z
      .array(
        z.object({
          color: z.string().trim().default("#17202a"),
          fontSize: z.number().finite().min(10).max(160).default(32),
          id: z.string().min(1),
          text: z.string().trim().min(1).max(500),
          x: z.number().finite(),
          y: z.number().finite(),
        }),
      )
      .default([]),
    camera: z
      .object({
        panX: z.number().finite(),
        panY: z.number().finite(),
        scale: z.number().finite().min(0.45).max(2.4),
      })
      .default({
        panX: 0,
        panY: 0,
        scale: 1,
      }),
    modifiedAt: z
      .string()
      .datetime()
      .default(() => new Date().toISOString()),
  })
  .superRefine((document, context) => {
    const nodeIds = new Set<string>();
    for (const [index, node] of document.nodes.entries()) {
      if (nodeIds.has(node.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Family tree node IDs must be unique.",
          path: ["nodes", index, "id"],
        });
      }
      nodeIds.add(node.id);
    }

    const relationIds = new Set<string>();
    for (const [index, relation] of document.relations.entries()) {
      if (relationIds.has(relation.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Family relation IDs must be unique.",
          path: ["relations", index, "id"],
        });
      }
      relationIds.add(relation.id);

      if (!nodeIds.has(relation.sourceId) || !nodeIds.has(relation.targetId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Family relations must reference existing nodes.",
          path: ["relations", index],
        });
      }
    }
  });
