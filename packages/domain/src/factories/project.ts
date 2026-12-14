import { createId } from "@kaminoval/common";

import { createDefaultSnowflakeData } from "../models/snowflake";
import type { ProjectData } from "../models/project";
import {
  DEFAULT_WORKSPACE_ID,
  DEFAULT_WORKSPACE_NAME,
  type WorkspaceAiSettings,
  type WorkspaceConfig,
} from "../models/workspace";
import { createBuiltinSkillDefinitions } from "./skill";
import { createDefaultWritingGuidance } from "../models/writing-guidance";
import { createDefaultPlotTreeData } from "./plot-tree";
import { createDefaultProjectTheme } from "../models/project-theme";
import { createDefaultProjectOnboardingState } from "../models/onboarding";
import { createDefaultNarrativeMapDocument } from "../schemas/map";
import { createDefaultFamilyTreeDocument } from "../schemas/family-tree";
import { createDefaultTimelineDocument } from "../schemas/timeline";
import { createDefaultProjectCanvasDocument } from "../schemas/canvas";
import { createDefaultStorySystemData } from "../models/story-system";

export function createEmptyProject(
  input?: Partial<
    Pick<
      ProjectData,
      | "name"
      | "description"
      | "genre"
      | "genreCapabilityPackIds"
      | "status"
      | "workspaceId"
    >
  >,
): ProjectData {
  const now = new Date().toISOString();

  return {
    id: createId("project"),
    workspaceId: input?.workspaceId ?? DEFAULT_WORKSPACE_ID,
    name: input?.name ?? "Untitled Project",
    description: input?.description ?? "",
    genre: input?.genre ?? "",
    genreCapabilityPackIds: input?.genreCapabilityPackIds ?? [],
    status: input?.status ?? "idea",
    theme: createDefaultProjectTheme(),
    themePresets: [],
    onboarding: createDefaultProjectOnboardingState(),
    familyTree: createDefaultFamilyTreeDocument(now),
    timelineDocument: createDefaultTimelineDocument(now),
    canvasDocument: createDefaultProjectCanvasDocument(now),
    worldbuilding: {
      mapImagePath: "",
      mapDocument: createDefaultNarrativeMapDocument(now),
      overview: "",
      rules: "",
      history: "",
      factions: [],
      conflicts: "",
      timeline: [],
      glossary: [],
      openQuestions: [],
      modifiedAt: now,
    },
    createdAt: now,
    modifiedAt: now,
    snowflake: createDefaultSnowflakeData(),
    plotTree: createDefaultPlotTreeData(),
    chapters: [],
    characters: [],
    locations: [],
    writingStyles: [],
    writingStrategies: [],
    writingGuidance: createDefaultWritingGuidance(),
    scenes: [],
    narrative: {
      mode: "linear",
      sceneOrder: [],
      connections: [],
      layoutPositions: {},
      outlineParagraphs: [],
      synopsisSections: [],
    },
    chapterControlCards: [],
    narrativeThreads: [],
    currentStateEntries: [],
    workspaceItems: [],
    assistantSessions: [],
    chapterRevisionHistory: [],
    chapterGenerationRecords: [],
    skillPreference: {
      enabledSkillIds: [],
      preferredStyle: "",
      preferredModelPresetIds: [],
    },
    skillExecutionHistory: [],
    novelAgentSettings: {
      enabled: true,
      automationMode: "confirm-artifacts",
      autoMaintainProject: false,
      maxContextCharacters: 24000,
      defaultOptionCount: 3,
    },
    novelAgentTasks: [],
    novelAgentResults: [],
    artifactPatchHistory: [],
    storySystem: createDefaultStorySystemData(),
  };
}

export function createEmptyWorkspace(
  input?: Partial<Pick<WorkspaceConfig, "id" | "name" | "directoryPath">>,
): WorkspaceConfig {
  return {
    id: input?.id?.trim() || DEFAULT_WORKSPACE_ID,
    name: input?.name?.trim() || DEFAULT_WORKSPACE_NAME,
    directoryPath: input?.directoryPath?.trim() || "",
    providerConfigs: [],
    userKeyConfigs: [],
    modelPresets: [],
    skillDefinitions: createBuiltinSkillDefinitions(),
    skillPresets: [],
    ai: createDefaultWorkspaceAiSettings(),
  };
}

export function createDefaultWorkspaceAiSettings(): WorkspaceAiSettings {
  return {
    activeProvider: "anthropic",
    activeModel: "claude-sonnet-4-20250514",
    generationDefaults: {
      autoUpdateProject: false,
      chapterWordCountMinimum: 2500,
      chapterWordCountMaximum: 3500,
      chapterTargetWordCount: 3000,
      temperature: 0.7,
      maxTokens: 800,
    },
    providers: {
      anthropic: {
        apiKey: "",
      },
      deepseek: {
        apiKey: "",
      },
      openai: {
        apiKey: "",
      },
      qwen: {
        apiKey: "",
      },
      zhipu: {
        apiKey: "",
      },
      moonshot: {
        apiKey: "",
      },
      doubao: {
        apiKey: "",
      },
      siliconflow: {
        apiKey: "",
      },
    },
  };
}
