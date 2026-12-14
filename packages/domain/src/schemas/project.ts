import { z } from "zod";

import { chapterSchema } from "./chapter";
import { characterSchema } from "./character";
import {
  chapterControlCardSchema,
  currentStateEntrySchema,
  narrativeThreadSchema,
} from "./continuity";
import { locationSchema } from "./location";
import { narrativeGraphSchema } from "./narrative";
import {
  artifactPatchRecordSchema,
  novelAgentResultRecordSchema,
  novelAgentSettingsSchema,
  novelAgentTaskRecordSchema,
} from "./novel-agent";
import { sceneSchema } from "./scene";
import { skillExecutionRecordSchema, skillPreferenceSchema } from "./skill";
import { snowflakeDataSchema, snowflakeStageIdSchema } from "./snowflake";
import { projectWorkspaceItemSchema } from "./workspace-item";
import { projectThemePresetSchema, projectThemeSchema } from "./project-theme";
import { projectOnboardingStateSchema } from "./onboarding";
import { plotTreeDataSchema } from "./plot-tree";
import { storySystemDataSchema } from "./story-system";
import {
  createDefaultWorldbuildingProfile,
  worldbuildingProfileSchema,
} from "./worldbuilding";
import { writingStyleProfileSchema } from "./writing-style";
import {
  writingGuidanceSchema,
  writingStrategySchema,
} from "./writing-guidance";
import { DEFAULT_WORKSPACE_ID } from "../models/workspace";
import { createDefaultWritingGuidance } from "../models/writing-guidance";
import { createDefaultPlotTreeData } from "../factories/plot-tree";
import { createDefaultProjectTheme } from "../models/project-theme";
import { createDefaultProjectOnboardingState } from "../models/onboarding";
import {
  createDefaultFamilyTreeDocument,
  familyTreeDocumentSchema,
} from "./family-tree";
import {
  createDefaultTimelineDocument,
  timelineDocumentSchema,
} from "./timeline";
import {
  createDefaultProjectCanvasDocument,
  projectCanvasDocumentSchema,
} from "./canvas";

export const projectStatusSchema = z.enum([
  "idea",
  "outlining",
  "drafting",
  "revising",
  "completed",
]);

export const projectAssistantMessageRoleSchema = z.enum([
  "assistant",
  "error",
  "user",
]);

export const projectAssistantThinkingTraceSchema = z.object({
  status: z.enum(["done", "error", "pending"]),
  steps: z.array(z.string().min(1).max(280)).min(1).max(12),
  title: z.string().min(1).max(120).optional(),
});

export const projectAssistantMessageSchema = z.object({
  id: z.string().min(1),
  role: projectAssistantMessageRoleSchema,
  content: z.string(),
  meta: z.string().optional(),
  thinking: projectAssistantThinkingTraceSchema.optional(),
  createdAt: z.string().datetime(),
});

const projectAssistantSessionBaseSchema = z.object({
  id: z.string().min(1),
  messages: z.array(projectAssistantMessageSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const projectSceneAssistantSessionSchema =
  projectAssistantSessionBaseSchema.extend({
    scope: z.literal("scene"),
    sceneId: z.string().min(1),
  });

export const projectSnowflakeAssistantSessionSchema =
  projectAssistantSessionBaseSchema.extend({
    scope: z.literal("snowflake"),
    stageId: snowflakeStageIdSchema.optional(),
  });

export const projectGlobalAssistantSessionSchema =
  projectAssistantSessionBaseSchema.extend({
    scope: z.literal("project"),
  });

export const projectAssistantSessionSchema = z.discriminatedUnion("scope", [
  projectGlobalAssistantSessionSchema,
  projectSceneAssistantSessionSchema,
  projectSnowflakeAssistantSessionSchema,
]);

export const chapterRevisionSnapshotSchema = z.object({
  chapterId: z.string().min(1),
  content: z.string(),
  createdAt: z.string().datetime(),
  richContent: z.string().optional(),
  sceneId: z.string().min(1),
  source: z.enum(["ai-generation", "manual-save"]),
  title: z.string(),
});

export const chapterGenerationRecordSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  actId: z.string().min(1),
  chapterId: z.string().min(1),
  chapterNumber: z.number().int().positive(),
  chapterTitle: z.string(),
  modelProvider: z.string().min(1).optional(),
  modelId: z.string().min(1).optional(),
  status: z.enum(["running", "saved", "failed"]),
  parseMode: z.enum(["json", "raw-fallback", "unparsed"]),
  // The final visible provider response is retained only when an attempt
  // cannot be safely saved as prose. It deliberately excludes model thinking.
  responseText: z.string().max(120000).optional(),
  responseTruncated: z.boolean().optional(),
  error: z.string().max(4000).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const projectDataSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1).default(DEFAULT_WORKSPACE_ID),
  name: z.string(),
  description: z.string(),
  genre: z.string(),
  genreCapabilityPackIds: z.array(z.string().min(1)).default([]),
  status: projectStatusSchema,
  theme: projectThemeSchema.default(createDefaultProjectTheme),
  themePresets: z.array(projectThemePresetSchema).max(24).default([]),
  onboarding: projectOnboardingStateSchema.default(
    createDefaultProjectOnboardingState,
  ),
  // Legacy compatibility only: the family-tree and project-timeline modules
  // are retired, but older project files must still round-trip without loss.
  familyTree: familyTreeDocumentSchema.default(createDefaultFamilyTreeDocument),
  timelineDocument: timelineDocumentSchema.default(
    createDefaultTimelineDocument,
  ),
  canvasDocument: projectCanvasDocumentSchema.default(
    createDefaultProjectCanvasDocument,
  ),
  worldbuilding: worldbuildingProfileSchema.default(() =>
    createDefaultWorldbuildingProfile(),
  ),
  createdAt: z.string().datetime(),
  modifiedAt: z.string().datetime(),
  snowflake: snowflakeDataSchema.default(() =>
    snowflakeDataSchema.parse(undefined),
  ),
  plotTree: plotTreeDataSchema.default(createDefaultPlotTreeData),
  chapters: z.array(chapterSchema).default([]),
  characters: z.array(characterSchema).default([]),
  locations: z.array(locationSchema).default([]),
  writingStyles: z.array(writingStyleProfileSchema).default([]),
  activeWritingStyleId: z.string().min(1).optional(),
  writingStrategies: z.array(writingStrategySchema).default([]),
  activeWritingStrategyId: z.string().min(1).optional(),
  // Projects created before writing guidance was introduced do not contain
  // this object yet. Supply the complete object rather than parsing undefined
  // through the object schema, so legacy projects remain writable.
  writingGuidance: writingGuidanceSchema.default(createDefaultWritingGuidance),
  scenes: z.array(sceneSchema).default([]),
  narrative: narrativeGraphSchema,
  chapterControlCards: z.array(chapterControlCardSchema).default([]),
  narrativeThreads: z.array(narrativeThreadSchema).default([]),
  currentStateEntries: z.array(currentStateEntrySchema).default([]),
  workspaceItems: z.array(projectWorkspaceItemSchema).default([]),
  assistantSessions: z.array(projectAssistantSessionSchema).default([]),
  chapterRevisionHistory: z
    .array(chapterRevisionSnapshotSchema)
    .max(160)
    .default([]),
  // Legacy JSON and SQLite payloads do not have this collection. A default
  // makes the addition forward-compatible on their next ordinary save.
  chapterGenerationRecords: z
    .array(chapterGenerationRecordSchema)
    .max(240)
    .default([]),
  skillPreference: skillPreferenceSchema,
  skillExecutionHistory: z.array(skillExecutionRecordSchema),
  novelAgentSettings: novelAgentSettingsSchema.default({
    enabled: true,
    automationMode: "confirm-artifacts",
    autoMaintainProject: false,
    maxContextCharacters: 24000,
    defaultOptionCount: 3,
  }),
  novelAgentTasks: z.array(novelAgentTaskRecordSchema).default([]),
  novelAgentResults: z.array(novelAgentResultRecordSchema).default([]),
  artifactPatchHistory: z.array(artifactPatchRecordSchema).default([]),
  storySystem: storySystemDataSchema,
});
