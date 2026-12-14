import { NextResponse } from "next/server";

import { createId } from "@kaminoval/common";
import type {
  ArtifactPatchRecord,
  ChapterGenerationRecord,
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
  ProjectData,
} from "@kaminoval/domain";
import {
  aiRuntime,
  isSupportedAiProvider,
  type GenerateTextInput,
  type SupportedAiProvider,
} from "@kaminoval/providers";
import { prepareNovelAgentPrompt } from "@kaminoval/skills";

import { loadEffectiveAiSettings } from "../../../../../../lib/effective-ai-settings";
import { applyGeneratedContinuity } from "../../../../../../lib/chapter-continuity";
import {
  chapterWordCountInstruction,
  enforceChapterWordCount,
} from "../../../../../../lib/chapter-word-count";
import {
  chapterRetryMaxTokens,
  chapterGenerationTimeoutMs,
  chapterMaxTokens,
} from "../../../../../../lib/chapter-generation-tokens";
import {
  chapterProsePrimaryInstruction,
  hasSaveableChapterDraft,
} from "../../../../../../lib/chapter-draft-recovery";
import {
  buildChapterQualityReviewRequest,
  buildChapterQualityRevisionRequest,
  chapterQualityReviewMaxTokens,
  chapterQualityReviewRetryMaxTokens,
  needsChapterQualityRepair,
  shouldAdoptChapterQualityRevision,
} from "../../../../../../lib/chapter-quality";
import {
  analyzeChapterProseQuality,
  buildChapterGenerationCraftBrief,
  buildChapterVariationBrief,
  formatChapterProseQualityEvidence,
} from "../../../../../../lib/chapter-prose-quality";
import { applyArtifactPatches } from "../../../../../../lib/novel-agent/artifact-patches";
import { buildNovelAgentTaskInput } from "../../../../../../lib/novel-agent/context";
import {
  describeNovelAgentChapterResponse,
  normalizeNovelAgentCenterResult,
  recoverRawChapterDraft,
  visibleNovelAgentResponse,
} from "../../../../../../lib/novel-agent/result-normalizer";
import { resetRequestedChapterProgress } from "../../../../../../lib/plot-tree-prose-regeneration";
import { normalizeNovelAgentSettings } from "../../../../../../lib/novel-agent/settings";
import type { NovelAgentResponseBody } from "../../../../../../lib/novel-agent/types";
import { getStorage } from "../../../../../../lib/storage";
import { syncGeneratedActContinuity } from "../../../../../../lib/plot-tree-continuity";
import { calibrateChapterRhythmPlanForGeneration } from "../../../../../../lib/chapter-rhythm-planning";
import { createStoryFactProposal } from "../../../../../../lib/story-fact-system";
import { projectStatusAfterNovelAgentTask } from "../../../../../../lib/writing-workflow";

interface BatchChapter {
  chapterId?: string;
  prompt?: string;
  sceneId?: string;
}

interface BatchPayload {
  actId?: string;
  chapters?: BatchChapter[];
  /** Confirmed and single-chapter regeneration must not feed old prose to the model. */
  regenerate?: boolean;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const actId = new URL(request.url).searchParams.get("actId")?.trim();
  if (!actId) return jsonError("Plot-tree act ID is required.", 400);

  const { projectId } = await context.params;
  const project = await getStorage().loadProject(projectId);
  if (!project) return jsonError("Project not found.", 404);
  const act = project.plotTree.acts.find((entry) => entry.id === actId);
  if (!act) return jsonError("Plot-tree act not found.", 404);

  const total = Math.max(0, act.chapterEnd - act.chapterStart + 1);
  const progress = act.proseGeneration;
  return NextResponse.json({
    progress: progress
      ? {
          completed: progress.completedChapterIds.length,
          currentChapterNumber: progress.currentChapterNumber,
          error: progress.error,
          stage: progress.stage,
          status: progress.status,
          statusMessage: progress.statusMessage,
          total,
          updatedAt: progress.updatedAt,
        }
      : { completed: 0, status: "idle", total },
  });
}

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function normalizeProvider(
  value: string | undefined,
): SupportedAiProvider | undefined {
  return value && isSupportedAiProvider(value) ? value : undefined;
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

const MAX_CHAPTER_GENERATION_RECORDS = 240;
const MAX_GENERATION_RESPONSE_CHARACTERS = 120_000;

function retainVisibleGenerationResponse(rawText: string) {
  const visibleResponse = visibleNovelAgentResponse(rawText);
  const characters = Array.from(visibleResponse);
  if (characters.length <= MAX_GENERATION_RESPONSE_CHARACTERS) {
    return {
      responseText: visibleResponse || undefined,
      responseTruncated: false,
    };
  }
  return {
    responseText: characters
      .slice(0, MAX_GENERATION_RESPONSE_CHARACTERS)
      .join(""),
    responseTruncated: true,
  };
}

function updateChapterGenerationRecord(
  project: ProjectData,
  recordId: string,
  changes: Partial<ChapterGenerationRecord>,
) {
  const record = project.chapterGenerationRecords.find(
    (candidate) => candidate.id === recordId,
  );
  if (record) Object.assign(record, changes);
  return record;
}

function isWrittenCharacterIdentityReveal(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  prose: string,
) {
  if (patch.kind !== "character" || !patch.targetId) return false;
  const character = project.characters.find(
    (candidate) => candidate.id === patch.targetId,
  );
  if (!character || character.identityStatus !== "concealed") return false;
  if (!prose.includes(character.name)) return false;

  try {
    const operations = JSON.parse(patch.operationsJson) as unknown;
    return (
      Array.isArray(operations) &&
      operations.some((operation) => {
        if (
          !operation ||
          typeof operation !== "object" ||
          Array.isArray(operation)
        )
          return false;
        const candidate = operation as Record<string, unknown>;
        const name = candidate.op ?? candidate.type ?? candidate.action;
        return (
          typeof name === "string" &&
          ["reveal-identity", "reveal-character-identity"].includes(name.trim())
        );
      })
    );
  } catch {
    return false;
  }
}

function mergePatchUpdates(...groups: ArtifactPatchRecord[][]) {
  const patchesById = new Map<string, ArtifactPatchRecord>();
  for (const patch of groups.flat()) patchesById.set(patch.id, patch);
  return [...patchesById.values()];
}

/**
 * Generates an act as one server-side batch.  Static project material is read
 * once; after each chapter the in-memory project is updated so the next model
 * call sees fresh prose and continuity without another storage read.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  let projectForRecovery: ProjectData | null = null;
  let actIdForRecovery = "";
  let storageForRecovery: ReturnType<typeof getStorage> | null = null;
  let generationRecordIdForRecovery = "";

  try {
    const { projectId } = await context.params;
    const payload = (await request.json()) as BatchPayload;
    const excludeExistingProse = payload.regenerate === true;
    const chapters = (payload.chapters ?? [])
      .map((chapter) => ({
        chapterId: chapter.chapterId?.trim() ?? "",
        prompt: chapter.prompt?.trim() ?? "",
        sceneId: chapter.sceneId?.trim() ?? "",
      }))
      .filter(
        (chapter) => chapter.chapterId && chapter.sceneId && chapter.prompt,
      )
      .slice(0, 24);

    if (!payload.actId?.trim() || chapters.length === 0) {
      return jsonError("No plot-tree chapters were supplied.", 400);
    }

    const storage = getStorage();
    storageForRecovery = storage;
    const project = await storage.loadProject(projectId);
    if (!project) return jsonError("Project not found.", 404);
    const act = project.plotTree.acts.find(
      (entry) => entry.id === payload.actId,
    );
    if (!act) {
      return jsonError("Plot-tree act not found.", 404);
    }
    const actChapterCount = act.chapterEnd - act.chapterStart + 1;
    // An edited outline can leave legacy chapter records associated with the
    // act. Only the chapter slots inside its current, author-confirmed range
    // are valid batch targets; never let a stale ninth record extend an
    // eight-chapter act.
    const actChapterIds = project.chapters
      .filter((chapter) => chapter.plotTreeActId === act.id)
      .slice(0, actChapterCount)
      .map((chapter) => chapter.id);
    const actChapterIdSet = new Set(actChapterIds);
    const requestedChapterIds = chapters.map((chapter) => chapter.chapterId);
    if (
      new Set(requestedChapterIds).size !== requestedChapterIds.length ||
      requestedChapterIds.some((chapterId) => !actChapterIdSet.has(chapterId))
    ) {
      return jsonError(
        "A requested chapter is outside the current act range.",
        409,
      );
    }
    projectForRecovery = project;
    actIdForRecovery = act.id;

    const settings = normalizeNovelAgentSettings(project.novelAgentSettings);
    project.novelAgentSettings = settings;
    if (!settings.enabled)
      return jsonError("Novel agent is disabled for this project.", 400);

    const aiSettings = await loadEffectiveAiSettings(storage);
    if (!aiSettings.apiKey) {
      return jsonError(
        "Please configure the current provider API key in settings first.",
        400,
      );
    }
    const activeProvider = aiSettings.provider;
    const activeModel = aiSettings.model;
    const activeProfile = aiRuntime.resolveModelProfile(
      activeModel,
      activeProvider,
    );
    const completedChapterIds = resetRequestedChapterProgress({
      completedChapterIds: act.proseGeneration?.completedChapterIds ?? [],
      requestedChapterIds,
      validChapterIds: actChapterIds,
    });
    const startedAt = new Date().toISOString();
    act.proseGeneration = {
      completedChapterIds,
      startedAt,
      stage: "preparing",
      status: "running",
      statusMessage: "正在核对章节工作区与连续性资料。",
      updatedAt: startedAt,
    };
    project.modifiedAt = startedAt;
    await storage.saveProject(project);

    const updateProgress = async (
      progress: Pick<
        NonNullable<typeof act.proseGeneration>,
        "currentChapterId" | "currentChapterNumber" | "stage" | "statusMessage"
      >,
    ) => {
      const existingProgress = act.proseGeneration;
      if (!existingProgress) return;
      const updatedAt = new Date().toISOString();
      act.proseGeneration = {
        ...existingProgress,
        ...progress,
        status: "running",
        updatedAt,
      };
      project.modifiedAt = updatedAt;
      await storage.saveProject(project);
    };

    for (const chapterRequest of chapters) {
      const chapter = project.chapters.find(
        (entry) => entry.id === chapterRequest.chapterId,
      );
      const scene = project.scenes.find(
        (entry) => entry.id === chapterRequest.sceneId,
      );
      if (!chapter || !scene || scene.chapterId !== chapter.id) {
        return jsonError("A target chapter workspace is unavailable.", 409);
      }
      const targetChapterIndex = actChapterIds.indexOf(chapter.id);
      if (targetChapterIndex < 0) {
        return jsonError(
          "A requested chapter is outside the current act range.",
          409,
        );
      }
      calibrateChapterRhythmPlanForGeneration(
        project,
        act,
        chapter.id,
        new Date().toISOString(),
      );
      const targetChapterNumber = act.chapterStart + targetChapterIndex;

      await updateProgress({
        currentChapterId: chapter.id,
        currentChapterNumber: targetChapterNumber,
        stage: "preparing",
        statusMessage: `第 ${targetChapterNumber} 章：整理连续性、章节控制卡与文风约束。`,
      });

      const taskInput = buildNovelAgentTaskInput(project, {
        chapterId: chapter.id,
        currentDraft: "",
        excludeExistingProse,
        optionCount: 1,
        plotTreeActId: payload.actId,
        prompt: `${chapterRequest.prompt}\n\n${chapterWordCountInstruction(
          aiSettings.chapterWordCountMinimum,
          aiSettings.chapterWordCountMaximum,
        )}\n\n${buildChapterVariationBrief({
          chapters: project.chapters,
          chapterControls: project.chapterControlCards,
          currentChapterId: chapter.id,
        })}\n\n${buildChapterGenerationCraftBrief()}`,
        sceneId: scene.id,
        taskType: "generate-chapter",
      });
      const promptBundle = prepareNovelAgentPrompt(project, taskInput);
      const generationInput: GenerateTextInput = {
        apiKey: aiSettings.apiKey,
        baseUrl: aiSettings.baseUrl,
        capabilities: activeProfile
          ? aiRuntime.createCapabilitySnapshot(activeModel, activeProvider)
          : undefined,
        maxTokens: chapterMaxTokens(
          aiSettings.maxTokens,
          aiSettings.chapterWordCountMaximum,
          {
            model: activeModel,
            provider: activeProvider,
            reasoningProtocol: aiSettings.reasoningProtocol,
          },
        ),
        model: activeModel,
        provider: activeProvider,
        proxyEnabled: aiSettings.proxyEnabled,
        proxyUrl: aiSettings.proxyUrl,
        reasoningEffort: aiSettings.reasoningEffort,
        reasoningProtocol: aiSettings.reasoningProtocol,
        signal: request.signal,
        systemPrompt: `${promptBundle.system}\n\n${chapterProsePrimaryInstruction(targetChapterNumber)}`,
        temperature: Math.min(aiSettings.temperature, 0.9),
        timeoutMs: chapterGenerationTimeoutMs(aiSettings.streamIdleTimeoutMs),
        userPrompt: `${promptBundle.user}\n\n${chapterProsePrimaryInstruction(targetChapterNumber)}`,
      };
      await updateProgress({
        currentChapterId: chapter.id,
        currentChapterNumber: targetChapterNumber,
        stage: "generating",
        statusMessage: `第 ${targetChapterNumber} 章：正在生成正文。`,
      });
      // Persist the audit entry before contacting the provider. A timeout,
      // malformed response, or process interruption must remain traceable.
      const taskId = createId("novel_task");
      const createdAt = new Date().toISOString();
      const generationRecord: ChapterGenerationRecord = {
        id: createId("chapter_generation"),
        taskId,
        actId: act.id,
        chapterId: chapter.id,
        chapterNumber: targetChapterNumber,
        chapterTitle: chapter.title,
        modelProvider: activeProvider,
        modelId: activeModel,
        status: "running",
        parseMode: "unparsed",
        createdAt,
        updatedAt: createdAt,
      };
      project.chapterGenerationRecords.push(generationRecord);
      project.chapterGenerationRecords = project.chapterGenerationRecords.slice(
        -MAX_CHAPTER_GENERATION_RECORDS,
      );
      generationRecordIdForRecovery = generationRecord.id;
      project.modifiedAt = createdAt;
      await storage.saveProject(project);
      let generated = await aiRuntime
        .generateText(generationInput)
        .catch(async (error) => {
          const retryMaxTokens = chapterRetryMaxTokens(
            generationInput.maxTokens ?? 0,
            error,
            {
              model: activeModel,
              provider: activeProvider,
              reasoningProtocol: aiSettings.reasoningProtocol,
            },
          );

          if (!retryMaxTokens) {
            throw error;
          }

          return aiRuntime.generateText({
            ...generationInput,
            maxTokens: retryMaxTokens,
          });
        });
      const parseChapter = (text: string) => {
        let result = normalizeNovelAgentCenterResult(text, taskId);
        if (!hasSaveableChapterDraft(result.options)) {
          const rawDraft = recoverRawChapterDraft(text, {
            fallbackSummary: chapter.summary,
            fallbackTitle: chapter.title,
            minimumCharacters: aiSettings.chapterWordCountMinimum,
            taskId,
          });
          if (rawDraft) {
            result = {
              ...result,
              options: [rawDraft],
              reviewMarkdown: undefined,
            };
          }
        }
        return result;
      };
      let normalized = parseChapter(generated.text);
      let parseMode: ChapterGenerationRecord["parseMode"] = "json";
      if (normalized.options.some((option) => option.draftText?.trim())) {
        parseMode = normalized.options.some((option) =>
          option.rationale.includes("未按 JSON 包装"),
        )
          ? "raw-fallback"
          : "json";
      }
      let lengthRepairResponse = generated.text;
      normalized = await enforceChapterWordCount({
        result: normalized,
        minimum: aiSettings.chapterWordCountMinimum,
        maximum: aiSettings.chapterWordCountMaximum,
        revise: async (draftText, repairRequest) => {
          await updateProgress({
            stage: "revising",
            statusMessage: `第 ${targetChapterNumber} 章：正文篇幅未达标，正在按字数范围修订。`,
          });
          const repairTask = buildNovelAgentTaskInput(project, {
            chapterId: chapter.id,
            currentDraft: draftText,
            optionCount: 1,
            plotTreeActId: payload.actId,
            prompt: `${taskInput.userPrompt}\n\n${repairRequest}`,
            sceneId: scene.id,
            taskType: "generate-chapter",
          });
          const repairPrompt = prepareNovelAgentPrompt(project, repairTask);
          const repaired = await aiRuntime.generateText({
            ...generationInput,
            systemPrompt: repairPrompt.system,
            userPrompt: repairPrompt.user,
          });
          lengthRepairResponse = repaired.text;
          const result = parseChapter(repaired.text);
          if (!hasSaveableChapterDraft(result.options)) return result;
          parseMode = result.options.some((option) =>
            option.rationale.includes("未按 JSON 包装"),
          )
            ? "raw-fallback"
            : "json";
          return result;
        },
      }).catch((error) => {
        // Retain failed candidates in the audit record, never in canonical prose.
        updateChapterGenerationRecord(project, generationRecord.id, {
          ...retainVisibleGenerationResponse(lengthRepairResponse),
          parseMode,
        });
        throw error;
      });
      const generatedDraft = normalized.options.find((option) =>
        option.draftText?.trim(),
      );

      if (generatedDraft?.draftText?.trim()) {
        await updateProgress({
          currentChapterId: chapter.id,
          currentChapterNumber: targetChapterNumber,
          stage: "saving",
          statusMessage: `第 ${targetChapterNumber} 章：已收到正文，正在保存初稿。`,
        });
        // Checkpoint the primary manuscript before optional quality work.
        // A later review or automatic-revision request must never discard a
        // complete chapter that the generation request has already returned.
        if (chapter.content?.trim() || scene.context.trim()) {
          project.chapterRevisionHistory.push({
            chapterId: chapter.id,
            content: chapter.content?.trim() || scene.context,
            createdAt,
            richContent: scene.richContent,
            sceneId: scene.id,
            source: "ai-generation",
            title: chapter.title,
          });
          project.chapterRevisionHistory =
            project.chapterRevisionHistory.slice(-160);
        }
        chapter.title = generatedDraft.title.trim() || chapter.title;
        chapter.summary = generatedDraft.summary.trim() || chapter.summary;
        chapter.content = generatedDraft.draftText.trim();
        scene.title = chapter.title;
        scene.context = chapter.content;
        scene.richContent = "";
        if (!chapter.sceneIds.includes(scene.id))
          chapter.sceneIds.push(scene.id);
        project.modifiedAt = createdAt;
        updateChapterGenerationRecord(project, generationRecord.id, {
          chapterTitle: chapter.title,
          modelProvider: generated.provider,
          modelId: generated.model,
          parseMode,
          status: "saved",
          updatedAt: new Date().toISOString(),
        });
        await storage.saveProject(project);
        // The manuscript checkpoint and its successful audit state are durable
        // now. Later optional review work must not rewrite it as a failure.
        generationRecordIdForRecovery = "";

        const reviewChapterQuality = async (
          draftText: string,
          phase: "initial" | "final",
        ) => {
          await updateProgress({
            currentChapterId: chapter.id,
            currentChapterNumber: targetChapterNumber,
            stage: "reviewing",
            statusMessage:
              phase === "initial"
                ? `第 ${targetChapterNumber} 章：正在执行质量检测。`
                : `第 ${targetChapterNumber} 章：正在复核修订后的质量。`,
          });
          const proseAnalysis = analyzeChapterProseQuality({
            chapters: project.chapters,
            chapterControls: project.chapterControlCards,
            currentChapterId: chapter.id,
            currentContent: draftText,
          });
          const qualityTaskInput = buildNovelAgentTaskInput(project, {
            chapterId: chapter.id,
            currentDraft: draftText,
            optionCount: 1,
            plotTreeActId: payload.actId,
            prompt: buildChapterQualityReviewRequest({
              deterministicEvidence:
                formatChapterProseQualityEvidence(proseAnalysis),
              phase,
              originalRequest: taskInput.userPrompt,
            }),
            sceneId: scene.id,
            taskType: "review-draft",
          });
          const qualityPrompt = prepareNovelAgentPrompt(
            project,
            qualityTaskInput,
          );
          const qualityInput: GenerateTextInput = {
            ...generationInput,
            maxTokens: chapterQualityReviewMaxTokens(aiSettings.maxTokens),
            systemPrompt: qualityPrompt.system,
            temperature: Math.min(aiSettings.temperature, 0.35),
            userPrompt: qualityPrompt.user,
          };
          const qualityGenerated = await aiRuntime
            .generateText(qualityInput)
            .catch(async (error) => {
              const retryMaxTokens = chapterQualityReviewRetryMaxTokens(
                qualityInput.maxTokens ?? 0,
                error,
              );
              if (!retryMaxTokens) throw error;

              return aiRuntime.generateText({
                ...qualityInput,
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

        normalized = {
          ...normalized,
          qualityReview: initialReview ?? normalized.qualityReview,
        };

        if (needsChapterQualityRepair(initialReview)) {
          await updateProgress({
            currentChapterId: chapter.id,
            currentChapterNumber: targetChapterNumber,
            stage: "revising",
            statusMessage: `第 ${targetChapterNumber} 章：根据质检结果进行必要修订。`,
          });
          const revisionTaskInput = buildNovelAgentTaskInput(project, {
            chapterId: chapter.id,
            currentDraft: generatedDraft.draftText,
            optionCount: 1,
            plotTreeActId: payload.actId,
            prompt: buildChapterQualityRevisionRequest({
              originalRequest: taskInput.userPrompt,
              review: initialReview!,
            }),
            sceneId: scene.id,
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
                shouldAdoptChapterQualityRevision(
                  initialReview,
                  finalReview,
                  {
                    draftText: revisedDraftText,
                    minimum: aiSettings.chapterWordCountMinimum,
                    maximum: aiSettings.chapterWordCountMaximum,
                  },
                )
              ) {
                normalized = {
                  ...normalized,
                  options: normalized.options.map((option) =>
                    option.id === generatedDraft.id
                      ? {
                          ...option,
                          title: revisedDraft.title.trim() || option.title,
                          summary:
                            revisedDraft.summary.trim() || option.summary,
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
                    normalized.revisionMarkdown,
                };
              }
            }
          }
        }
      }
      const draftOption = normalized.options.find((option) =>
        option.draftText?.trim(),
      );
      const prose = draftOption?.draftText?.trim();
      if (!draftOption || !prose) {
        const responseSummary = describeNovelAgentChapterResponse(
          generated.text,
        );
        const error = `AI 未返回第 ${targetChapterNumber} 章可保存的完整正文。${responseSummary}`;
        const updatedAt = new Date().toISOString();
        updateChapterGenerationRecord(project, generationRecord.id, {
          ...retainVisibleGenerationResponse(generated.text),
          error,
          modelProvider: generated.provider,
          modelId: generated.model,
          parseMode: "unparsed",
          status: "failed",
          updatedAt,
        });
        act.proseGeneration = {
          ...act.proseGeneration,
          error,
          status: "failed",
          statusMessage: `第 ${targetChapterNumber} 章未获得可保存的完整正文。`,
          updatedAt,
        };
        project.modifiedAt = updatedAt;
        await storage.saveProject(project);
        generationRecordIdForRecovery = "";
        return jsonError(error, 422);
      }

      let patchApplication = applyArtifactPatches(
        project,
        normalized.artifactPatches,
        { settings },
      );
      const writtenRevealPatches = patchApplication.proposed.filter((patch) =>
        isWrittenCharacterIdentityReveal(project, patch, prose),
      );
      if (writtenRevealPatches.length > 0) {
        const revealApplication = applyArtifactPatches(
          project,
          writtenRevealPatches,
          { patchIds: writtenRevealPatches.map((patch) => patch.id) },
        );
        const appliedRevealIds = new Set(
          revealApplication.applied.map((patch) => patch.id),
        );
        patchApplication = {
          ...patchApplication,
          applied: [...patchApplication.applied, ...revealApplication.applied],
          proposed: [
            ...patchApplication.proposed.filter(
              (patch) => !appliedRevealIds.has(patch.id),
            ),
            ...revealApplication.proposed,
          ],
          updatedPatches: mergePatchUpdates(
            patchApplication.updatedPatches,
            revealApplication.updatedPatches,
          ),
        };
      }
      const responseResult = {
        ...normalized,
        artifactPatches: withPatchUi(patchApplication.updatedPatches),
      };

      await updateProgress({
        currentChapterId: chapter.id,
        currentChapterNumber: targetChapterNumber,
        stage: "saving",
        statusMessage: `第 ${targetChapterNumber} 章：正在保存正文并更新连续性。`,
      });

      chapter.title = draftOption.title.trim() || chapter.title;
      chapter.summary = draftOption.summary.trim() || chapter.summary;
      chapter.content = prose;
      scene.title = chapter.title;
      scene.context = prose;
      scene.richContent = "";
      if (!chapter.sceneIds.includes(scene.id)) chapter.sceneIds.push(scene.id);

      const taskRecord: NovelAgentTaskRecord = {
        id: taskId,
        type: taskInput.taskType,
        sceneId: scene.id,
        chapterId: chapter.id,
        plotTreeActId: payload.actId,
        selectedText: undefined,
        prompt: chapterRequest.prompt,
        contextManifest: promptBundle.contextManifest,
        modelProvider: generated.provider,
        modelId: generated.model,
        createdAt,
      };
      project.novelAgentTasks.push(taskRecord);
      project.novelAgentResults.push(cleanResultForStorage(responseResult));
      project.artifactPatchHistory.push(
        ...responseResult.artifactPatches.map(cleanPatchForStorage),
      );
      project.status = projectStatusAfterNovelAgentTask({
        current: project.status,
        hasSceneTarget: true,
        taskType: "generate-chapter",
      });
      if (responseResult.continuity) {
        applyGeneratedContinuity(project, responseResult.continuity, createdAt);
      }
      syncGeneratedActContinuity(project, act, createdAt);
      const previousProposalIndex = project.storySystem.commits.findIndex(
        (commit) =>
          commit.chapterId === chapter.id && commit.status === "proposed",
      );
      const factProposal = createStoryFactProposal({
        actId: act.id,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        project,
        summary:
          responseResult.storyFacts?.summary ||
          chapter.summary ||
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
      project.modifiedAt = createdAt;
      // Persist completed chapters for recovery, but keep using this same
      // in-memory project object for all later chapter prompts.
      await storage.saveProject(project);
      if (!completedChapterIds.includes(chapter.id))
        completedChapterIds.push(chapter.id);
      act.proseGeneration = {
        ...act.proseGeneration,
        completedChapterIds: [...completedChapterIds],
        currentChapterId: chapter.id,
        currentChapterNumber: targetChapterNumber,
        stage: "saving",
        status: "running",
        statusMessage: `第 ${targetChapterNumber} 章已保存，正在处理下一章。`,
        updatedAt: new Date().toISOString(),
      };
      project.modifiedAt = act.proseGeneration.updatedAt;
      await storage.saveProject(project);
      generationRecordIdForRecovery = "";
    }

    const completedAt = new Date().toISOString();
    act.proseGeneration = {
      completedChapterIds: [...completedChapterIds],
      currentChapterNumber: act.chapterEnd,
      startedAt,
      stage: "complete",
      status: "complete",
      statusMessage: `已完成本幕 ${completedChapterIds.length} 章正文的生成与保存。`,
      updatedAt: completedAt,
    };
    project.modifiedAt = completedAt;
    await storage.saveProject(project);

    return NextResponse.json({ completedChapterIds });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Chapter batch generation is unavailable.";
    const act = projectForRecovery?.plotTree.acts.find(
      (entry) => entry.id === actIdForRecovery,
    );
    if (projectForRecovery && storageForRecovery && act?.proseGeneration) {
      const updatedAt = new Date().toISOString();
      if (generationRecordIdForRecovery) {
        updateChapterGenerationRecord(
          projectForRecovery,
          generationRecordIdForRecovery,
          {
            error: message.slice(0, 4000),
            status: "failed",
            updatedAt,
          },
        );
      }
      act.proseGeneration = {
        ...act.proseGeneration,
        error: message.slice(0, 2000),
        status: "failed",
        statusMessage: "生成任务已中断，请查看错误信息后重试。",
        updatedAt,
      };
      projectForRecovery.modifiedAt = updatedAt;
      await storageForRecovery
        .saveProject(projectForRecovery)
        .catch(() => undefined);
    }
    return jsonError(message, 500);
  }
}
