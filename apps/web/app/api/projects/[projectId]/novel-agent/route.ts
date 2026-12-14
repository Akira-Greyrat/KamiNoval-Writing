import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";
import {
  getCharacterNarrativeName,
  isCharacterProtagonist,
  type ArtifactPatchRecord,
  type NovelAgentResultRecord,
  type NovelAgentTaskRecord,
  type NovelAgentTaskType,
} from "@kaminoval/domain";
import {
  aiRuntime,
  isSupportedAiProvider,
  type GenerateTextInput,
  type SupportedAiProvider,
} from "@kaminoval/providers";
import { prepareNovelAgentPrompt } from "@kaminoval/skills";

import { loadEffectiveAiSettings } from "../../../../../lib/effective-ai-settings";
import { applyGeneratedContinuity } from "../../../../../lib/chapter-continuity";
import {
  chapterWordCountInstruction,
  enforceChapterWordCount,
} from "../../../../../lib/chapter-word-count";
import {
  chapterGenerationTimeoutMs,
  chapterMaxTokens,
  chapterRetryMaxTokens,
} from "../../../../../lib/chapter-generation-tokens";
import {
  chapterProsePrimaryInstruction,
  hasSaveableChapterDraft,
} from "../../../../../lib/chapter-draft-recovery";
import {
  buildChapterQualityReviewRequest,
  buildChapterQualityRevisionRequest,
  chapterQualityReviewMaxTokens,
  chapterQualityReviewRetryMaxTokens,
  needsChapterQualityRepair,
  shouldAdoptChapterQualityRevision,
} from "../../../../../lib/chapter-quality";
import {
  analyzeChapterProseQuality,
  buildChapterGenerationCraftBrief,
  buildChapterVariationBrief,
  formatChapterProseQualityEvidence,
} from "../../../../../lib/chapter-prose-quality";
import { applyArtifactPatches } from "../../../../../lib/novel-agent/artifact-patches";
import {
  buildNovelAgentTaskInput,
  isChapterQualityReviewRequest,
} from "../../../../../lib/novel-agent/context";
import {
  normalizeNovelAgentCenterResult,
  recoverRawChapterDraft,
} from "../../../../../lib/novel-agent/result-normalizer";
import { normalizeNovelAgentSettings } from "../../../../../lib/novel-agent/settings";
import type {
  NovelAgentRequestBody,
  NovelAgentResponseBody,
} from "../../../../../lib/novel-agent/types";
import { getStorage } from "../../../../../lib/storage";
import { projectStatusAfterNovelAgentTask } from "../../../../../lib/writing-workflow";
import { syncGeneratedActContinuity } from "../../../../../lib/plot-tree-continuity";
import { createStoryFactProposal } from "../../../../../lib/story-fact-system";

const TASK_TYPES: readonly NovelAgentTaskType[] = [
  "continue-scene",
  "generate-chapter",
  "shape-story",
  "plot-branches",
  "review-draft",
  "revise-draft",
  "summarize-draft",
  "polish-selection",
];

const NOVEL_AGENT_REQUEST_TIMEOUT_MS = 180_000;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function normalizeProvider(
  value: string | undefined,
): SupportedAiProvider | undefined {
  return value && isSupportedAiProvider(value) ? value : undefined;
}

function isTaskType(value: unknown): value is NovelAgentTaskType {
  return TASK_TYPES.includes(value as NovelAgentTaskType);
}

function cleanResultForStorage(
  result: NovelAgentResponseBody["result"],
): NovelAgentResultRecord {
  return {
    id: result.id,
    taskId: result.taskId,
    options: result.options.map(
      ({ label: _label, uiId: _uiId, ...option }) => option,
    ),
    qualityReview: result.qualityReview,
    storyFacts: result.storyFacts,
    continuity: result.continuity,
    reviewMarkdown: result.reviewMarkdown,
    revisionMarkdown: result.revisionMarkdown,
    createdAt: result.createdAt,
  };
}

function cleanPatchForStorage(patch: ArtifactPatchRecord): ArtifactPatchRecord {
  const {
    label: _label,
    uiId: _uiId,
    ...cleanPatch
  } = patch as ArtifactPatchRecord & {
    label?: string;
    uiId?: string;
  };

  return cleanPatch;
}

function withPatchUi(patches: ArtifactPatchRecord[]) {
  return patches.map((patch, index) => ({
    ...patch,
    label: patch.summary.trim() || `Artifact patch ${index + 1}`,
    uiId: `novel-agent-patch-${patch.id}`,
  }));
}

function generatedProtagonistName(patches: ArtifactPatchRecord[]) {
  for (const patch of patches) {
    if (patch.kind !== "character") continue;
    try {
      const operations = JSON.parse(patch.operationsJson) as unknown;
      if (!Array.isArray(operations)) continue;
      for (const operation of operations) {
        if (
          !operation ||
          typeof operation !== "object" ||
          Array.isArray(operation)
        )
          continue;
        const entry = operation as Record<string, unknown>;
        if (
          !["create-record", "create-character", "add-character"].includes(
            String(entry.op ?? entry.type ?? entry.action ?? ""),
          )
        )
          continue;
        const fields = entry.fields;
        if (!fields || typeof fields !== "object" || Array.isArray(fields))
          continue;
        const profile = fields as Record<string, unknown>;
        const tags = Array.isArray(profile.tags)
          ? profile.tags.filter((tag): tag is string => typeof tag === "string")
          : [];
        const name =
          typeof profile.name === "string" ? profile.name.trim() : "";
        if (
          name &&
          tags.some((tag) =>
            ["主角", "主人公", "男主", "女主"].includes(tag.trim()),
          )
        )
          return name;
      }
    } catch {
      // The patch application layer reports malformed patch operations.
    }
  }
  return undefined;
}

function replaceVisibleProtagonistPlaceholder<
  T extends {
    options: Array<{
      title: string;
      summary: string;
      rationale: string;
      risks: string[];
      tags?: string[];
      beats?: Array<{ label: string; content: string }>;
      longLineChanges?: Array<{ title: string; change: string }>;
    }>;
  },
>(result: T, protagonistName: string): T {
  if (!protagonistName.trim()) return result;
  const replace = (value: string) => value.replaceAll("主角", protagonistName);
  return {
    ...result,
    options: result.options.map((option) => ({
      ...option,
      title: replace(option.title),
      summary: replace(option.summary),
      rationale: replace(option.rationale),
      risks: option.risks.map(replace),
      tags: option.tags?.map(replace),
      beats: option.beats?.map((beat) => ({
        ...beat,
        content: replace(beat.content),
      })),
      longLineChanges: option.longLineChanges?.map((change) => ({
        ...change,
        title: replace(change.title),
        change: replace(change.change),
      })),
    })),
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  try {
    const { projectId } = await context.params;
    const body = (await request.json()) as NovelAgentRequestBody;
    const prompt = body.prompt?.trim() ?? "";
    const plotTreeActId = body.plotTreeActId?.trim() || undefined;
    const isChapterQualityReview = isChapterQualityReviewRequest(
      body.taskType,
      prompt,
      body.currentDraft,
    );

    if (!prompt) {
      return jsonError("Prompt is required.", 400);
    }

    if (body.taskType !== undefined && !isTaskType(body.taskType)) {
      return jsonError("Unsupported novel agent task type.", 400);
    }

    const shouldReviewDraft =
      isChapterQualityReview ||
      body.taskType === "review-draft" ||
      body.taskType === "revise-draft";
    const storage = getStorage();
    const project = await storage.loadProject(projectId);

    if (!project) {
      return jsonError("Project not found.", 404);
    }

    const settings = normalizeNovelAgentSettings(project.novelAgentSettings);
    project.novelAgentSettings = settings;

    if (!settings.enabled) {
      return jsonError("Novel agent is disabled for this project.", 400);
    }

    const aiSettings = await loadEffectiveAiSettings(storage);
    const activeProvider =
      normalizeProvider(body.assistantProvider?.trim()) ?? aiSettings.provider;
    const activeModel = body.assistantModel?.trim() || aiSettings.model;
    const activeProfile = aiRuntime.resolveModelProfile(
      activeModel,
      activeProvider,
    );

    if (!aiSettings.apiKey) {
      return jsonError(
        "Please configure the current provider API key in settings first.",
        400,
      );
    }

    const qualityAnalysis =
      isChapterQualityReview && body.currentDraft?.trim()
        ? analyzeChapterProseQuality({
            chapters: project.chapters,
            chapterControls: project.chapterControlCards,
            currentChapterId: body.chapterId?.trim() ?? "",
            currentContent: body.currentDraft,
          })
        : undefined;
    const taskInput = buildNovelAgentTaskInput(project, {
      ...body,
      prompt:
        body.taskType === "generate-chapter"
          ? `${prompt}\n\n${chapterWordCountInstruction(
              aiSettings.chapterWordCountMinimum,
              aiSettings.chapterWordCountMaximum,
            )}`
          : isChapterQualityReview
            ? buildChapterQualityReviewRequest({
                deterministicEvidence: qualityAnalysis
                  ? formatChapterProseQualityEvidence(qualityAnalysis)
                  : undefined,
                phase: "initial",
                originalRequest: prompt,
              })
            : prompt,
    });
    if (taskInput.taskType === "generate-chapter" && taskInput.chapterId) {
      taskInput.userPrompt = `${taskInput.userPrompt}\n\n${buildChapterVariationBrief(
        {
          chapters: project.chapters,
          chapterControls: project.chapterControlCards,
          currentChapterId: taskInput.chapterId,
        },
      )}\n\n${buildChapterGenerationCraftBrief()}`;
    }
    const promptBundle = prepareNovelAgentPrompt(project, taskInput);
    const generationInput: GenerateTextInput = {
      apiKey: aiSettings.apiKey,
      baseUrl: aiSettings.baseUrl,
      capabilities: activeProfile
        ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
        : undefined,
      maxTokens:
        taskInput.taskType === "generate-chapter"
          ? chapterMaxTokens(
              aiSettings.maxTokens,
              aiSettings.chapterWordCountMaximum,
              {
                model: activeModel,
                provider: activeProvider,
                reasoningProtocol: aiSettings.reasoningProtocol,
              },
            )
          : taskInput.taskType === "review-draft"
            ? chapterQualityReviewMaxTokens(aiSettings.maxTokens)
            : Math.min(aiSettings.maxTokens, 1600),
      model: activeModel,
      provider: activeProvider,
      proxyEnabled: aiSettings.proxyEnabled,
      proxyUrl: aiSettings.proxyUrl,
      reasoningEffort: aiSettings.reasoningEffort,
      reasoningProtocol: aiSettings.reasoningProtocol,
      signal: request.signal,
      systemPrompt:
        taskInput.taskType === "generate-chapter"
          ? `${promptBundle.system}\n\n${chapterProsePrimaryInstruction()}`
          : promptBundle.system,
      temperature: Math.min(aiSettings.temperature, 0.9),
      timeoutMs: Math.max(
        aiSettings.streamIdleTimeoutMs,
        taskInput.taskType === "generate-chapter"
          ? chapterGenerationTimeoutMs(NOVEL_AGENT_REQUEST_TIMEOUT_MS)
          : NOVEL_AGENT_REQUEST_TIMEOUT_MS,
      ),
      userPrompt:
        taskInput.taskType === "generate-chapter"
          ? `${promptBundle.user}\n\n${chapterProsePrimaryInstruction()}`
          : promptBundle.user,
    };
    const taskId = createId("novel_task");
    const createdAt = new Date().toISOString();
    let generated = await aiRuntime
      .generateText(generationInput)
      .catch(async (error) => {
        const retryMaxTokens =
          taskInput.taskType === "generate-chapter"
            ? chapterRetryMaxTokens(generationInput.maxTokens ?? 0, error, {
                model: activeModel,
                provider: activeProvider,
                reasoningProtocol: aiSettings.reasoningProtocol,
              })
            : taskInput.taskType === "review-draft"
              ? chapterQualityReviewRetryMaxTokens(
                  generationInput.maxTokens ?? 0,
                  error,
                )
              : null;

        if (!retryMaxTokens) {
          throw error;
        }

        return aiRuntime.generateText({
          ...generationInput,
          maxTokens: retryMaxTokens,
        });
      });
    const taskRecord: NovelAgentTaskRecord = {
      id: taskId,
      type: taskInput.taskType,
      sceneId: taskInput.sceneId,
      chapterId: taskInput.chapterId,
      plotTreeActId,
      selectedText: taskInput.selection?.text,
      prompt,
      contextManifest: promptBundle.contextManifest,
      modelProvider: generated.provider,
      modelId: generated.model,
      createdAt,
    };
    let normalizedResult = normalizeNovelAgentCenterResult(
      generated.text,
      taskId,
    );
    if (taskInput.taskType === "generate-chapter") {
      const chapter = project.chapters.find(
        (entry) => entry.id === taskInput.chapterId,
      );
      const parseChapter = (text: string) => {
        const result = normalizeNovelAgentCenterResult(text, taskId);
        if (!hasSaveableChapterDraft(result.options)) {
          const rawDraft = recoverRawChapterDraft(text, {
            fallbackSummary: chapter?.summary ?? "",
            fallbackTitle: chapter?.title ?? "未命名章节",
            minimumCharacters: aiSettings.chapterWordCountMinimum,
            taskId,
          });
          if (rawDraft)
            return {
              ...result,
              options: [rawDraft],
              reviewMarkdown: undefined,
            };
        }
        return result;
      };
      let chapterResult = parseChapter(generated.text);
      normalizedResult = await enforceChapterWordCount({
        result: chapterResult,
        minimum: aiSettings.chapterWordCountMinimum,
        maximum: aiSettings.chapterWordCountMaximum,
        revise: async (draftText, repairRequest) => {
          const repairTask = buildNovelAgentTaskInput(project, {
            ...body,
            currentDraft: draftText,
            excludeExistingProse: false,
            optionCount: 1,
            prompt: `${taskInput.userPrompt}\n\n${repairRequest}`,
          });
          const repairPrompt = prepareNovelAgentPrompt(project, repairTask);
          const repaired = await aiRuntime.generateText({
            ...generationInput,
            systemPrompt: repairPrompt.system,
            userPrompt: repairPrompt.user,
          });
          return parseChapter(repaired.text);
        },
      });
    }
    if (taskInput.taskType === "plot-branches") {
      const protagonistName =
        project.characters
          .filter(isCharacterProtagonist)
          .map(getCharacterNarrativeName)
          .find(Boolean) ??
        generatedProtagonistName(normalizedResult.artifactPatches);
      if (protagonistName) {
        normalizedResult = replaceVisibleProtagonistPlaceholder(
          normalizedResult,
          protagonistName,
        );
      }
    }
    const generatedDraft =
      taskInput.taskType === "generate-chapter"
        ? normalizedResult.options.find((option) => option.draftText?.trim())
        : undefined;

    if (generatedDraft?.draftText?.trim() && shouldReviewDraft) {
      const reviewChapterQuality = async (
        draftText: string,
        phase: "initial" | "final",
      ) => {
        const proseAnalysis = analyzeChapterProseQuality({
          chapters: project.chapters,
          chapterControls: project.chapterControlCards,
          currentChapterId: taskInput.chapterId ?? "",
          currentContent: draftText,
        });
        const qualityTaskInput = buildNovelAgentTaskInput(project, {
          assistantModel: activeModel,
          assistantProvider: activeProvider,
          chapterId: taskInput.chapterId,
          currentDraft: draftText,
          optionCount: 1,
          plotTreeActId: taskInput.plotTreeActId,
          prompt: buildChapterQualityReviewRequest({
            deterministicEvidence:
              formatChapterProseQualityEvidence(proseAnalysis),
            phase,
            originalRequest: taskInput.userPrompt,
          }),
          sceneId: taskInput.sceneId,
          taskType: "review-draft",
        });
        const qualityPrompt = prepareNovelAgentPrompt(
          project,
          qualityTaskInput,
        );
        const qualityGenerationInput = {
          ...generationInput,
          maxTokens: chapterQualityReviewMaxTokens(aiSettings.maxTokens),
          systemPrompt: qualityPrompt.system,
          temperature: Math.min(aiSettings.temperature, 0.35),
          userPrompt: qualityPrompt.user,
        };
        const qualityGenerated = await aiRuntime
          .generateText(qualityGenerationInput)
          .catch(async (error) => {
            const retryMaxTokens = chapterQualityReviewRetryMaxTokens(
              qualityGenerationInput.maxTokens,
              error,
            );

            if (!retryMaxTokens) {
              throw error;
            }

            return aiRuntime.generateText({
              ...qualityGenerationInput,
              maxTokens: retryMaxTokens,
            });
          });

        return normalizeNovelAgentCenterResult(
          qualityGenerated.text,
          `${taskId}_quality_${phase}`,
        ).qualityReview;
      };
      const initialReview = await reviewChapterQuality(
        generatedDraft.draftText,
        "initial",
      ).catch(() => undefined);

      normalizedResult = {
        ...normalizedResult,
        qualityReview: initialReview ?? normalizedResult.qualityReview,
      };

      if (needsChapterQualityRepair(initialReview)) {
        const revisionTaskInput = buildNovelAgentTaskInput(project, {
          assistantModel: activeModel,
          assistantProvider: activeProvider,
          chapterId: taskInput.chapterId,
          currentDraft: generatedDraft.draftText,
          optionCount: 1,
          plotTreeActId: taskInput.plotTreeActId,
          prompt: buildChapterQualityRevisionRequest({
            originalRequest: taskInput.userPrompt,
            review: initialReview!,
          }),
          sceneId: taskInput.sceneId,
          taskType: "revise-draft",
        });
        const revisionPrompt = prepareNovelAgentPrompt(
          project,
          revisionTaskInput,
        );
        const revisionGenerated = await aiRuntime
          .generateText({
            ...generationInput,
            systemPrompt: revisionPrompt.system,
            temperature: Math.min(aiSettings.temperature, 0.55),
            userPrompt: revisionPrompt.user,
          })
          .catch(() => null);

        if (revisionGenerated) {
          const revisionResult = normalizeNovelAgentCenterResult(
            revisionGenerated.text,
            `${taskId}_quality_revision`,
          );
          const revisedDraft = revisionResult.options.find((option) =>
            option.draftText?.trim(),
          );

          if (revisedDraft?.draftText?.trim()) {
            const revisedDraftText = revisedDraft.draftText.trim();
            const finalReview = await reviewChapterQuality(
              revisedDraftText,
              "final",
            ).catch(() => undefined);
            if (
              shouldAdoptChapterQualityRevision(initialReview, finalReview, {
                draftText: revisedDraftText,
                minimum: aiSettings.chapterWordCountMinimum,
                maximum: aiSettings.chapterWordCountMaximum,
              })
            ) {
              normalizedResult = {
                ...normalizedResult,
                options: normalizedResult.options.map((option) =>
                  option.id === generatedDraft.id
                    ? {
                        ...option,
                        title: revisedDraft.title.trim() || option.title,
                        summary: revisedDraft.summary.trim() || option.summary,
                        draftText: revisedDraftText,
                        rationale:
                          revisedDraft.rationale.trim() || option.rationale,
                        risks:
                          revisedDraft.risks.length > 0
                            ? revisedDraft.risks
                            : option.risks,
                      }
                    : option,
                ),
                qualityReview: finalReview,
                revisionMarkdown:
                  revisionResult.revisionMarkdown ??
                  normalizedResult.revisionMarkdown,
              };
            }
          }
        }
      }
    }
    const patchApplication = applyArtifactPatches(
      project,
      normalizedResult.artifactPatches,
      {
        // Plot directions remain proposals until the author adopts one. This keeps
        // a branch's new characters and places out of the canon until selection.
        proposeOnly: taskInput.taskType === "plot-branches",
        settings,
      },
    );
    const updatedPatches = withPatchUi(patchApplication.updatedPatches);
    const responseResult = {
      ...normalizedResult,
      artifactPatches: updatedPatches,
    };

    // A manual prose review used to exist only in the editor's sessionStorage.
    // Persist the completed report with the scene so reopening a project can
    // restore both the report and its deterministic warning highlights. The
    // exact checked draft is retained solely as a staleness guard.
    if (
      isChapterQualityReview &&
      taskInput.sceneId &&
      taskInput.currentDraft.trim() &&
      responseResult.qualityReview
    ) {
      const reviewedScene = project.scenes.find(
        (scene) => scene.id === taskInput.sceneId,
      );
      if (reviewedScene) {
        reviewedScene.proseQualityReview = {
          analysis: qualityAnalysis,
          checkedContent: taskInput.currentDraft.trim(),
          completedAt: createdAt,
          review: responseResult.qualityReview,
          warningsVisible: true,
        };
      }
    }

    // The normal sidebar keeps generated prose as an adoptable option.  A
    // plot-tree batch is an explicit "generate chapter正文" command, so its
    // selected (single) option is saved straight into the chapter workspace.
    // Keeping this opt-in preserves the sidebar's existing review-before-use
    // behavior while letting both paths share the same skill, context bundle,
    // model settings and target-word-count policy.
    if (body.saveGeneratedDraft && taskInput.taskType === "generate-chapter") {
      const draftOption = responseResult.options.find((option) =>
        option.draftText?.trim(),
      );
      const prose = draftOption?.draftText?.trim();
      const targetChapter = taskInput.chapterId
        ? project.chapters.find((chapter) => chapter.id === taskInput.chapterId)
        : null;
      const targetScene = taskInput.sceneId
        ? project.scenes.find((scene) => scene.id === taskInput.sceneId)
        : null;

      if (!draftOption || !prose || !targetChapter || !targetScene) {
        return jsonError("AI 未返回可保存的完整章节正文。", 422);
      }

      targetChapter.title = draftOption.title.trim() || targetChapter.title;
      targetChapter.summary =
        draftOption.summary.trim() || targetChapter.summary;
      targetChapter.content = prose;
      targetScene.title = targetChapter.title;
      targetScene.context = prose;
      // Rich content is intentionally cleared: the editor will convert the
      // saved manuscript text to its normal editable HTML representation.
      targetScene.richContent = "";
      if (!targetChapter.sceneIds.includes(targetScene.id)) {
        targetChapter.sceneIds.push(targetScene.id);
      }
      const targetAct = targetChapter.plotTreeActId
        ? project.plotTree.acts.find(
            (act) => act.id === targetChapter.plotTreeActId,
          )
        : null;
      if (responseResult.continuity) {
        applyGeneratedContinuity(project, responseResult.continuity, createdAt);
      }
      if (targetAct) syncGeneratedActContinuity(project, targetAct, createdAt);
      const previousProposalIndex = project.storySystem.commits.findIndex(
        (commit) =>
          commit.chapterId === targetChapter.id && commit.status === "proposed",
      );
      const factProposal = createStoryFactProposal({
        actId: targetAct?.id,
        chapterId: targetChapter.id,
        chapterTitle: targetChapter.title,
        project,
        summary:
          responseResult.storyFacts?.summary ||
          targetChapter.summary ||
          draftOption.summary ||
          "正文已生成，等待确认故事事实。",
        extractedThreadUpdates: responseResult.storyFacts?.threadUpdates,
        readerKnowledgeUpdates:
          responseResult.storyFacts?.readerKnowledgeUpdates,
        updatedAt: createdAt,
      });
      if (previousProposalIndex >= 0) {
        project.storySystem.commits[previousProposalIndex] = factProposal;
      } else {
        project.storySystem.commits.push(factProposal);
      }
    }

    project.novelAgentTasks.push(taskRecord);
    project.novelAgentResults.push(cleanResultForStorage(responseResult));
    project.artifactPatchHistory.push(
      ...updatedPatches.map(cleanPatchForStorage),
    );
    project.status = projectStatusAfterNovelAgentTask({
      current: project.status,
      hasSceneTarget: Boolean(taskInput.sceneId),
      taskType: taskInput.taskType,
    });
    if (
      taskInput.taskType === "plot-branches" &&
      (plotTreeActId || taskInput.chapterId) &&
      project.plotTree.acts.some(
        (act) => act.id === (plotTreeActId || taskInput.chapterId),
      )
    ) {
      project.plotTree.recommendationBatches.push({
        actId: plotTreeActId || taskInput.chapterId!,
        taskId,
        createdAt,
      });
    }
    project.modifiedAt = new Date().toISOString();
    await storage.saveProject(project);

    return NextResponse.json({
      artifactPatches: updatedPatches,
      capabilities: generated.capabilities,
      model: generated.model,
      provider: generated.provider,
      qualityAnalysis,
      result: responseResult,
      taskId,
    } satisfies NovelAgentResponseBody);
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message.trim()
        : "Novel agent request failed.";

    console.error("Novel agent request failed.", error);
    return jsonError(message, 502);
  }
}
