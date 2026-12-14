import type { Chapter } from "./chapter";
import type { Character } from "./character";
import type {
  ChapterControlCard,
  CurrentStateEntry,
  NarrativeThread,
} from "./continuity";
import type { Location } from "./location";
import type { NarrativeGraph } from "./narrative";
import type {
  ArtifactPatchRecord,
  NovelAgentResultRecord,
  NovelAgentSettings,
  NovelAgentTaskRecord,
} from "./novel-agent";
import type { Scene } from "./scene";
import type { SkillExecutionRecord, SkillPreference } from "./skill";
import type { SnowflakeData, SnowflakeStageId } from "./snowflake";
import type { ProjectWorkspaceItem } from "./workspace-item";
import type { WorldbuildingProfile } from "./worldbuilding";
import type { StorySystemData } from "./story-system";
import type { WritingStyleProfile } from "./writing-style";
import type { WritingGuidance, WritingStrategy } from "./writing-guidance";
import type { PlotTreeData } from "./plot-tree";
import type { ProjectTheme, ProjectThemePreset } from "./project-theme";
import type { ProjectOnboardingState } from "./onboarding";
import type { FamilyTreeDocument } from "./family-tree";
import type { TimelineDocument } from "./timeline";
import type { ProjectCanvasDocument } from "./canvas";

export type ProjectStatus =
  "idea" | "outlining" | "drafting" | "revising" | "completed";

export type ProjectAssistantMessageRole = "assistant" | "error" | "user";

/** A user-visible, high-level processing summary; never raw model reasoning. */
export interface ProjectAssistantThinkingTrace {
  status: "done" | "error" | "pending";
  steps: string[];
  title?: string;
}

export interface ProjectAssistantMessage {
  id: string;
  role: ProjectAssistantMessageRole;
  content: string;
  meta?: string;
  thinking?: ProjectAssistantThinkingTrace;
  createdAt: string;
}

/** Recoverable prose state recorded before a manual or AI overwrite. */
export interface ChapterRevisionSnapshot {
  chapterId: string;
  content: string;
  createdAt: string;
  richContent?: string;
  sceneId: string;
  source: "ai-generation" | "manual-save";
  title: string;
}

/**
 * Durable, local audit entry for a chapter-prose generation attempt. The
 * optional response is the provider's final visible output only; raw model
 * reasoning is never persisted here.
 */
export interface ChapterGenerationRecord {
  id: string;
  taskId: string;
  actId: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  modelProvider?: string;
  modelId?: string;
  status: "running" | "saved" | "failed";
  parseMode: "json" | "raw-fallback" | "unparsed";
  responseText?: string;
  responseTruncated?: boolean;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

interface ProjectAssistantSessionBase {
  id: string;
  messages: ProjectAssistantMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSceneAssistantSession extends ProjectAssistantSessionBase {
  scope: "scene";
  sceneId: string;
}

export interface ProjectSnowflakeAssistantSession extends ProjectAssistantSessionBase {
  scope: "snowflake";
  stageId?: SnowflakeStageId;
}

export interface ProjectGlobalAssistantSession extends ProjectAssistantSessionBase {
  scope: "project";
}

export type ProjectAssistantSession =
  | ProjectGlobalAssistantSession
  | ProjectSceneAssistantSession
  | ProjectSnowflakeAssistantSession;

export interface ProjectData {
  id: string;
  /** Stable owning workspace. Legacy projects are migrated to the default. */
  workspaceId: string;
  name: string;
  description: string;
  genre: string;
  /** Optional, author-selected lenses that inform generation and review. */
  genreCapabilityPackIds: string[];
  status: ProjectStatus;
  /** Project-scoped visual configuration applied to every project route. */
  theme: ProjectTheme;
  /** Named visual recipes, including their local background image references. */
  themePresets: ProjectThemePreset[];
  /** Per-feature tutorial completion and dismissal state. */
  onboarding: ProjectOnboardingState;
  /** @deprecated Retained only so loading and saving older projects does not erase legacy data. */
  familyTree: FamilyTreeDocument;
  /** @deprecated Retained only so loading and saving older projects does not erase legacy data. */
  timelineDocument: TimelineDocument;
  /** Single-user tldraw snapshot for the freeform project board. */
  canvasDocument: ProjectCanvasDocument;
  worldbuilding: WorldbuildingProfile;
  createdAt: string;
  modifiedAt: string;
  snowflake: SnowflakeData;
  /** Stored separately in the project's plot-tree directory. */
  plotTree: PlotTreeData;
  chapters: Chapter[];
  characters: Character[];
  locations: Location[];
  writingStyles: WritingStyleProfile[];
  activeWritingStyleId?: string;
  /** Optional per-chapter-generation presets. No selection uses writingGuidance. */
  writingStrategies: WritingStrategy[];
  activeWritingStrategyId?: string;
  writingGuidance: WritingGuidance;
  scenes: Scene[];
  narrative: NarrativeGraph;
  /** Author-maintained continuity data; it supplements rather than replaces story canon. */
  chapterControlCards: ChapterControlCard[];
  narrativeThreads: NarrativeThread[];
  currentStateEntries: CurrentStateEntry[];
  workspaceItems: ProjectWorkspaceItem[];
  assistantSessions: ProjectAssistantSession[];
  chapterRevisionHistory: ChapterRevisionSnapshot[];
  chapterGenerationRecords: ChapterGenerationRecord[];
  skillPreference: SkillPreference;
  skillExecutionHistory: SkillExecutionRecord[];
  novelAgentSettings: NovelAgentSettings;
  novelAgentTasks: NovelAgentTaskRecord[];
  novelAgentResults: NovelAgentResultRecord[];
  artifactPatchHistory: ArtifactPatchRecord[];
  storySystem: StorySystemData;
}
