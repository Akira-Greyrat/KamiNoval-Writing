import type {
  ArtifactPatchRecord,
  NovelAgentOptionRecord,
  NovelAgentResultRecord,
  NovelAgentTaskType,
} from "@kaminoval/domain";
import type {
  AiModelCapabilitySnapshot,
  SupportedAiProvider,
} from "@kaminoval/providers";
import type { NovelAgentSelectionContext } from "@kaminoval/skills";
import type { ChapterProseQualityAnalysis } from "../chapter-prose-quality";

export interface NovelAgentRequestBody {
  assistantModel?: string;
  assistantProvider?: string;
  chapterId?: string;
  currentDraft?: string;
  /** Start from structural context only; do not recover saved prose for a regeneration. */
  excludeExistingProse?: boolean;
  optionCount?: number;
  plotTreeActId?: string;
  prompt?: string;
  /** Explicit generation flows may persist the returned full prose into the target scene. */
  saveGeneratedDraft?: boolean;
  sceneId?: string;
  selection?: NovelAgentSelectionContext;
  taskType?: NovelAgentTaskType;
}

export interface NovelAgentUiOption extends NovelAgentOptionRecord {
  label: string;
  uiId: string;
}

export interface NovelAgentUiArtifactPatch extends ArtifactPatchRecord {
  label: string;
  uiId: string;
}

export interface NovelAgentCenterResult extends Omit<
  NovelAgentResultRecord,
  "options"
> {
  artifactPatches: NovelAgentUiArtifactPatch[];
  options: NovelAgentUiOption[];
}

export interface NovelAgentResponseBody {
  artifactPatches: NovelAgentUiArtifactPatch[];
  capabilities?: AiModelCapabilitySnapshot;
  model: string;
  provider: SupportedAiProvider;
  qualityAnalysis?: ChapterProseQualityAnalysis;
  result: NovelAgentCenterResult;
  taskId: string;
}

export interface NovelAgentApplyPatchRequest {
  explicitHighRiskPatchIds?: string[];
  optionId?: string;
  patchIds?: string[];
  rejectPatchIds?: string[];
}

export interface NovelAgentApplyPatchResponse {
  applied: number;
  patches: NovelAgentUiArtifactPatch[];
  proposed: number;
  rejected: number;
  taskId: string;
}
