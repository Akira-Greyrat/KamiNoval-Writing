import { createGraphLayoutKey } from "./graph-layout-storage";

export type ChapterSceneGraphNodeKind = "scene" | "character" | "location";

export type ChapterSceneGraphEdgeType =
  | "scene-character"
  | "scene-location"
  | "scene-sequence";

export interface ProjectLike {
  chapters?: unknown;
  characters?: unknown;
  id?: unknown;
  locations?: unknown;
  scenes?: unknown;
}

export interface ChapterSceneGraphOptions {
  centerX?: number;
  centerY?: number;
  chapterId?: string;
  includeSequenceEdges?: boolean;
}

export interface ChapterSceneGraphNodeData {
  chapterId?: string;
  chapterTitle?: string;
  excerpt: string;
  id: string;
  kind: ChapterSceneGraphNodeKind;
  missing?: boolean;
  source?: unknown;
  subtitle?: string;
  summary: string;
  title: string;
}

export interface ChapterSceneGraphEdgeData {
  label: string;
  type: ChapterSceneGraphEdgeType;
}

export interface ChapterSceneGraphNode {
  data: ChapterSceneGraphNodeData;
  id: string;
  x: number;
  y: number;
}

export interface ChapterSceneGraphEdge {
  data: ChapterSceneGraphEdgeData;
  id: string;
  sourceId: string;
  targetId: string;
}

export interface ChapterSceneGraph {
  edges: ChapterSceneGraphEdge[];
  nodes: ChapterSceneGraphNode[];
}

interface SceneRecord {
  chapterId?: string;
  chapterTitle?: string;
  id: string;
  index: number;
  raw: Record<string, unknown>;
}

interface EntityRecord {
  id: string;
  raw?: Record<string, unknown>;
}

interface LocationReference {
  id: string;
  title?: string;
}

const DEFAULT_CENTER_X = 410;
const DEFAULT_CENTER_Y = 310;
const DEFAULT_EXCERPT = "No scene summary yet.";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    const normalized = cleanString(value);
    if (normalized) return normalized;
  }

  return "";
}

function stableId(prefix: string, index: number, value?: unknown): string {
  const explicit = firstString(
    asRecord(value)?.id,
    asRecord(value)?.sceneId,
    asRecord(value)?.characterId,
    asRecord(value)?.locationId,
  );

  return explicit || `${prefix}-${index + 1}`;
}

function uniqueValues(values: Iterable<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function stableHash(value: string): string {
  let hash = 2166136261;

  for (const character of Array.from(value.normalize("NFKC"))) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  return hash.toString(36);
}

function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  return `${slug || fallback}-${stableHash(value)}`;
}

function nodeId(kind: ChapterSceneGraphNodeKind, id: string): string {
  return `${kind}:${id}`;
}

function edgeId(type: ChapterSceneGraphEdgeType, ...ids: string[]): string {
  return [type, ...ids].join(":");
}

function roundCoordinate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function arcPosition(
  index: number,
  total: number,
  options: Required<Pick<ChapterSceneGraphOptions, "centerX" | "centerY">> & {
    endAngle: number;
    radiusX: number;
    radiusY: number;
    startAngle: number;
  },
) {
  const progress = total <= 1 ? 0.5 : index / (total - 1);
  const angle = options.startAngle + (options.endAngle - options.startAngle) * progress;

  return {
    x: roundCoordinate(options.centerX + Math.cos(angle) * options.radiusX),
    y: roundCoordinate(options.centerY + Math.sin(angle) * options.radiusY),
  };
}

function ringPosition(
  kind: ChapterSceneGraphNodeKind,
  index: number,
  total: number,
  options: Required<Pick<ChapterSceneGraphOptions, "centerX" | "centerY">>,
) {
  if (kind === "scene" && total <= 1) {
    return { x: options.centerX, y: options.centerY };
  }

  if (kind === "scene") {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / Math.max(1, total);
    const radius = total <= 2 ? 74 : 104;

    return {
      x: roundCoordinate(options.centerX + Math.cos(angle) * radius * 1.18),
      y: roundCoordinate(options.centerY + Math.sin(angle) * radius * 0.58),
    };
  }

  if (kind === "character") {
    return arcPosition(index, total, {
      ...options,
      endAngle: -Math.PI * 0.08,
      radiusX: 292,
      radiusY: 204,
      startAngle: -Math.PI * 0.92,
    });
  }

  if (kind === "location") {
    return arcPosition(index, total, {
      ...options,
      endAngle: Math.PI * 0.92,
      radiusX: 318,
      radiusY: 232,
      startAngle: Math.PI * 0.08,
    });
  }

  const angle = (Math.PI * 2 * index) / Math.max(1, total);

  return {
    x: roundCoordinate(options.centerX + Math.cos(angle) * 260),
    y: roundCoordinate(options.centerY + Math.sin(angle) * 192),
  };
}

export function excerptChapterSceneText(
  value: unknown,
  maxLength = 128,
): string {
  const normalized = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const safeLength = Math.max(4, maxLength);

  if (!normalized) {
    return DEFAULT_EXCERPT;
  }

  if (normalized.length <= safeLength) {
    return normalized;
  }

  return `${normalized.slice(0, safeLength - 3).trimEnd()}...`;
}

function sceneSummary(scene: Record<string, unknown>): string {
  const enrichment = asRecord(scene.enrichment);

  return firstString(
    scene.summary,
    enrichment?.goal,
    enrichment?.outcome,
    scene.context,
    scene.conflict,
    scene.richContent,
    scene.description,
  );
}

function entityTitle(
  entity: Record<string, unknown> | undefined,
  fallback: string,
): string {
  return firstString(entity?.name, entity?.title, entity?.label) || fallback;
}

function entitySummary(entity: Record<string, unknown> | undefined): string {
  return firstString(
    entity?.summary,
    entity?.description,
    entity?.atmosphere,
    entity?.personality,
    entity?.motivation,
    entity?.appearance,
  );
}

function mapEntities(value: unknown, prefix: string): Map<string, EntityRecord> {
  const entities = new Map<string, EntityRecord>();

  for (const [index, item] of asArray(value).entries()) {
    const record = asRecord(item);
    if (!record) continue;
    const id = stableId(prefix, index, record);
    entities.set(id, { id, raw: record });
  }

  return entities;
}

function sceneIdFromReference(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const record = asRecord(value);
  return firstString(record?.id, record?.sceneId);
}

function collectSceneRecords(project: ProjectLike, chapterId?: string): SceneRecord[] {
  const topLevelScenes = asArray(project.scenes);
  const scenesById = new Map<string, Record<string, unknown>>();

  for (const [index, value] of topLevelScenes.entries()) {
    const record = asRecord(value);
    if (!record) continue;
    scenesById.set(stableId("scene", index, record), record);
  }

  const chapters = asArray(project.chapters)
    .map((value) => asRecord(value))
    .filter((value): value is Record<string, unknown> => Boolean(value));
  const selectedChapters = chapterId
    ? chapters.filter((chapter) => cleanString(chapter.id) === chapterId)
    : chapters;
  const records: SceneRecord[] = [];
  const seen = new Set<string>();

  function addScene(
    sceneId: string,
    scene: Record<string, unknown>,
    chapter?: Record<string, unknown>,
  ) {
    const id = firstString(scene.id, scene.sceneId, sceneId);
    if (!id || seen.has(id)) return;
    seen.add(id);
    records.push({
      chapterId: firstString(scene.chapterId, chapter?.id) || undefined,
      chapterTitle: firstString(chapter?.title, chapter?.name) || undefined,
      id,
      index: records.length,
      raw: scene,
    });
  }

  for (const chapter of selectedChapters) {
    const chapterSceneRefs = [
      ...asArray(chapter.sceneIds),
      ...asArray(chapter.scenes),
    ];

    for (const ref of chapterSceneRefs) {
      const refId = sceneIdFromReference(ref);
      const inlineScene = asRecord(ref);
      const scene = (refId ? scenesById.get(refId) : undefined) ?? inlineScene;
      if (!scene) continue;
      addScene(refId, scene, chapter);
    }
  }

  for (const [id, scene] of scenesById) {
    if (chapterId && firstString(scene.chapterId) !== chapterId) continue;
    addScene(id, scene);
  }

  return records;
}

function collectCharacterRefs(scene: Record<string, unknown>): string[] {
  const directRefs = [
    ...asArray(scene.characterIds),
    ...asArray(scene.characters),
    scene.characterId,
  ];
  const dialogueRefs = [
    ...asArray(scene.dialogueHistory),
    ...asArray(asRecord(scene.dialoguePlan)?.nodes),
  ];
  const values = [...directRefs, ...dialogueRefs].map((ref) => {
    if (typeof ref === "string") return ref;
    const record = asRecord(ref);
    return firstString(record?.characterId, record?.id, record?.targetId);
  });

  return uniqueValues(values);
}

function locationIdFromString(
  value: string,
  locationsById: Map<string, EntityRecord>,
): string {
  if (locationsById.has(value)) return value;

  for (const location of locationsById.values()) {
    if (entityTitle(location.raw, location.id).toLowerCase() === value.toLowerCase()) {
      return location.id;
    }
  }

  return slugify(value, "location");
}

function uniqueLocationRefs(values: Iterable<LocationReference>): LocationReference[] {
  const seen = new Set<string>();
  const result: LocationReference[] = [];

  for (const value of values) {
    const id = value.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, title: value.title });
  }

  return result;
}

function collectLocationRefs(
  scene: Record<string, unknown>,
  locationsById: Map<string, EntityRecord>,
): LocationReference[] {
  const idRefs = [scene.locationId, ...asArray(scene.locationIds)].map((ref) => ({
    id:
      typeof ref === "string"
        ? ref.trim()
        : firstString(asRecord(ref)?.locationId, asRecord(ref)?.id),
  }));
  const descriptiveRefs = [scene.location, ...asArray(scene.locations)].map((ref) => {
    if (typeof ref === "string") {
      const title = ref.trim();
      const id = title ? locationIdFromString(title, locationsById) : "";
      return { id, title };
    }

    const record = asRecord(ref);
    const explicitId = firstString(record?.locationId, record?.id);
    const title = firstString(record?.name, record?.title, record?.label);

    return {
      id: explicitId || (title ? locationIdFromString(title, locationsById) : ""),
      title,
    };
  });

  return uniqueLocationRefs([...idRefs, ...descriptiveRefs]);
}

export function createChapterSceneGraphLayoutKey(
  projectId: string,
  chapterId?: string | null,
): string {
  return createGraphLayoutKey("chapter-scene", [
    projectId,
    chapterId?.trim() || "all",
  ]);
}

export function createChapterSceneGraphLayoutSeed(
  seedSegments: readonly string[] = [],
  options: Pick<ChapterSceneGraphOptions, "centerX" | "centerY"> = {},
) {
  const centerX = options.centerX ?? DEFAULT_CENTER_X;
  const centerY = options.centerY ?? DEFAULT_CENTER_Y;
  const phase = seedSegments.join(":").length % 17;

  return (id: string, index: number) => {
    const kind = id.startsWith("character:")
      ? "character"
      : id.startsWith("location:")
        ? "location"
        : "scene";

    return ringPosition(kind, index + phase, Math.max(index + phase + 1, 6), {
      centerX,
      centerY,
    });
  };
}

export function buildChapterSceneGraph(
  project: ProjectLike | null | undefined,
  options: ChapterSceneGraphOptions = {},
): ChapterSceneGraph {
  if (!project) {
    return { edges: [], nodes: [] };
  }

  const centerX = options.centerX ?? DEFAULT_CENTER_X;
  const centerY = options.centerY ?? DEFAULT_CENTER_Y;
  const includeSequenceEdges = options.includeSequenceEdges ?? true;
  const scenes = collectSceneRecords(project, options.chapterId);

  if (scenes.length === 0) {
    return { edges: [], nodes: [] };
  }

  const charactersById = mapEntities(project.characters, "character");
  const locationsById = mapEntities(project.locations, "location");
  const referencedCharacterIds: string[] = [];
  const referencedLocationIds: string[] = [];
  const missingLocationTitles = new Map<string, string>();
  const edgeKeys = new Set<string>();
  const edges: ChapterSceneGraphEdge[] = [];

  function addEdge(
    type: ChapterSceneGraphEdgeType,
    sourceId: string,
    targetId: string,
    label: string,
    keyParts: string[],
  ) {
    const id = edgeId(type, ...keyParts);
    if (edgeKeys.has(id)) return;
    edgeKeys.add(id);
    edges.push({
      data: { label, type },
      id,
      sourceId,
      targetId,
    });
  }

  if (includeSequenceEdges) {
    for (let index = 1; index < scenes.length; index += 1) {
      addEdge(
        "scene-sequence",
        nodeId("scene", scenes[index - 1].id),
        nodeId("scene", scenes[index].id),
        "Next scene",
        [scenes[index - 1].id, scenes[index].id],
      );
    }
  }

  for (const scene of scenes) {
    const sceneNodeId = nodeId("scene", scene.id);

    for (const characterId of collectCharacterRefs(scene.raw)) {
      referencedCharacterIds.push(characterId);
      addEdge(
        "scene-character",
        sceneNodeId,
        nodeId("character", characterId),
        "Character",
        [scene.id, characterId],
      );
    }

    for (const locationRef of collectLocationRefs(scene.raw, locationsById)) {
      const locationId = locationRef.id;
      referencedLocationIds.push(locationId);
      if (locationRef.title && !locationsById.has(locationId)) {
        missingLocationTitles.set(locationId, locationRef.title);
      }
      addEdge(
        "scene-location",
        sceneNodeId,
        nodeId("location", locationId),
        "Location",
        [scene.id, locationId],
      );
    }
  }

  const sceneNodes = scenes.map((scene, index): ChapterSceneGraphNode => {
    const summary = sceneSummary(scene.raw);
    const fallbackTitle = `Untitled scene ${index + 1}`;

    return {
      data: {
        chapterId: scene.chapterId,
        chapterTitle: scene.chapterTitle,
        excerpt: excerptChapterSceneText(summary),
        id: scene.id,
        kind: "scene",
        source: scene.raw,
        subtitle: scene.chapterTitle,
        summary: summary || DEFAULT_EXCERPT,
        title: firstString(scene.raw.title, scene.raw.name) || fallbackTitle,
      },
      id: nodeId("scene", scene.id),
      ...ringPosition("scene", index, scenes.length, { centerX, centerY }),
    };
  });

  const characterIds = uniqueValues(referencedCharacterIds);
  const characterNodes = characterIds.map((characterId, index): ChapterSceneGraphNode => {
    const character = charactersById.get(characterId)?.raw;
    const title = entityTitle(character, characterId);
    const summary = entitySummary(character);

    return {
      data: {
        excerpt: excerptChapterSceneText(summary || title),
        id: characterId,
        kind: "character",
        missing: !character,
        source: character,
        summary: summary || "Referenced by a scene, but no character card exists yet.",
        title,
      },
      id: nodeId("character", characterId),
      ...ringPosition("character", index, Math.max(1, characterIds.length), {
        centerX,
        centerY,
      }),
    };
  });

  const locationIds = uniqueValues(referencedLocationIds);
  const locationNodes = locationIds.map((locationId, index): ChapterSceneGraphNode => {
    const location = locationsById.get(locationId)?.raw;
    const title = location
      ? entityTitle(location, locationId)
      : missingLocationTitles.get(locationId) ?? locationId;
    const summary = entitySummary(location);

    return {
      data: {
        excerpt: excerptChapterSceneText(summary || title),
        id: locationId,
        kind: "location",
        missing: !location,
        source: location,
        summary: summary || "Referenced by a scene, but no location card exists yet.",
        title,
      },
      id: nodeId("location", locationId),
      ...ringPosition("location", index, Math.max(1, locationIds.length), {
        centerX,
        centerY,
      }),
    };
  });

  return {
    edges,
    nodes: [...sceneNodes, ...characterNodes, ...locationNodes],
  };
}
