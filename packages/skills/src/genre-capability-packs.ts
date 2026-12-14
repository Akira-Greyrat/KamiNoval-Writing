import type { NovelAgentTaskType } from "@kaminoval/domain";

import { loadMarkdownSkill } from "./markdown-skill-loader.server";

export interface GenreCapabilityPackInfo {
  description: string;
  genreHints: string[];
  id: string;
  label: string;
}

interface GenreCapabilityPack extends GenreCapabilityPackInfo {
  taskFiles: NovelAgentTaskType[];
}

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

const PACK_IDS = [
  "suspense-investigation",
  "relationship-romance",
  "speculative-worlds",
  "adventure-growth",
  "historical-society",
  "contemporary-life",
  "court-intrigue",
  "hard-science-fiction",
  "horror-uncanny",
  "survival-disaster",
  "ensemble-multiplot",
  "youth-campus",
  "workplace-realism",
  "comedy-daily-life",
  "war-conflict",
  "fanwork-canon",
] as const;

function listValue(value: string | undefined) {
  return (value ?? "")
    .split(/[,，]/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function taskFilesValue(value: string | undefined) {
  return listValue(value).filter((taskType): taskType is NovelAgentTaskType =>
    TASK_TYPES.includes(taskType as NovelAgentTaskType),
  );
}

function loadPack(id: string): GenreCapabilityPack {
  const document = loadMarkdownSkill(`genres/${id}/profile.md`);
  if (!document.metadata.label || !document.metadata.description) {
    throw new Error(`Invalid genre capability package: ${id}`);
  }

  return {
    description: document.metadata.description,
    genreHints: listValue(document.metadata.genreHints),
    id,
    label: document.metadata.label,
    taskFiles: taskFilesValue(document.metadata.taskFiles),
  };
}

const PACKS = PACK_IDS.map(loadPack);
const PACKS_BY_ID = new Map(PACKS.map((pack) => [pack.id, pack] as const));

export function listGenreCapabilityPacks(): readonly GenreCapabilityPackInfo[] {
  return PACKS.map(({ taskFiles: _taskFiles, ...pack }) => pack);
}

export function normalizeGenreCapabilityPackIds(ids: readonly string[] | undefined) {
  return Array.from(new Set((ids ?? []).filter((id) => PACKS_BY_ID.has(id))));
}

export function recommendedGenreCapabilityPackIds(genre: string) {
  const normalized = genre.trim().toLocaleLowerCase();
  if (!normalized) return [];

  return PACKS.filter((pack) =>
    pack.genreHints.some((hint) => normalized.includes(hint.toLocaleLowerCase())),
  ).map((pack) => pack.id);
}

/** Capability packs are derived from novel categories, never manually configured. */
export function automaticGenreCapabilityPackIds(genre: string) {
  return recommendedGenreCapabilityPackIds(genre);
}

export function listDefaultNovelGenreTags() {
  return Array.from(new Set(PACKS.flatMap((pack) => pack.genreHints)));
}

/**
 * Loads only author-selected genre lenses. These are advisory supplements to
 * the task skill; project facts, style, and the author's request take priority.
 */
export function resolveGenreCapabilityInstructions(
  packIds: readonly string[] | undefined,
  taskType: NovelAgentTaskType,
) {
  return normalizeGenreCapabilityPackIds(packIds)
    .flatMap((id) => {
      const pack = PACKS_BY_ID.get(id)!;
      const profile = loadMarkdownSkill(`genres/${id}/profile.md`).body;
      const avoidances = loadMarkdownSkill(`genres/${id}/avoidances.md`).body;
      const task = pack.taskFiles.includes(taskType)
        ? loadMarkdownSkill(`genres/${id}/${taskType}.md`).body
        : "";
      return [
        `<genre_capability id="${pack.id}" label="${pack.label}">`,
        profile,
        "<genre_avoidances>",
        avoidances,
        "</genre_avoidances>",
        task,
        "</genre_capability>",
      ].filter(Boolean).join("\n");
    })
    .join("\n\n");
}
