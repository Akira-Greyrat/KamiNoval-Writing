import { createId } from "@kaminoval/common";
import type {
  ArtifactPatchRecord,
  NovelAgentArtifactKind,
  NovelAgentContinuity,
  NovelAgentOptionRecord,
  NovelAgentPatchRisk,
  NovelAgentQualityReview,
  NovelAgentResultRecord,
  NovelAgentTaskType,
  ProjectData,
} from "@kaminoval/domain";

import {
  getNovelAgentSkill,
  type NovelAgentSkillModule,
} from "./novel-agent-skills";
import {
  automaticGenreCapabilityPackIds,
  resolveGenreCapabilityInstructions,
} from "./genre-capability-packs";
import { loadMarkdownSkill } from "./markdown-skill-loader.server";
import {
  serializeActiveWritingStyle,
  serializeAssistantMemory,
  serializeCharacterCanonPolicy,
  serializeCharacterDossiers,
  serializeConcealedIdentityRevealCandidates,
  serializeChapterBridgeContext,
  serializeChapterCanvas,
  serializeChapterPlanningContext,
  serializeContinuityContext,
  serializePlotBranchCharacterDriveContext,
  serializePlotBranchPlanningContext,
  serializePlotBranchProtagonistContext,
  serializePlotBranchStateTransitionContext,
  serializeGraphRetrievalContext,
  serializePlotTreeContext,
  serializeProvisionalActScratchpad,
  serializeProjectOverview,
  serializeRelationshipGraph,
  serializeNarrativeHorizonContext,
  serializeReaderKnowledgeContext,
  serializeStorySystemMemory,
  serializeTimelineContext,
  serializeWorldbuilding,
} from "./novel-agent-tools";
import {
  buildRiskSelectiveReviewPlan,
  formatRiskSelectiveReviewPlan,
} from "./review-plan";
import type {
  NovelAgentContextEntry,
  NovelAgentPromptBundle,
  NovelAgentTaskInput,
} from "./novel-agent-types";

interface PackedNovelAgentContext {
  content: string;
  manifest: string[];
}

export interface NovelAgentNormalizedResult extends NovelAgentResultRecord {
  artifactPatches: ArtifactPatchRecord[];
}

const ARTIFACT_KINDS: readonly NovelAgentArtifactKind[] = [
  "character",
  "chapter",
  "scene",
  "timeline",
  "location",
  "relationship-graph",
  "chapter-canvas",
  "writing-style",
  "worldbuilding",
] as const;

const PATCH_RISKS: readonly NovelAgentPatchRisk[] = [
  "low",
  "medium",
  "high",
] as const;

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function entryBlock(entry: NovelAgentContextEntry) {
  return [
    `<context id="${escapeXml(entry.id)}" title="${escapeXml(entry.title)}">`,
    escapeXml(entry.content),
    "</context>",
  ].join("\n");
}

function truncateEntryBlock(
  entry: NovelAgentContextEntry,
  maxCharacters: number,
) {
  const openTag = `<context id="${escapeXml(entry.id)}" title="${escapeXml(entry.title)}">`;
  const closeTag = "</context>";
  const suffix = "\n[truncated]";
  const wrapperLength = openTag.length + 2 + closeTag.length;
  const availableContentLength = Math.max(
    0,
    maxCharacters - wrapperLength - suffix.length,
  );
  const escapedContent = escapeXml(entry.content);

  if (escapedContent.length <= availableContentLength) {
    return [openTag, escapedContent, closeTag].join("\n");
  }

  let low = 0;
  let high = entry.content.length;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const escapedPrefix = escapeXml(entry.content.slice(0, middle));

    if (escapedPrefix.length <= availableContentLength) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  const content = `${escapeXml(entry.content.slice(0, low))}${suffix}`;

  return [openTag, content, closeTag].join("\n");
}

function textValue(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function normalizeQualityReview(
  value: unknown,
): NovelAgentQualityReview | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const review = value as Record<string, unknown>;
  const items = (Array.isArray(review.items) ? review.items : []).flatMap(
    (value) => {
      if (typeof value !== "object" || value === null) return [];
      const item = value as Record<string, unknown>;
      const label = textValue(item.label).trim();
      if (!label) return [];
      return [
        {
          criteria: stringArray(item.criteria),
          evidence: stringArray(item.evidence),
          label,
          recommendations: stringArray(item.recommendations),
          score: Math.max(
            0,
            Math.min(100, Math.round(Number(item.score) || 0)),
          ),
        },
      ];
    },
  );

  return items.length > 0
    ? { items, overallSummary: textValue(review.overallSummary).trim() }
    : undefined;
}

function chapterCountValue(value: unknown) {
  const count = typeof value === "number" ? value : Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 12
    ? count
    : undefined;
}

function outlineBeats(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const beats = value
    .flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        return [];
      const beat = entry as Record<string, unknown>;
      const label = textValue(beat.label).slice(0, 60);
      const content = textValue(beat.content).slice(0, 5000);
      return label && content ? [{ label, content }] : [];
    })
    .slice(0, 12);
  return beats.length >= 3 ? beats : undefined;
}

function longLineChanges(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const validKinds = new Set([
    "main",
    "growth",
    "suspense",
    "truth",
    "relationship",
  ]);
  const changes = value
    .flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        return [];
      const change = entry as Record<string, unknown>;
      const kind = textValue(change.kind);
      const title = textValue(change.title).slice(0, 60);
      const detail = textValue(change.change).slice(0, 800);
      const threadIds = stringArray(change.threadIds).slice(0, 8);
      return validKinds.has(kind) && title && detail
        ? [
            {
              kind: kind as
                "main" | "growth" | "suspense" | "truth" | "relationship",
              title,
              change: detail,
              threadIds,
            },
          ]
        : [];
    })
    .slice(0, 8);
  return changes.length ? changes : undefined;
}

function trajectoryValue(value: unknown) {
  const trajectory = textValue(value);
  return ["continue", "converge", "finale", "epilogue"].includes(trajectory)
    ? (trajectory as "continue" | "converge" | "finale" | "epilogue")
    : undefined;
}

function storyFactsValue(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const facts = value as Record<string, unknown>;
  const summary = textValue(facts.summary).trim().slice(0, 5000);
  const threadUpdates = (
    Array.isArray(facts.threadUpdates) ? facts.threadUpdates : []
  )
    .flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        return [];
      const update = entry as Record<string, unknown>;
      const threadId = textValue(update.threadId).trim();
      const kind = textValue(update.kind);
      const evidence = textValue(update.evidence).trim().slice(0, 2000);
      return threadId && evidence && (kind === "advance" || kind === "resolve")
        ? [{ threadId, kind: kind as "advance" | "resolve", evidence }]
        : [];
    })
    .slice(0, 24);
  const readerStates = new Set([
    "hinted",
    "suspected",
    "believed",
    "confirmed",
    "misdirected",
    "reframed",
  ]);
  const deliveryModes = new Set([
    "action",
    "dialogue",
    "evidence",
    "consequence",
    "omission",
  ]);
  const characterKnowledgeStates = new Set(["unknown", "suspects", "knows"]);
  const readerKnowledgeUpdates = (
    Array.isArray(facts.readerKnowledgeUpdates)
      ? facts.readerKnowledgeUpdates
      : []
  )
    .flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        return [];
      const update = entry as Record<string, unknown>;
      const subject = textValue(update.subject).trim().slice(0, 600);
      const readerState = textValue(update.readerState);
      const evidence = textValue(update.evidence).trim().slice(0, 2000);
      const delivery = textValue(update.delivery);
      if (
        !subject ||
        !evidence ||
        !readerStates.has(readerState) ||
        !deliveryModes.has(delivery)
      ) {
        return [];
      }

      const characterKnowledge = (
        Array.isArray(update.characterKnowledge)
          ? update.characterKnowledge
          : []
      )
        .flatMap((character) => {
          if (
            !character ||
            typeof character !== "object" ||
            Array.isArray(character)
          ) {
            return [];
          }
          const item = character as Record<string, unknown>;
          const characterId = textValue(item.characterId).trim();
          const state = textValue(item.state);
          return characterId && characterKnowledgeStates.has(state)
            ? [
                {
                  characterId,
                  state: state as "unknown" | "suspects" | "knows",
                },
              ]
            : [];
        })
        .slice(0, 24);
      return [
        {
          threadId: textValue(update.threadId).trim() || undefined,
          subject,
          readerState: readerState as
            | "hinted"
            | "suspected"
            | "believed"
            | "confirmed"
            | "misdirected"
            | "reframed",
          characterKnowledge,
          evidence,
          delivery: delivery as
            "action" | "dialogue" | "evidence" | "consequence" | "omission",
        },
      ];
    })
    .slice(0, 24);
  return summary || threadUpdates.length || readerKnowledgeUpdates.length
    ? { summary, threadUpdates, readerKnowledgeUpdates }
    : undefined;
}

function continuityValue(value: unknown): NovelAgentContinuity | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const continuity = value as Record<string, unknown>;
  const currentStateKinds = new Set([
    "character",
    "relationship",
    "world",
    "chapter",
  ]);
  const narrativeThreadKinds = new Set([
    "clue",
    "promise",
    "relationship",
    "resource",
    "rule",
    "other",
  ]);
  const narrativeThreadStatuses = new Set([
    "seeded",
    "active",
    "partially-resolved",
    "resolved",
    "retired",
  ]);
  const chapterControls = (
    Array.isArray(continuity.chapterControls) ? continuity.chapterControls : []
  ).flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const control = value as Record<string, unknown>;
    const chapterId = textValue(control.chapterId).trim();
    const responsibility = textValue(control.responsibility)
      .trim()
      .slice(0, 1600);
    if (!chapterId || !responsibility) return [];
    return [
      {
        chapterId,
        responsibility,
        openingState: textValue(control.openingState).trim().slice(0, 1600),
        closingState: textValue(control.closingState).trim().slice(0, 1600),
        protagonistGoal: textValue(control.protagonistGoal)
          .trim()
          .slice(0, 1200),
        protagonistMotive: textValue(control.protagonistMotive)
          .trim()
          .slice(0, 1200),
        protagonistPlan: textValue(control.protagonistPlan)
          .trim()
          .slice(0, 1200),
        obstacle: textValue(control.obstacle).trim().slice(0, 1200),
        sceneUnits: stringArray(control.sceneUnits)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 8),
        informationPlan: textValue(control.informationPlan)
          .trim()
          .slice(0, 1600),
        payoff: textValue(control.payoff).trim().slice(0, 1200),
        unresolved: stringArray(control.unresolved)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 8),
        relatedThreadTitles: stringArray(control.relatedThreadTitles)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 8),
      },
    ];
  });
  const currentStates = (
    Array.isArray(continuity.currentStates) ? continuity.currentStates : []
  ).flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const state = value as Record<string, unknown>;
    const kind = textValue(state.kind);
    const subject = textValue(state.subject).trim().slice(0, 240);
    const summary = textValue(state.state).trim().slice(0, 1600);
    if (!currentStateKinds.has(kind) || !subject || !summary) return [];
    return [
      {
        kind: kind as NovelAgentContinuity["currentStates"][number]["kind"],
        subject,
        state: summary,
        facts: stringArray(state.facts)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 12),
        openQuestions: stringArray(state.openQuestions)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 8),
        sourceChapterId: textValue(state.sourceChapterId).trim() || undefined,
      },
    ];
  });
  const narrativeThreads = (
    Array.isArray(continuity.narrativeThreads)
      ? continuity.narrativeThreads
      : []
  ).flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const thread = value as Record<string, unknown>;
    const title = textValue(thread.title).trim().slice(0, 240);
    const kind = textValue(thread.kind);
    const statement = textValue(thread.statement).trim().slice(0, 1600);
    const status = textValue(thread.status);
    if (
      !title ||
      !statement ||
      !narrativeThreadKinds.has(kind) ||
      !narrativeThreadStatuses.has(status)
    )
      return [];
    return [
      {
        title,
        kind: kind as NovelAgentContinuity["narrativeThreads"][number]["kind"],
        statement,
        status:
          status as NovelAgentContinuity["narrativeThreads"][number]["status"],
        evidence: stringArray(thread.evidence)
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 12),
        introducedIn: textValue(thread.introducedIn).trim() || undefined,
        expectedWindow: textValue(thread.expectedWindow).trim() || undefined,
      },
    ];
  });
  return chapterControls.length ||
    currentStates.length ||
    narrativeThreads.length
    ? { chapterControls, currentStates, narrativeThreads }
    : undefined;
}

function artifactKind(value: unknown): NovelAgentArtifactKind {
  return ARTIFACT_KINDS.includes(value as NovelAgentArtifactKind)
    ? (value as NovelAgentArtifactKind)
    : "worldbuilding";
}

function patchRisk(value: unknown): NovelAgentPatchRisk {
  return PATCH_RISKS.includes(value as NovelAgentPatchRisk)
    ? (value as NovelAgentPatchRisk)
    : "medium";
}

function stripJsonFence(rawText: string) {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const start = trimmed.indexOf("{");
  if (start < 0) return trimmed;

  let depth = 0;
  let escaped = false;
  let inString = false;
  for (let index = start; index < trimmed.length; index += 1) {
    const character = trimmed[index];

    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) return trimmed.slice(start, index + 1);
    }
  }

  return trimmed;
}

function safeJsonStringify(value: unknown) {
  try {
    return JSON.stringify(value ?? []);
  } catch {
    return "[]";
  }
}

export function selectNovelAgentSkill(
  taskType: NovelAgentTaskType,
): NovelAgentSkillModule {
  return getNovelAgentSkill(taskType);
}

export function packNovelAgentContext(
  entries: NovelAgentContextEntry[],
  maxCharacters: number,
): PackedNovelAgentContext {
  const sorted = [...entries]
    .filter((entry) => entry.content.trim().length > 0)
    .sort((left, right) => right.priority - left.priority);
  const selected: string[] = [];
  const manifest: string[] = [];
  let usedCharacters = 0;
  const budget = Math.max(0, maxCharacters);

  for (const entry of sorted) {
    const block = entryBlock(entry);
    const separator = selected.length > 0 ? "\n\n" : "";
    const nextLength = usedCharacters + separator.length + block.length;

    if (nextLength <= budget || selected.length === 0) {
      const available =
        selected.length === 0
          ? Math.max(0, budget)
          : budget - usedCharacters - separator.length;
      selected.push(
        nextLength <= budget ? block : truncateEntryBlock(entry, available),
      );
      manifest.push(escapeXml(entry.id));
      usedCharacters = Math.min(nextLength, budget);
    }
  }

  return {
    content: selected.join("\n\n"),
    manifest,
  };
}

export function prepareNovelAgentPrompt(
  project: ProjectData,
  input: NovelAgentTaskInput,
): NovelAgentPromptBundle {
  const skill = selectNovelAgentSkill(input.taskType);
  const scene = input.sceneId
    ? (project.scenes.find((candidate) => candidate.id === input.sceneId) ??
      null)
    : null;
  const activeAct = input.plotTreeActId
    ? project.plotTree.acts.find((act) => act.id === input.plotTreeActId)
    : null;
  const activeChapterCard = input.chapterId
    ? project.chapterControlCards.find(
        (card) => card.chapterId === input.chapterId,
      )
    : null;
  const chapterThreadIds = Array.from(
    new Set([
      ...(activeChapterCard?.relatedThreadIds ?? []),
      ...(activeAct?.longLineChanges ?? []).flatMap(
        (change) => change.threadIds ?? [],
      ),
    ]),
  );
  const outlineThreadIds = Array.from(
    new Set([
      ...project.plotTree.storyContract.mustResolveThreadIds,
      ...(activeAct?.longLineChanges ?? []).flatMap(
        (change) => change.threadIds ?? [],
      ),
      ...project.plotTree.acts
        .slice(-2)
        .flatMap((act) => act.longLineChanges ?? [])
        .flatMap((change) => change.threadIds ?? []),
    ]),
  );
  const entries =
    input.taskType === "plot-branches"
      ? [
          serializeProjectOverview(project),
          serializePlotBranchProtagonistContext(project),
          serializeCharacterCanonPolicy(project, { outlinePlanning: true }),
          serializePlotBranchCharacterDriveContext(project),
          serializeConcealedIdentityRevealCandidates(project),
          serializePlotTreeContext(project, input.plotTreeActId, 5),
          serializePlotBranchPlanningContext(project, input.plotTreeActId),
          serializePlotBranchStateTransitionContext(
            project,
            input.plotTreeActId,
          ),
          serializeNarrativeHorizonContext(project, {
            plotTreeActId: input.plotTreeActId,
          }),
          serializeContinuityContext(project, undefined, {
            threadIds: outlineThreadIds,
            threadLimit: 8,
            evidenceLimit: 2,
            evidenceCharacterLimit: 300,
            stateLimit: 4,
            stateCharacterLimit: 520,
          }),
          serializeReaderKnowledgeContext(project, outlineThreadIds),
          serializeStorySystemMemory(project, outlineThreadIds, {
            maxEntries: 4,
            query: [
              project.plotTree.storyContract.mainOutcome,
              project.plotTree.storyContract.protagonistDestination,
              project.plotTree.acts.find(
                (act) => act.id === input.plotTreeActId,
              )?.summary,
            ]
              .filter(Boolean)
              .join(" "),
          }),
        ]
      : input.taskType === "generate-chapter"
        ? [
            serializeProjectOverview(project),
            serializeCharacterCanonPolicy(project),
            serializeActiveWritingStyle(project, scene),
            serializePlotTreeContext(project, input.plotTreeActId),
            serializeChapterPlanningContext(project, input.chapterId),
            serializeNarrativeHorizonContext(project, {
              chapterId: input.chapterId,
              plotTreeActId: input.plotTreeActId,
            }),
            ...(input.excludeExistingProse
              ? []
              : [serializeChapterBridgeContext(project, input.chapterId)]),
            serializeCharacterDossiers(project, scene),
            ...(input.excludeExistingProse
              ? []
              : [
                  serializeProvisionalActScratchpad(
                    project,
                    input.plotTreeActId,
                    input.chapterId,
                  ),
                ]),
            serializeContinuityContext(project, input.chapterId, {
              threadIds: chapterThreadIds,
              threadLimit: 12,
              evidenceLimit: 3,
              evidenceCharacterLimit: 360,
              stateLimit: 10,
              stateCharacterLimit: 600,
            }),
            serializeReaderKnowledgeContext(project, chapterThreadIds),
            serializeGraphRetrievalContext(project, {
              chapterId: input.chapterId,
              plotTreeActId: input.plotTreeActId,
              userPrompt: input.userPrompt,
            }),
            serializeChapterCanvas(project),
            serializeRelationshipGraph(project),
            serializeWorldbuilding(project),
            serializeAssistantMemory(project, input.sceneId),
            serializeStorySystemMemory(project, chapterThreadIds, {
              maxEntries: 6,
              query: [
                input.userPrompt,
                activeChapterCard?.responsibility,
                activeChapterCard?.unresolved.join(" "),
                activeAct?.summary,
              ]
                .filter(Boolean)
                .join(" "),
            }),
          ]
        : [
            serializeProjectOverview(project),
            serializeCharacterCanonPolicy(project),
            serializeActiveWritingStyle(project, scene),
            serializeChapterCanvas(project),
            serializeContinuityContext(project, input.chapterId),
            serializePlotTreeContext(project, input.plotTreeActId),
            serializeCharacterDossiers(project, scene),
            serializeRelationshipGraph(project),
            serializeTimelineContext(project),
            serializeWorldbuilding(project),
            serializeAssistantMemory(project, input.sceneId),
            serializeStorySystemMemory(project),
          ];
  const packed = packNovelAgentContext(
    entries,
    project.novelAgentSettings?.maxContextCharacters ?? 24000,
  );
  const selectionAttributes = [
    input.selection?.from !== undefined ? `from="${input.selection.from}"` : "",
    input.selection?.to !== undefined ? `to="${input.selection.to}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const skillInstructions = skill.instructions.replaceAll(
    "{{optionCount}}",
    String(input.optionCount),
  );
  const genreCapabilityInstructions = resolveGenreCapabilityInstructions(
    automaticGenreCapabilityPackIds(project.genre),
    input.taskType,
  );
  const isStructuredQualityGate = [
    "[chapter-quality-gate]",
    "[outline-quality-gate]",
  ].some((marker) => input.userPrompt.startsWith(marker));
  const reviewInstructions =
    input.taskType === "review-draft" && !isStructuredQualityGate
      ? loadMarkdownSkill("shared/risk-selective-review.md").body.replaceAll(
          "{{reviewDimensions}}",
          formatRiskSelectiveReviewPlan(
            buildRiskSelectiveReviewPlan(project, input.userPrompt),
          ),
        )
      : "";

  return {
    system: [
      "You are the KamiNoval novel agent.",
      `Active built-in skill: ${skill.id} (${skill.label}).`,
      skillInstructions,
      reviewInstructions,
      genreCapabilityInstructions
        ? [
            "The following author-selected genre capability packages are optional advisory lenses.",
            "They may never override the author's request, confirmed project facts, or active writing style.",
            loadMarkdownSkill("shared/genre-avoidance-principles.md").body,
            genreCapabilityInstructions,
          ].join("\n\n")
        : "",
    ].join("\n\n"),
    user: [
      `<task type="${input.taskType}" projectId="${escapeXml(input.projectId)}" projectName="${escapeXml(input.projectName)}">`,
      input.sceneId ? `Scene id: ${escapeXml(input.sceneId)}` : "",
      input.chapterId ? `Chapter id: ${escapeXml(input.chapterId)}` : "",
      input.plotTreeActId
        ? `Plot-tree act id: ${escapeXml(input.plotTreeActId)}`
        : "",
      `<context_manifest>\n${packed.manifest.map((id) => `- ${id}`).join("\n")}\n</context_manifest>`,
      packed.content,
      "<current_draft>",
      escapeXml(input.currentDraft.trim()) || "(empty draft)",
      "</current_draft>",
      input.selection
        ? `<selected_text${selectionAttributes ? ` ${selectionAttributes}` : ""}>\n${escapeXml(input.selection.text)}\n</selected_text>`
        : "",
      "<user_prompt>",
      escapeXml(input.userPrompt.trim()),
      "</user_prompt>",
      "</task>",
    ]
      .filter(Boolean)
      .join("\n\n"),
    contextManifest: packed.manifest,
  };
}

/**
 * Compatible gateways sometimes add a transport envelope around the model's
 * JSON payload.  Accept only the small set of known envelope keys and only
 * when it ultimately exposes our requested options or manuscript fields.
 */
function novelAgentOptionCandidates(value: unknown, depth = 0): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object" || depth > 2) return [];

  const record = value as Record<string, unknown>;
  if (Array.isArray(record.options)) return record.options;
  if (Array.isArray(record.chapters)) return record.chapters;
  if (
    ["draftText", "content", "text"].some(
      (key) => typeof record[key] === "string",
    )
  ) {
    return [record];
  }

  for (const key of ["data", "result", "response", "output"]) {
    const candidates = novelAgentOptionCandidates(record[key], depth + 1);
    if (candidates.length > 0) return candidates;
  }

  return [];
}

/**
 * Some OpenAI-compatible gateways wrap the requested JSON under `data`,
 * `result`, `response`, or `output`. Options were already recovered from
 * those envelopes, but structured review fields were not, which made a
 * successfully returned quality report look empty to the UI.
 */
function novelAgentPayloadRecord(
  value: unknown,
  depth = 0,
): Record<string, unknown> | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    depth > 2
  ) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  if (
    [
      "options",
      "qualityReview",
      "storyFacts",
      "continuity",
      "reviewMarkdown",
      "revisionMarkdown",
    ].some((key) => key in record)
  ) {
    return record;
  }

  for (const key of ["data", "result", "response", "output"]) {
    const nested = novelAgentPayloadRecord(record[key], depth + 1);
    if (nested) return nested;
  }

  return undefined;
}

export function normalizeNovelAgentResult(
  rawText: string,
  taskId: string,
): NovelAgentNormalizedResult {
  const createdAt = new Date().toISOString();

  try {
    const parsedValue = JSON.parse(stripJsonFence(rawText)) as unknown;
    const parsed = novelAgentPayloadRecord(parsedValue) ?? {};
    const artifactPatches: ArtifactPatchRecord[] = [];
    const addPatch = (
      artifactUpdate: Record<string, unknown>,
      optionId?: string,
      fallbackSummary = "Artifact update",
    ) => {
      const patchId = createId("artifact_patch");
      artifactPatches.push({
        id: patchId,
        taskId,
        optionId,
        kind: artifactKind(artifactUpdate.kind),
        targetId: textValue(artifactUpdate.targetId) || undefined,
        risk: patchRisk(artifactUpdate.risk),
        summary: textValue(artifactUpdate.summary, fallbackSummary),
        operationsJson: safeJsonStringify(artifactUpdate.operations),
        status: "proposed",
        createdAt,
      });
      return patchId;
    };
    const protagonistArtifactUpdate = parsed.protagonistArtifactUpdate;
    if (
      protagonistArtifactUpdate &&
      typeof protagonistArtifactUpdate === "object" &&
      !Array.isArray(protagonistArtifactUpdate)
    ) {
      addPatch(
        protagonistArtifactUpdate as Record<string, unknown>,
        undefined,
        "Create the opening protagonist dossier",
      );
    }
    // Some compatible OpenAI-style gateways preserve the JSON value but omit
    // our outer `{ options: [...] }` envelope.  A chapter object or an array
    // of chapter objects still carries unambiguous manuscript fields; treat
    // it as options instead of discarding a saveable response.
    const rawOptions = novelAgentOptionCandidates(parsedValue);
    const options: NovelAgentOptionRecord[] = rawOptions.map(
      (rawOption, optionIndex) => {
        const option =
          typeof rawOption === "object" && rawOption !== null
            ? (rawOption as Record<string, unknown>)
            : {};
        const optionId = textValue(option.id, createId("novel_option"));
        const patchIds: string[] = [];
        const updates = Array.isArray(option.artifactUpdates)
          ? option.artifactUpdates
          : [];

        for (const update of updates) {
          const artifactUpdate =
            typeof update === "object" && update !== null
              ? (update as Record<string, unknown>)
              : {};
          patchIds.push(
            addPatch(
              artifactUpdate,
              optionId,
              `Artifact update for option ${optionIndex + 1}`,
            ),
          );
        }

        return {
          id: optionId,
          title: textValue(option.title, `Option ${optionIndex + 1}`),
          summary: textValue(option.summary),
          chapterCount: chapterCountValue(option.chapterCount),
          beats: outlineBeats(option.beats),
          longLineChanges: longLineChanges(option.longLineChanges),
          trajectory: trajectoryValue(option.trajectory),
          draftText:
            textValue(option.draftText) ||
            textValue(option.content) ||
            textValue(option.text) ||
            undefined,
          rationale: textValue(option.rationale),
          risks: stringArray(option.risks),
          tags: stringArray(option.tags).slice(0, 4),
          artifactPatchIds: patchIds,
        };
      },
    );

    return {
      id: createId("novel_result"),
      taskId,
      options,
      qualityReview: normalizeQualityReview(parsed.qualityReview),
      storyFacts: storyFactsValue(parsed.storyFacts),
      continuity: continuityValue(parsed.continuity),
      reviewMarkdown: textValue(parsed.reviewMarkdown) || undefined,
      revisionMarkdown: textValue(parsed.revisionMarkdown) || undefined,
      createdAt,
      artifactPatches,
    };
  } catch {
    return {
      id: createId("novel_result"),
      taskId,
      options: [],
      reviewMarkdown: `Unable to parse model output as JSON.\n\nRaw output:\n${rawText}`,
      createdAt,
      artifactPatches: [],
    };
  }
}
