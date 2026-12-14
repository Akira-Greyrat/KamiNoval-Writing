import {
  getCharacterNarrativeName,
  getPlotTreeStoryProgress,
  isCharacterProtagonist,
  isCharacterIdentityConcealed,
  type ProjectData,
  type Scene,
} from "@kaminoval/domain";

import {
  buildActiveWritingStylePrompt,
  buildWritingGuidancePrompt,
} from "./writing-style";
import type { NovelAgentContextEntry } from "./novel-agent-types";

function fallback(value: string | undefined, empty = "not specified") {
  const normalized = value?.trim();
  return normalized ? normalized : empty;
}

function bullet(values: string[]) {
  return values.length > 0
    ? values.map((value) => `- ${value}`).join("\n")
    : "- none";
}

function findCharacterName(project: ProjectData, characterId: string) {
  const character = project.characters.find(
    (candidate) => candidate.id === characterId,
  );
  return character
    ? getCharacterNarrativeName(character) || characterId
    : characterId;
}

export function serializeProjectOverview(
  project: ProjectData,
): NovelAgentContextEntry {
  return {
    id: "project-overview",
    title: "Project Overview",
    priority: 100,
    content: [
      `Project: ${fallback(project.name, "Untitled project")}`,
      `Genre: ${fallback(project.genre)}`,
      `Status: ${project.status}`,
      `Description: ${fallback(project.description, "no description yet")}`,
      `One-sentence premise: ${fallback(project.snowflake.stage1OneSentence, "not written yet")}`,
      `One-paragraph premise: ${fallback(project.snowflake.stage2OneParagraph, "not written yet")}`,
      `Inventory: ${project.chapters.length} chapters, ${project.scenes.length} scenes, ${project.characters.length} characters, ${project.locations.length} locations`,
    ].join("\n"),
  };
}

export function serializeActiveWritingStyle(
  project: ProjectData,
  scene?: Scene | null,
): NovelAgentContextEntry {
  const chapter = scene?.chapterId
    ? (project.chapters.find((candidate) => candidate.id === scene.chapterId) ??
      null)
    : null;

  return {
    id: "active-writing-style",
    title: "Active Writing Style",
    priority: 95,
    content: [
      buildWritingGuidancePrompt(project, { chapter, scene: scene ?? null }),
      buildActiveWritingStylePrompt(project) ||
        "No active writing style has been selected.",
    ].join("\n\n"),
  };
}

export function serializeCharacterDossiers(
  project: ProjectData,
  scene?: Scene | null,
): NovelAgentContextEntry {
  const sceneCharacterIds = scene?.characters.map(
    (character) => character.characterId,
  );
  const characters =
    sceneCharacterIds && sceneCharacterIds.length > 0
      ? project.characters.filter((character) =>
          sceneCharacterIds.includes(character.id),
        )
      : project.characters;

  return {
    id: "character-dossiers",
    title: "Character Dossiers",
    priority: 90,
    content:
      characters.length > 0
        ? characters
            .map((character) => {
              const behaviorPatterns = character.behaviorPatterns ?? [];
              const tags = character.tags ?? [];
              const flavorTags = character.flavorTags ?? [];
              const capabilities = character.capabilities ?? [];
              const concealed = isCharacterIdentityConcealed(character);
              const narrativeName = getCharacterNarrativeName(character);

              return [
                `## ${fallback(narrativeName, "Unnamed character")}`,
                `Id: ${character.id}`,
                concealed
                  ? `Narrative identity: concealed. Use only the alias “${narrativeName}” in any outline, summary, dialogue, or prose. The canonical dossier name is intentionally withheld from this prose-generation context. Never disclose it unless the current author-provided outline explicitly reveals it.`
                  : "Narrative identity: revealed. The dossier name is permitted in story content.",
                `Appearance: ${fallback(character.appearance)}`,
                `Personality: ${fallback(character.personality)}`,
                `Backstory: ${fallback(character.backstory)}`,
                `Motivation: ${fallback(character.motivation)}`,
                `User tags: ${tags.join(", ") || "none"}`,
                `Behavior patterns: ${behaviorPatterns.length > 0 ? behaviorPatterns.join("; ") : "none"}`,
                `Flavor tags: ${flavorTags.map((tag) => `${tag.name}(${tag.intensity})`).join(", ") || "none"}`,
                `Capabilities: ${capabilities.map((capability) => `${capability.name} level ${capability.level}`).join(", ") || "none"}`,
              ].join("\n");
            })
            .join("\n\n")
        : "No matching character dossiers are available.",
  };
}

export function serializeCharacterCanonPolicy(
  project: ProjectData,
  options: { outlinePlanning?: boolean } = {},
): NovelAgentContextEntry {
  const allowedNames = project.characters
    .map((character) => getCharacterNarrativeName(character))
    .filter(Boolean);
  const concealedCharacters = project.characters.filter(
    isCharacterIdentityConcealed,
  );
  const hasProtagonistDossier = project.characters.some(isCharacterProtagonist);
  const isDossierlessOutlinePlanning =
    options.outlinePlanning && !hasProtagonistDossier;

  return {
    id: "character-canon-policy",
    title: "Character Canon Policy",
    priority: 99,
    content: [
      "Current character dossiers are the only valid named-character canon for chapter prose.",
      allowedNames.length > 0
        ? `Allowed character names: ${allowedNames.join("、")}.`
        : isDossierlessOutlinePlanning
          ? "Allowed persistent character names: none. The central figure is a temporary planning role for this outline only."
          : "Allowed character names: none. No named character may be introduced directly.",
      "Do not use deleted, historical, assistant-memory-only, draft-only, or scene-note-only character names unless they are listed above.",
      isDossierlessOutlinePlanning
        ? "This is outline planning only. The central figure may be referred to as ‘主角’, or by a name explicitly supplied by the author, but do not create a character dossier, protagonistArtifactUpdate, or character-creation patch in this request. No other new named character may bypass the normal dossier rule."
        : "If a new named character is needed, stop before writing/saving prose and ask the user whether to create a new character dossier first.",
      isDossierlessOutlinePlanning
        ? "A selected direction creates an outline only. Before generating chapter prose, ask the author to create or confirm a protagonist dossier."
        : "After confirmation, create the character dossier first, then regenerate/save the prose.",
      "If old context, assistant history, chapter canvas, timeline, worldbuilding, or current draft mentions a name not listed above, treat that name as non-canon and ignore it for generated chapter prose.",
      concealedCharacters.length > 0
        ? `Concealed identities: ${concealedCharacters.map((character) => `${getCharacterNarrativeName(character)} (canonical name is confidential)`).join("；")}。${options.outlinePlanning ? "While planning an outline, a later beat may schedule a reliable identity reveal only when the dedicated reveal-planning context supplies that character's canonical name and id. A planned reveal is not a current fact: before its exact reveal beat, use only the narrative alias." : "Until an author-provided outline explicitly reveals a concealed identity, use only its narrative alias and never print its canonical dossier name."}`
        : "No character identity is currently concealed.",
    ].join("\n"),
  };
}

/**
 * Plot recommendations need compact character drives, not only the list of
 * names permitted by the canon policy. This keeps supporting characters from
 * becoming interchangeable clue-delivery devices without loading every full
 * dossier into the outline budget.
 */
export function serializePlotBranchCharacterDriveContext(
  project: ProjectData,
): NovelAgentContextEntry {
  const characters = project.characters.slice(0, 16);
  return {
    id: "character-drive-constraints",
    title: "Character Drives for Plot Planning",
    priority: 94,
    content:
      characters.length > 0
        ? [
            "Use a named character only when the direction gives them a distinct interest, fear, duty, relationship stake, or cost. Do not introduce a character solely to recognize an object, explain old events, or point the protagonist toward the next location.",
            "Character drives:",
            bullet(
              characters.map((character) => {
                const relationships = (character.relationships ?? [])
                  .slice(0, 4)
                  .map(
                    (relationship) =>
                      `${findCharacterName(project, relationship.targetId)}: ${relationship.type}`,
                  );
                return [
                  `${fallback(getCharacterNarrativeName(character), "Unnamed character")}:`,
                  `motivation=${fallback(character.motivation)}`,
                  `personality=${fallback(character.personality)}`,
                  `behavior=${(character.behaviorPatterns ?? []).slice(0, 3).join("; ") || "unspecified"}`,
                  `relationships=${relationships.join("; ") || "none"}`,
                ].join("; ");
              }),
            ),
          ].join("\n")
        : "No character drive dossiers are available. Do not invent a named supporting character to carry exposition.",
  };
}

/**
 * The outline generator needs an unambiguous, rich subject for terms such as
 * “主角” in an author's premise.  A role tag is the durable source of truth;
 * never guess from character order or from a name mentioned in a draft.
 */
export function serializePlotBranchProtagonistContext(
  project: ProjectData,
): NovelAgentContextEntry {
  const protagonists = project.characters.filter(isCharacterProtagonist);

  return {
    id: "protagonist-outline-dossier",
    title: "Protagonist Dossier Rule",
    priority: 100,
    content:
      protagonists.length > 0
        ? [
            "A protagonist dossier already exists. In every visible title, summary, beat, and long-line change, replace any generic reference such as ‘主角’ with the appropriate dossier's narrative name. The author may use ‘主角’ as shorthand in their prompt; it refers to the dossier below and must not be copied into generated story content.",
            "Do not create a replacement protagonist profile and do not rename an existing protagonist.",
            "Protagonist dossiers:",
            ...protagonists.map((character) =>
              [
                `- narrative name: ${fallback(getCharacterNarrativeName(character), "Unnamed protagonist")}`,
                `  id: ${character.id}`,
                `  appearance: ${fallback(character.appearance)}`,
                `  personality: ${fallback(character.personality)}`,
                `  backstory: ${fallback(character.backstory)}`,
                `  motivation: ${fallback(character.motivation)}`,
                `  behavior patterns: ${(character.behaviorPatterns ?? []).join("; ") || "none"}`,
              ].join("\n"),
            ),
          ].join("\n")
        : [
            "No protagonist dossier exists yet. These are outline-only recommendations, not character-archive generation.",
            "Use ‘主角’ as a temporary planning role, unless the author explicitly supplied a name. Do not invent a persistent character name, and do not return protagonistArtifactUpdate or any character-creation patch for the central figure.",
            "The selected direction may create the first-act outline. Before chapter prose is generated, the author must create or confirm a protagonist dossier.",
          ].join("\n"),
  };
}

/**
 * Canonical names are deliberately available only while outlining. This lets
 * the planner arrange an earned disclosure without leaking the name into the
 * normal prose-generation context.
 */
export function serializeConcealedIdentityRevealCandidates(
  project: ProjectData,
): NovelAgentContextEntry {
  const candidates = project.characters.filter(isCharacterIdentityConcealed);

  return {
    id: "concealed-identity-reveal-planning",
    title: "Concealed Identity Reveal Planning",
    priority: 98,
    content:
      candidates.length > 0
        ? [
            "This confidential context is for plot-outline planning only, never for chapter prose.",
            "Choose a reveal only when it creates a meaningful, causally supported turning point. It is valid to schedule no reveal.",
            "A reveal beat must state a reliable event such as ‘<alias> self-identifies as <canonical name>’ or a trustworthy source identifies the person with evidence. Before that beat, use only the alias.",
            'If an option schedules a reveal, attach one character artifactUpdate with the exact targetId, risk=low, and operations=[{"op":"reveal-identity"}]. Do not attach that update for an option without a reveal.',
            ...candidates.map((character) =>
              [
                `- targetId: ${character.id}`,
                `  narrative alias: ${fallback(getCharacterNarrativeName(character), "Unnamed character")}`,
                `  canonical dossier name: ${fallback(character.name, "unnamed")}`,
                `  motivation: ${fallback(character.motivation)}`,
                `  backstory: ${fallback(character.backstory)}`,
              ].join("\n"),
            ),
          ].join("\n")
        : "No concealed character identities are available for outline reveal planning.",
  };
}

export function serializeRelationshipGraph(
  project: ProjectData,
): NovelAgentContextEntry {
  const lines = project.characters.flatMap((character) =>
    character.relationships.map((relationship) => {
      const source = fallback(
        getCharacterNarrativeName(character),
        character.id,
      );
      const target = findCharacterName(project, relationship.targetId);
      const history =
        relationship.history.length > 0
          ? `; history: ${relationship.history.join(" / ")}`
          : "";
      return `${source} -> ${target}: ${relationship.type}, intensity ${relationship.intensity}${history}`;
    }),
  );

  return {
    id: "relationship-graph",
    title: "Relationship Graph",
    priority: 80,
    content: bullet(lines),
  };
}

export function serializeWorldbuilding(
  project: ProjectData,
): NovelAgentContextEntry {
  const world = project.worldbuilding;
  const worldLines = [
    `Overview: ${fallback(world.overview)}`,
    `Rules: ${fallback(world.rules)}`,
    `History: ${fallback(world.history)}`,
    `Factions: ${world.factions.join("; ") || "none"}`,
    `Conflicts: ${fallback(world.conflicts)}`,
    `World timeline: ${world.timeline.join("; ") || "none"}`,
    `Glossary: ${world.glossary.join("; ") || "none"}`,
    `Open questions: ${world.openQuestions.join("; ") || "none"}`,
  ].join("\n");
  const locationLines = project.locations.map((location) =>
    [
      `## ${fallback(location.name, "Unnamed location")}`,
      `Description: ${fallback(location.description)}`,
      `Atmosphere: ${fallback(location.atmosphere)}`,
      `Visual tags: ${location.visualTags.join(", ") || "none"}`,
    ].join("\n"),
  );
  const noteLines = project.workspaceItems
    .filter((item) => item.kind !== "trash")
    .map(
      (item) =>
        `## ${fallback(item.title, "Untitled note")}\n${fallback(item.body, "empty note")}`,
    );

  return {
    id: "worldbuilding",
    title: "Worldbuilding",
    priority: 70,
    content:
      [worldLines, ...locationLines, ...noteLines].join("\n\n") ||
      "No worldbuilding notes are available.",
  };
}

export function serializeTimelineContext(
  project: ProjectData,
): NovelAgentContextEntry {
  const sceneLines = project.scenes.map((scene, index) => {
    const chapter = project.chapters.find(
      (candidate) => candidate.id === scene.chapterId,
    );
    return `${index + 1}. ${fallback(scene.title, "Untitled scene")} (${chapter?.title ?? "no chapter"}): ${fallback(scene.context, "no context")} Conflict: ${fallback(scene.conflict, "none")}`;
  });
  const snowflakeLines = project.snowflake.stage7SceneList.map(
    (card, index) =>
      `${index + 1}. ${fallback(card.title, "Untitled card")}: ${fallback(card.summary, "no summary")}`,
  );

  return {
    id: "timeline",
    title: "Timeline Context",
    priority: 75,
    content: [
      "Scene order:",
      bullet(sceneLines),
      "Snowflake scene list:",
      bullet(snowflakeLines),
    ].join("\n"),
  };
}

function chapterPosition(project: ProjectData, chapterId?: string) {
  return chapterId
    ? project.chapters.findIndex((chapter) => chapter.id === chapterId)
    : -1;
}

function compactText(value: string | undefined, limit: number) {
  const normalized = value?.trim() ?? "";
  return normalized.length > limit
    ? `${normalized.slice(0, Math.max(0, limit - 1)).trimEnd()}…`
    : normalized;
}

function trailingText(value: string | undefined, limit: number) {
  const normalized = value?.trim() ?? "";
  return normalized.length > limit
    ? `…${normalized.slice(-Math.max(0, limit - 1)).trimStart()}`
    : normalized;
}

/**
 * A bounded hand-off from the most recent completed chapter. Full chapter prose
 * remains available in storage, but is not repeatedly injected into every new
 * chapter request.
 */
export function serializeChapterBridgeContext(
  project: ProjectData,
  chapterId?: string,
): NovelAgentContextEntry {
  const targetIndex = chapterPosition(project, chapterId);
  const previous = project.chapters
    .slice(0, targetIndex < 0 ? project.chapters.length : targetIndex)
    .reverse()
    .find((chapter) => chapter.content?.trim() || chapter.summary.trim());

  return {
    id: "chapter-bridge",
    title: "Previous Chapter Bridge",
    priority: 91,
    content: previous
      ? [
          `Most recent completed chapter: ${fallback(previous.title, "Untitled chapter")}`,
          `Summary: ${compactText(previous.summary, 900) || "not available"}`,
          "Ending excerpt (only this bounded excerpt is raw prose):",
          trailingText(previous.content, 1200) || "not available",
        ].join("\n")
      : "No completed chapter precedes this chapter.",
  };
}

function chapterThreadIds(
  project: ProjectData,
  chapterId?: string,
  actId?: string,
) {
  const activeCard = chapterId
    ? project.chapterControlCards.find((card) => card.chapterId === chapterId)
    : null;
  const activeAct = actId
    ? project.plotTree.acts.find((act) => act.id === actId)
    : null;
  return new Set([
    ...(activeCard?.relatedThreadIds ?? []),
    ...(activeAct?.longLineChanges ?? []).flatMap(
      (change) => change.threadIds ?? [],
    ),
  ]);
}

function retrievalTerms(value: string) {
  const normalized = value.toLocaleLowerCase();
  const words = normalized.match(/[a-z0-9_-]{2,}/gu) ?? [];
  const han = normalized.match(/[\u3400-\u9fff]{2,}/gu) ?? [];
  const bigrams = han.flatMap((segment) =>
    Array.from({ length: Math.max(0, segment.length - 1) }, (_, index) =>
      segment.slice(index, index + 2),
    ),
  );
  return Array.from(new Set([...words, ...han, ...bigrams])).slice(0, 160);
}

/**
 * Uses the story-fact index as a small relationship graph: active threads
 * select connected commits first, then keyword overlap ranks the evidence.
 */
export function serializeGraphRetrievalContext(
  project: ProjectData,
  input: { chapterId?: string; plotTreeActId?: string; userPrompt: string },
): NovelAgentContextEntry {
  const activeCard = input.chapterId
    ? project.chapterControlCards.find(
        (card) => card.chapterId === input.chapterId,
      )
    : null;
  const activeAct = input.plotTreeActId
    ? project.plotTree.acts.find((act) => act.id === input.plotTreeActId)
    : null;
  const relatedThreadIds = chapterThreadIds(
    project,
    input.chapterId,
    input.plotTreeActId,
  );
  const terms = retrievalTerms(
    [
      input.userPrompt,
      activeCard?.responsibility,
      activeCard?.openingState,
      activeCard?.closingState,
      activeCard?.protagonistGoal,
      activeCard?.obstacle,
      activeCard?.unresolved.join(" "),
      activeAct?.summary,
    ]
      .filter(Boolean)
      .join(" "),
  );
  const commitById = new Map(
    project.storySystem.commits
      .filter((commit) => commit.status === "accepted")
      .map((commit) => [commit.id, commit]),
  );
  const chapterCount = Math.max(1, project.chapters.length);
  const matches = project.storySystem.searchIndex
    .map((entry) => {
      const commit = commitById.get(entry.commitId);
      const linkedThreadCount = commit
        ? commit.threadUpdates.filter((update) =>
            relatedThreadIds.has(update.threadId),
          ).length
        : 0;
      const source =
        `${entry.title}\n${entry.content}\n${entry.keywords.join(" ")}`.toLocaleLowerCase();
      const lexicalScore = terms.reduce(
        (total, term) => total + (source.includes(term) ? 1 : 0),
        0,
      );
      const chapterIndex = chapterPosition(project, entry.chapterId);
      const recencyScore =
        chapterIndex >= 0 ? (chapterIndex + 1) / chapterCount : 0;
      return {
        entry,
        score: linkedThreadCount * 100 + lexicalScore * 8 + recencyScore,
      };
    })
    .filter((candidate) => candidate.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        right.entry.updatedAt.localeCompare(left.entry.updatedAt),
    )
    .slice(0, 5);

  return {
    id: "graph-retrieval",
    title: "Relevant Story Evidence",
    priority: 87,
    content:
      matches.length > 0
        ? matches
            .map(
              ({ entry }) =>
                `Source: ${fallback(entry.title, entry.chapterId)} (${entry.chapterId})\n${compactText(entry.content, 900)}`,
            )
            .join("\n\n")
        : "No accepted historical evidence matched this chapter's active threads or query.",
  };
}

/**
 * Keeps same-batch chapters coherent without promoting generated, unreviewed
 * facts into the author's durable canon.
 */
export function serializeProvisionalActScratchpad(
  project: ProjectData,
  actId?: string,
  chapterId?: string,
): NovelAgentContextEntry {
  const targetIndex = chapterPosition(project, chapterId);
  const provisional = project.storySystem.commits
    .filter(
      (commit) =>
        commit.status === "proposed" &&
        commit.actId === actId &&
        (targetIndex < 0 ||
          chapterPosition(project, commit.chapterId) < targetIndex),
    )
    .sort(
      (left, right) =>
        chapterPosition(project, left.chapterId) -
        chapterPosition(project, right.chapterId),
    )
    .slice(-8);

  return {
    id: "provisional-act-scratchpad",
    title: "Provisional Act Scratchpad",
    priority: 89,
    content:
      provisional.length > 0
        ? [
            "The following facts are a same-batch continuity aid only. They are not author-confirmed global canon; preserve them for this batch unless the current outline explicitly revises them.",
            ...provisional.map((commit) =>
              [
                `Chapter: ${fallback(commit.chapterTitle, commit.chapterId)}`,
                `Summary: ${compactText(commit.summary, 700)}`,
                `Thread evidence: ${
                  commit.threadUpdates
                    .map((update) => compactText(update.evidence, 260))
                    .filter(Boolean)
                    .join("; ") || "none"
                }`,
              ].join("\n"),
            ),
          ].join("\n\n")
        : "No provisional facts have been produced earlier in this act batch.",
  };
}

export function serializeChapterCanvas(
  project: ProjectData,
): NovelAgentContextEntry {
  return {
    id: "chapter-canvas",
    title: "Chapter Canvas",
    priority: 85,
    content:
      project.chapters.length > 0
        ? project.chapters
            .map((chapter, index) =>
              [
                `${index + 1}. ${fallback(chapter.title, "Untitled chapter")}`,
                `Summary: ${fallback(chapter.summary, "no chapter summary")}`,
                `Scenes: ${
                  chapter.sceneIds
                    .map(
                      (sceneId) =>
                        project.scenes.find((scene) => scene.id === sceneId)
                          ?.title ?? sceneId,
                    )
                    .join(", ") || "none"
                }`,
              ].join("\n"),
            )
            .join("\n\n")
        : "No chapter canvas is available.",
  };
}

export function serializeContinuityContext(
  project: ProjectData,
  chapterId?: string,
  options?: {
    threadIds?: readonly string[];
    threadLimit?: number;
    evidenceLimit?: number;
    evidenceCharacterLimit?: number;
    stateLimit?: number;
    stateCharacterLimit?: number;
  },
): NovelAgentContextEntry {
  const activeCard = chapterId
    ? project.chapterControlCards.find((card) => card.chapterId === chapterId)
    : null;
  const referencedThreadIds = new Set([
    ...(activeCard?.relatedThreadIds ?? []),
    ...(options?.threadIds ?? []),
  ]);
  const threads = project.narrativeThreads
    .filter(
      (thread) =>
        referencedThreadIds.size === 0 || referencedThreadIds.has(thread.id),
    )
    .sort((left, right) => {
      const leftReferenced = referencedThreadIds.has(left.id) ? 1 : 0;
      const rightReferenced = referencedThreadIds.has(right.id) ? 1 : 0;
      if (leftReferenced !== rightReferenced)
        return rightReferenced - leftReferenced;
      return right.updatedAt.localeCompare(left.updatedAt);
    })
    .slice(0, options?.threadLimit ?? Number.POSITIVE_INFINITY);
  const cardLines = activeCard
    ? [
        `Chapter responsibility: ${fallback(activeCard.responsibility)}`,
        `Opening state: ${fallback(activeCard.openingState)}`,
        `Closing state: ${fallback(activeCard.closingState)}`,
        `Protagonist goal: ${fallback(activeCard.protagonistGoal)}`,
        `Plan: ${fallback(activeCard.protagonistPlan)}`,
        `Obstacle: ${fallback(activeCard.obstacle)}`,
        `Unresolved: ${activeCard.unresolved.join("; ") || "none"}`,
        `Author confirmed: ${activeCard.authorConfirmed ? "yes" : "no"}`,
      ]
    : ["No chapter-specific control card is selected."];
  const threadLines = threads.map((thread) => {
    const evidence = thread.evidence
      .slice(-(options?.evidenceLimit ?? thread.evidence.length))
      .map((item) =>
        item.slice(0, options?.evidenceCharacterLimit ?? item.length),
      );
    return `${thread.title || thread.id} [${thread.kind}/${thread.status}]: ${fallback(thread.statement).slice(0, 700)}; evidence: ${evidence.join("; ") || "none"}`;
  });
  const stateLines = project.currentStateEntries
    .slice(-(options?.stateLimit ?? project.currentStateEntries.length))
    .map(
      (entry) =>
        `${entry.kind} · ${entry.subject || entry.id}: ${fallback(entry.state).slice(0, options?.stateCharacterLimit ?? Number.POSITIVE_INFINITY)}; facts: ${
          entry.facts
            .slice(-2)
            .map((fact) => fact.slice(0, 180))
            .join("; ") || "none"
        }; open: ${
          entry.openQuestions
            .slice(-2)
            .map((question) => question.slice(0, 180))
            .join("; ") || "none"
        }`,
    );

  return {
    id: "continuity-ledger",
    title: "Continuity Ledger",
    priority: 88,
    content: [
      "Chapter control card:",
      bullet(cardLines),
      "Narrative threads:",
      bullet(threadLines),
      "Current state:",
      bullet(stateLines),
    ].join("\n"),
  };
}

/** Generation intent stays attached to the existing chapter control card. */
export function serializeChapterPlanningContext(
  project: ProjectData,
  chapterId?: string,
): NovelAgentContextEntry {
  const card = chapterId
    ? project.chapterControlCards.find(
        (candidate) => candidate.chapterId === chapterId,
      )
    : undefined;
  const planning = card?.planning;
  const planningIsUsable =
    planning?.status === "draft" || planning?.status === "confirmed";
  return {
    id: "chapter-planning",
    title: "Chapter Planning Intent",
    priority: 91,
    content:
      card && planning && planningIsUsable
        ? [
            planning.status === "confirmed"
              ? "This is author-confirmed generation intent, not story fact. Realize it through action and consequences; do not explain it as an outline."
              : "This is an automatically drafted generation rhythm. Follow it as a flexible preference while preserving all story facts and author-confirmed constraints. Realize it through action and consequences; do not explain it as an outline.",
            `Pressure: ${planning.openingPressure ?? "unspecified"} → ${planning.closingPressure ?? "unspecified"}.`,
            `Ending mode: ${planning.endingMode ?? "follow chapter consequence"}.`,
            `Avoid repetition: ${planning.bannedRepetition.join("; ") || "none"}.`,
            "Planned reader knowledge changes:",
            bullet(
              planning.readerKnowledgeChanges.map(
                (change) =>
                  `${change.subject}: ${change.from ?? "withheld"} → ${change.to} via ${change.delivery}; intent: ${change.authorIntent}`,
              ),
            ),
          ].join("\n")
        : "No usable chapter planning metadata is available for this chapter.",
  };
}

/**
 * A next-act recommendation must learn from the just-finished act's chapter
 * plans. These are planning fingerprints rather than canon: they reveal
 * recently used pressure, ending and information patterns that the next act
 * should develop or deliberately vary.
 */
export function serializePlotBranchPlanningContext(
  project: ProjectData,
  activeActId?: string,
): NovelAgentContextEntry {
  const act = activeActId
    ? project.plotTree.acts.find((candidate) => candidate.id === activeActId)
    : undefined;
  const chapterById = new Map(
    project.chapters.map((chapter) => [chapter.id, chapter]),
  );
  const cards = project.chapterControlCards
    .filter(
      (card) => chapterById.get(card.chapterId)?.plotTreeActId === act?.id,
    )
    .slice(-12);
  const endingModes = Array.from(
    new Set(
      cards.flatMap((card) =>
        card.planning?.endingMode ? [card.planning.endingMode] : [],
      ),
    ),
  );
  const avoidedPatterns = Array.from(
    new Set(cards.flatMap((card) => card.planning?.bannedRepetition ?? [])),
  );
  const plannedKnowledge = cards.flatMap(
    (card) => card.planning?.readerKnowledgeChanges ?? [],
  );

  return {
    id: "recent-chapter-planning",
    title: "Recent Chapter Planning Fingerprints",
    priority: 91,
    content: [
      "This is generation-planning evidence from the selected current act, not new story fact. The next act must inherit its consequences, but should not mechanically repeat its chapter engine.",
      act
        ? `Current act: ${act.title}; chapters ${act.chapterStart}-${act.chapterEnd}; phase=${act.storyPhase}.`
        : "No selected current act is available.",
      cards.length > 0
        ? [
            "Recent chapter responsibilities and choices:",
            bullet(
              cards.map((card) => {
                const chapter = chapterById.get(card.chapterId);
                const planning = card.planning;
                return [
                  `${chapter?.title || card.chapterId}`,
                  `goal=${fallback(card.protagonistGoal)}`,
                  `motive=${fallback(card.protagonistMotive)}`,
                  `obstacle=${fallback(card.obstacle)}`,
                  `payoff=${fallback(card.payoff)}`,
                  `unresolved=${card.unresolved.join("; ") || "none"}`,
                  planning
                    ? `pressure=${planning.openingPressure ?? "?"}->${planning.closingPressure ?? "?"}; ending=${planning.endingMode ?? "unspecified"}`
                    : "no rhythm metadata",
                ].join("; ");
              }),
            ),
          ].join("\n")
        : "No chapter control cards are linked to the current act yet.",
      `Recently used ending modes: ${endingModes.join(", ") || "unknown"}. Prefer a different pressure movement or ending mode unless the immediate consequence makes repetition necessary.`,
      `Patterns already marked for avoidance: ${avoidedPatterns.join("; ") || "none"}.`,
      plannedKnowledge.length > 0
        ? [
            "Planned reader-information movement already used or pending in the current act:",
            bullet(
              plannedKnowledge
                .slice(-12)
                .map(
                  (change) =>
                    `${change.subject}: ${change.from ?? "withheld"} -> ${change.to} via ${change.delivery}; ${change.authorIntent}`,
                ),
            ),
          ].join("\n")
        : "No recent planned reader-information changes are available.",
      "For each recommendation, make the protagonist's next goal, a consequential choice, the price of that choice, and the resulting changed state visible inside summary and beats. A new clue alone is not a sufficient act ending.",
    ].join("\n"),
  };
}

/**
 * Current-state entries are the only durable record for non-dossier actors
 * such as animals, vehicles, objects, or off-screen companions. Keep their
 * location and availability visible to act planning, so a recommendation
 * cannot silently move one across a river, injury, custody boundary, or other
 * established constraint.
 */
export function serializePlotBranchStateTransitionContext(
  project: ProjectData,
  activeActId?: string,
): NovelAgentContextEntry {
  const activeChapterIds = new Set(
    project.chapters
      .filter((chapter) => chapter.plotTreeActId === activeActId)
      .map((chapter) => chapter.id),
  );
  const entries = [...project.currentStateEntries]
    .sort((left, right) => {
      const leftCurrent =
        left.sourceChapterId && activeChapterIds.has(left.sourceChapterId)
          ? 1
          : 0;
      const rightCurrent =
        right.sourceChapterId && activeChapterIds.has(right.sourceChapterId)
          ? 1
          : 0;
      if (leftCurrent !== rightCurrent) return rightCurrent - leftCurrent;
      return right.updatedAt.localeCompare(left.updatedAt);
    })
    .slice(0, 20);
  return {
    id: "state-transition-constraints",
    title: "State Transition Constraints",
    priority: 93,
    content: [
      "These are author-accepted current states. Treat them as hard continuity constraints for a next-act recommendation.",
      entries.length > 0
        ? [
            "Current entity, location, possession, relationship, and condition states:",
            bullet(
              entries.map(
                (entry) =>
                  `${entry.kind} · ${entry.subject || entry.id}: ${fallback(entry.state)}; facts=${(entry.facts ?? []).slice(-3).join("; ") || "none"}; open=${(entry.openQuestions ?? []).slice(-2).join("; ") || "none"}.`,
              ),
            ),
          ].join("\n")
        : "No author-accepted current-state entries are available. Do not invent continuity-sensitive travel, reunion, injury recovery, possession transfer, or off-screen rescue as if already established.",
      "If a direction changes any listed entity's location, companion status, injury, custody, possession, allegiance, or availability, include an explicit causal bridge beat: who caused the change, how it happened, and what it cost or risked. Do not silently place an entity at a new location. If no bridge belongs in this act, leave that entity off-screen rather than contradicting its last known state.",
    ].join("\n"),
  };
}

/** Derives near/far guardrails from existing acts, story contract, and narrative threads. */
export function serializeNarrativeHorizonContext(
  project: ProjectData,
  input: { chapterId?: string; plotTreeActId?: string },
): NovelAgentContextEntry {
  const act = input.plotTreeActId
    ? project.plotTree.acts.find(
        (candidate) => candidate.id === input.plotTreeActId,
      )
    : undefined;
  const relatedIds = new Set([
    ...(input.chapterId
      ? (project.chapterControlCards.find(
          (card) => card.chapterId === input.chapterId,
        )?.relatedThreadIds ?? [])
      : []),
    ...(act?.longLineChanges ?? []).flatMap((change) => change.threadIds ?? []),
    ...project.plotTree.storyContract.mustResolveThreadIds,
  ]);
  const threads = project.narrativeThreads.filter((thread) =>
    relatedIds.has(thread.id),
  );
  return {
    id: "narrative-horizon",
    title: "Narrative Horizon Guardrails",
    priority: 90,
    content: [
      "Near horizon (derived from the selected act):",
      act
        ? `Act ${act.title} · chapters ${act.chapterStart}-${act.chapterEnd} · ${act.storyPhase}; beats: ${act.beats.map((beat) => beat.content || beat.label).join(" | ") || "none"}; required line movement: ${(act.longLineChanges ?? []).map((change) => change.change).join(" | ") || "none"}.`
        : "No active act is selected.",
      "Far horizon (derived from the story contract and existing narrative threads):",
      bullet(
        threads.map(
          (thread) =>
            `${thread.title} [${thread.kind}/${thread.status}] window: ${thread.expectedWindow ?? "not specified"}; author decision: ${thread.authorDecision ?? "none"}. Preserve unresolved lines; do not settle an answer unless current action supplies evidence and consequence.`,
        ),
      ),
    ].join("\n"),
  };
}

/** Only author-accepted prose evidence may inform the reader-knowledge view. */
export function serializeReaderKnowledgeContext(
  project: ProjectData,
  threadIds: readonly string[] = [],
): NovelAgentContextEntry {
  const selected = new Set(threadIds);
  const rows = project.storySystem.readerKnowledge
    .filter(
      (entry) =>
        selected.size === 0 || (entry.threadId && selected.has(entry.threadId)),
    )
    .slice(0, 6)
    .map(
      (entry) =>
        `${entry.subject}: reader ${entry.readerState}; character knowledge: ${entry.characterKnowledge.map((item) => `${findCharacterName(project, item.characterId)}=${item.state}`).join(", ") || "unspecified"}; evidence: ${entry.evidence.slice(0, 360)}`,
    );
  return {
    id: "reader-knowledge",
    title: "Author-accepted Reader Knowledge",
    priority: 89,
    content: [
      "This is evidence-backed reader knowledge, not an invitation to reveal concealed answers.",
      bullet(rows),
    ].join("\n"),
  };
}

/** Give outline tasks a durable view of prior acts and the author's ending contract. */
export function serializePlotTreeContext(
  project: ProjectData,
  activeActId?: string,
  historyLimit = 12,
): NovelAgentContextEntry {
  const { plotTree } = project;
  const contract = plotTree.storyContract;
  const progress = getPlotTreeStoryProgress({
    plotTree,
    narrativeThreads: project.narrativeThreads,
  });
  const threadById = new Map(
    project.narrativeThreads.map((thread) => [thread.id, thread]),
  );
  const threadLabel = (id: string) => {
    const thread = threadById.get(id);
    return thread
      ? `${thread.title || id} (${id}, ${thread.status})`
      : `${id} (missing)`;
  };
  const recentActs = plotTree.acts.slice(-historyLimit);
  const actLines = recentActs.map((act, index) => {
    const lines = (act.longLineChanges ?? []).map(
      (change) =>
        `${change.kind}/${change.title}: ${change.change}${change.threadIds?.length ? ` [threads: ${change.threadIds.join(", ")}]` : ""}`,
    );
    return `Act ${Math.max(1, plotTree.acts.length - recentActs.length + 1 + index)}${act.id === activeActId ? " (current)" : ""} [${act.storyPhase}, chapters ${act.chapterStart}-${act.chapterEnd}]: ${act.summary}; long-line changes: ${lines.join(" | ") || "none"}`;
  });
  const targetLine =
    contract.lengthMode === "target-range"
      ? `${contract.targetChapterMin ?? "?"}-${contract.targetChapterMax ?? "?"} chapters`
      : "open length";

  return {
    id: "plot-tree-story-contract",
    title: "Plot Tree Story Contract",
    priority: 92,
    content: [
      `Length target: ${targetLine}; ending mode: ${contract.endingMode}; ending status: ${contract.endingStatus}.`,
      `Current planning progress: ${progress.plannedChapterCount} chapters; phase: ${progress.phase}; remaining to target minimum: ${progress.remainingToMinimum ?? "not set"}; remaining to target maximum: ${progress.remainingToMaximum ?? "not set"}.`,
      `Main outcome: ${fallback(contract.mainOutcome)}.`,
      `Protagonist destination: ${fallback(contract.protagonistDestination)}.`,
      `Must resolve in this book: ${contract.mustResolveThreadIds.map(threadLabel).join("; ") || "none selected"}.`,
      `May remain for a sequel: ${contract.sequelThreadIds.map(threadLabel).join("; ") || "none selected"}.`,
      `Required unresolved lines: ${progress.unresolvedRequiredThreadIds.map(threadLabel).join("; ") || "none"}.`,
      "Confirmed act history and long-line ledger:",
      bullet(actLines),
      "Do not treat a target chapter count as permission to rush. Each new act must move established lines or intentionally converge them; do not open a major unrelated line near the ending.",
    ].join("\n"),
  };
}

/** Compact committed facts, intentionally separate from assistant chat history. */
export function serializeStorySystemMemory(
  project: ProjectData,
  threadIds: readonly string[] = [],
  options?: { maxEntries?: number; query?: string },
): NovelAgentContextEntry {
  const selectedIds = new Set(threadIds);
  const terms = (options?.query ?? "")
    .split(/[\s，。；、：：“”'（）()【】\[\]！？!?]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);
  const entries = project.storySystem.memory
    .filter(
      (entry) =>
        selectedIds.size === 0 ||
        entry.threadIds.some((id) => selectedIds.has(id)),
    )
    .map((entry, index) => ({
      entry,
      index,
      hits: terms.reduce(
        (count, term) => count + (entry.content.includes(term) ? 1 : 0),
        0,
      ),
    }))
    .sort((left, right) => right.hits - left.hits || left.index - right.index)
    .slice(0, options?.maxEntries ?? 6)
    .map(({ entry }) => entry);
  return {
    id: "story-fact-memory",
    title: "Committed Story Memory",
    priority: 94,
    content: [
      "Only author-accepted prose facts are listed here.",
      bullet(entries.map((entry) => entry.content)),
    ].join("\n"),
  };
}

export function serializeAssistantMemory(
  project: ProjectData,
  sceneId?: string,
): NovelAgentContextEntry {
  const sessions = sceneId
    ? project.assistantSessions.filter(
        (session) => session.scope === "scene" && session.sceneId === sceneId,
      )
    : project.assistantSessions;
  const messages = sessions.flatMap((session) =>
    session.messages.map((message) => `- ${message.role}: ${message.content}`),
  );

  return {
    id: "assistant-memory",
    title: "Assistant Memory",
    priority: 60,
    content: bullet(messages),
  };
}
