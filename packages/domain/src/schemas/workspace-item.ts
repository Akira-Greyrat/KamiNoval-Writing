import { z } from "zod";

import { characterSchema } from "./character";
import { locationSchema } from "./location";
import { sceneCharacterSchema } from "./scene";

export const projectWorkspaceItemKindSchema = z.enum(["note", "research", "trash"]);
export const restorableWorkspaceItemKindSchema = z.enum(["note", "research"]);

export const projectWorkspaceRestoreDataSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("character"),
    character: characterSchema,
    sceneCharacters: z.array(
      z.object({
        sceneId: z.string().min(1),
        character: sceneCharacterSchema,
      }),
    ),
  }),
  z.object({
    type: z.literal("location"),
    location: locationSchema,
    sceneIds: z.array(z.string().min(1)),
  }),
]);

export const projectWorkspaceItemSchema = z.object({
  id: z.string().min(1),
  kind: projectWorkspaceItemKindSchema,
  archivedFromKind: restorableWorkspaceItemKindSchema.optional(),
  title: z.string(),
  body: z.string(),
  sourceType: z.enum(["character", "location", "scene", "project"]).optional(),
  sourceId: z.string().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(12).optional(),
  restoreData: projectWorkspaceRestoreDataSchema.optional(),
  createdAt: z.string().datetime(),
  modifiedAt: z.string().datetime(),
});
