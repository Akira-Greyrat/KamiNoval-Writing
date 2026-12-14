import type {
  ArtifactPatchRecord,
  Character,
  NovelAgentSettings,
  Period,
  ProjectData,
  SceneConnection,
  SceneConnectionType,
} from "@kaminoval/domain";
import { createId } from "@kaminoval/common";

import { isNovelAgentAutoMaintenanceEnabled } from "./settings";

interface ApplyArtifactPatchResult {
  applied: boolean;
  patch: ArtifactPatchRecord;
  summary: string;
}

interface ApplyArtifactPatchesOptions {
  allowHighRisk?: boolean;
  explicitHighRiskPatchIds?: string[];
  optionId?: string;
  patchIds?: string[];
  rejectPatchIds?: string[];
  /** Keep generated updates visible for an explicit later decision. */
  proposeOnly?: boolean;
  settings?: NovelAgentSettings;
}

interface ApplyArtifactPatchesResult {
  applied: ArtifactPatchRecord[];
  proposed: ArtifactPatchRecord[];
  rejected: ArtifactPatchRecord[];
  skipped: ArtifactPatchRecord[];
  updatedPatches: ArtifactPatchRecord[];
}

type PatchAction = () => void;

const CHARACTER_TEXT_FIELDS = [
  "name",
  "appearance",
  "personality",
  "backstory",
  "motivation",
  "promptTemplate",
] as const;
const CHARACTER_ARRAY_FIELDS = ["behaviorPatterns", "tags"] as const;

const WORLD_TEXT_FIELDS = [
  "overview",
  "rules",
  "history",
  "conflicts",
] as const;
const WORLD_ARRAY_FIELDS = [
  "factions",
  "timeline",
  "glossary",
  "openQuestions",
] as const;
const CHAPTER_TEXT_FIELDS = ["title", "summary"] as const;
const CHAPTER_ARRAY_FIELDS = ["sceneIds"] as const;
const SCENE_TEXT_FIELDS = [
  "title",
  "context",
  "richContent",
  "conflict",
  "dialogueScript",
] as const;
const LOCATION_TEXT_FIELDS = ["name", "description", "atmosphere"] as const;
const LOCATION_ARRAY_FIELDS = ["visualTags", "connectedTo"] as const;
const WRITING_STYLE_TEXT_FIELDS = [
  "name",
  "summary",
  "pointOfView",
  "tense",
  "narrativeDistance",
  "sentenceRhythm",
  "diction",
  "languageDensity",
  "imageryStyle",
  "dialogueStyle",
  "pacing",
  "emotionalTemperature",
  "sampleExcerpt",
  "promptDirectives",
] as const;
const WRITING_STYLE_ARRAY_FIELDS = [
  "tags",
  "preferredPatterns",
  "avoidances",
  "sampleExcerpts",
] as const;

const SCENE_CONNECTION_TYPES: readonly SceneConnectionType[] = [
  "sequential",
  "parallel",
  "branch",
  "convergence",
];

function parseOperations(patch: ArtifactPatchRecord): unknown[] | null {
  try {
    const parsed = JSON.parse(patch.operationsJson);

    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function operationName(operation: Record<string, unknown>) {
  return (
    stringValue(operation.op) ||
    stringValue(operation.type) ||
    stringValue(operation.action)
  );
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isProtagonistRoleTag(value: string) {
  return ["主角", "主人公", "男主", "女主"].includes(value.trim());
}

const EXPLICIT_FEMALE_IDENTITY_PATTERN =
  /(?:之女|女儿|少女|姑娘|女子|女弟子|女侠|女修|女主|妻子|夫人)/u;
const EXPLICIT_MALE_IDENTITY_PATTERN =
  /(?:之子|儿子|少年|公子|男子|男弟子|少侠|男修|男主|丈夫)/u;

function characterGenderValue(value: unknown): Character["gender"] | undefined {
  const normalized = stringValue(value).toLocaleLowerCase();
  if (normalized === "female" || normalized === "女") return "female";
  if (normalized === "male" || normalized === "男") return "male";
  return undefined;
}

/**
 * Only use unambiguous role words; pronouns and family references to another
 * person are deliberately excluded to avoid guessing a character's gender.
 */
function explicitCharacterGender(
  fields: Record<string, unknown> | null,
): Character["gender"] | undefined {
  if (!fields) return undefined;
  const profile = [
    stringValue(fields.appearance),
    stringValue(fields.personality),
    stringValue(fields.backstory),
    stringValue(fields.motivation),
    ...stringListValue(fields.tags ?? fields.roleTags),
  ].join("\n");
  const hasFemaleEvidence = EXPLICIT_FEMALE_IDENTITY_PATTERN.test(profile);
  const hasMaleEvidence = EXPLICIT_MALE_IDENTITY_PATTERN.test(profile);

  if (hasFemaleEvidence && !hasMaleEvidence) return "female";
  if (hasMaleEvidence && !hasFemaleEvidence) return "male";
  return undefined;
}

/**
 * Every generated, persistent character must be usable as an archive rather
 * than a plot-only label. These thresholds are intentionally lower than a
 * full character biography, but high enough to require concrete, distinct
 * detail in every field shown in the character editor.
 */
function isRichCharacterFields(fields: Record<string, unknown> | null) {
  if (!fields) return false;
  const hasText = (field: string, minimum: number) =>
    stringValue(fields[field]).length >= minimum;
  const behaviorPatterns = stringListValue(fields.behaviorPatterns);
  const tags = stringListValue(fields.tags ?? fields.roleTags);

  return (
    hasText("name", 2) &&
    tags.length >= 3 &&
    hasText("appearance", 48) &&
    hasText("personality", 96) &&
    hasText("backstory", 160) &&
    hasText("motivation", 80) &&
    behaviorPatterns.length >= 3 &&
    behaviorPatterns.slice(0, 3).every((pattern) => pattern.length >= 24)
  );
}

function isRichProtagonistFields(fields: Record<string, unknown> | null) {
  return (
    isRichCharacterFields(fields) &&
    stringListValue(fields?.tags ?? fields?.roleTags).some(
      isProtagonistRoleTag,
    ) &&
    stringValue(fields?.promptTemplate).length >= 96
  );
}

/** Used when adopting an opening recommendation with no pre-existing protagonist. */
export function isRichProtagonistCharacterCreationPatch(
  patch: ArtifactPatchRecord,
) {
  if (patch.kind !== "character") return false;
  const operations = parseOperations(patch);
  if (!operations) return false;
  return operations.some((operation) => {
    const normalized = objectValue(operation);
    if (!normalized) return false;
    return (
      ["create-record", "create-character", "add-character"].includes(
        operationName(normalized),
      ) && isRichProtagonistFields(objectValue(normalized.fields))
    );
  });
}

function canonicalDisplayName(value: unknown) {
  return stringValue(value).replace(/\s+/gu, "").toLocaleLowerCase();
}

function numberValue(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function appendNote(existing: string, note: string, label: string) {
  const trimmedNote = note.trim();

  if (!trimmedNote) {
    return existing;
  }

  const addition = `${label}: ${trimmedNote}`;

  return existing.trim() ? `${existing.trim()}\n\n${addition}` : addition;
}

function asSceneConnectionType(value: unknown): SceneConnectionType {
  return SCENE_CONNECTION_TYPES.includes(value as SceneConnectionType)
    ? (value as SceneConnectionType)
    : "sequential";
}

function stringListValue(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) => stringValue(item)).filter(Boolean);
  }

  const text = stringValue(value);

  return text ? [text] : [];
}

function uniqueStrings(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function characterPeriodValue(value: unknown): Period | null {
  const candidate = objectValue(value);
  const name = stringValue(candidate?.name).slice(0, 120);
  if (!candidate || !name) return null;

  const skillChanges = Array.isArray(candidate.skillChanges)
    ? candidate.skillChanges
        .flatMap((entry) => {
          const change = objectValue(entry);
          const target = stringValue(change?.target).slice(0, 120);
          const newLevel = numberValue(change?.newLevel);
          if (!change || !target || newLevel === undefined) return [];
          return [
            {
              target,
              newLevel: Math.round(newLevel),
              newTags: uniqueStrings(stringListValue(change.newTags)).slice(
                0,
                12,
              ),
            },
          ];
        })
        .slice(0, 12)
    : [];

  return {
    name,
    triggerCondition: stringValue(candidate.triggerCondition).slice(0, 1200),
    triggerAuto: candidate.triggerAuto === true,
    personalityShift: stringValue(candidate.personalityShift).slice(0, 2000),
    skillChanges,
    keyEvents: uniqueStrings(stringListValue(candidate.keyEvents)).slice(0, 12),
    promptModifier: stringValue(candidate.promptModifier).slice(0, 1600),
  };
}

function characterPeriodListValue(value: unknown) {
  return (Array.isArray(value) ? value : [value])
    .flatMap((entry) => {
      const period = characterPeriodValue(entry);
      return period ? [period] : [];
    })
    .slice(0, 24);
}

function entryFields(
  operation: Record<string, unknown>,
): Array<[string, unknown]> {
  const fields = objectValue(operation.fields);

  return fields
    ? Object.entries(fields)
    : [[stringValue(operation.field), operation.value]];
}

function mergeRecordFields(
  target: Record<string, unknown>,
  operation: Record<string, unknown>,
  options: {
    arrayFields?: readonly string[];
    label: string;
    textFields?: readonly string[];
  },
): boolean {
  const entries = entryFields(operation);
  let changed = false;

  for (const [field, value] of entries) {
    if (options.textFields?.includes(field)) {
      const text = stringValue(value);

      if (text) {
        target[field] = appendNote(
          stringValue(target[field]),
          text,
          options.label,
        );
        changed = true;
      }
      continue;
    }

    if (options.arrayFields?.includes(field)) {
      const additions = stringListValue(value);

      if (additions.length > 0) {
        target[field] = uniqueStrings([
          ...stringListValue(target[field]),
          ...additions,
        ]);
        changed = true;
      }
    }
  }

  return changed;
}

function replaceRecordFields(
  target: Record<string, unknown>,
  operation: Record<string, unknown>,
  options: {
    arrayFields?: readonly string[];
    /** Automated maintenance may fill a blank canon field, never erase it. */
    appendOnlyExistingTextFields?: boolean;
    label?: string;
    textFields?: readonly string[];
  },
): boolean {
  const entries = entryFields(operation);
  let changed = false;

  for (const [field, value] of entries) {
    if (options.textFields?.includes(field) && typeof value === "string") {
      const next = value.trim();
      const existing = stringValue(target[field]);
      if (options.appendOnlyExistingTextFields && existing) {
        if (!next) continue;
        target[field] = appendNote(existing, next, options.label ?? "Note");
      } else {
        target[field] = next;
      }
      changed = true;
      continue;
    }

    if (options.arrayFields?.includes(field)) {
      target[field] = uniqueStrings(stringListValue(value));
      changed = true;
    }
  }

  return changed;
}

function appendRecordArrayItems(
  target: Record<string, unknown>,
  operation: Record<string, unknown>,
  options: {
    arrayFields?: readonly string[];
  },
): boolean {
  const field = stringValue(operation.field);
  const items = stringListValue(
    operation.items ?? operation.value ?? operation.text,
  );

  if (!field || !options.arrayFields?.includes(field) || items.length === 0) {
    return false;
  }

  target[field] = uniqueStrings([...stringListValue(target[field]), ...items]);

  return true;
}

function findCharacter(project: ProjectData, id: string | undefined) {
  return id
    ? (project.characters.find((character) => character.id === id) ?? null)
    : null;
}

function findCharacterByReference(
  project: ProjectData,
  reference: string | undefined,
) {
  const normalizedReference = stringValue(reference);

  if (!normalizedReference) {
    return null;
  }

  const byId = findCharacter(project, normalizedReference);

  if (byId) {
    return byId;
  }

  const matches = project.characters.filter(
    (character) =>
      canonicalDisplayName(character.name) ===
      canonicalDisplayName(normalizedReference),
  );

  return matches.length === 1 ? matches[0] : null;
}

function createCharacterFieldMergeAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const character = findCharacter(
    project,
    stringValue(operation.characterId) ||
      stringValue(operation.targetId) ||
      patch.targetId,
  );

  if (!character) {
    return "unsupported character field merge: target character was not found.";
  }

  const fields = objectValue(operation.fields);
  const entries = fields
    ? Object.entries(fields)
    : [[stringValue(operation.field), operation.value]];
  const supportedEntries = entries.filter(
    ([field, value]) =>
      CHARACTER_TEXT_FIELDS.includes(
        field as (typeof CHARACTER_TEXT_FIELDS)[number],
      ) &&
      typeof value === "string" &&
      typeof character[field as keyof Character] === "string",
  );

  if (supportedEntries.length === 0) {
    return "unsupported character field merge: no existing text profile field was supplied.";
  }

  return () => {
    for (const [field, value] of supportedEntries) {
      const key = field as (typeof CHARACTER_TEXT_FIELDS)[number];
      character[key] = appendNote(
        character[key] ?? "",
        value as string,
        "Novel agent note",
      );
    }
  };
}

function createCharacterRecordAction(
  project: ProjectData,
  operation: Record<string, unknown>,
): PatchAction | string {
  const fields = objectValue(operation.fields);
  const name = stringValue(fields?.name ?? operation.name);
  if (!name) return "unsupported character creation: name is required.";

  const tags = uniqueStrings([
    ...stringListValue(fields?.tags ?? fields?.roleTags).slice(0, 12),
  ]).slice(0, 12);
  const gender = characterGenderValue(fields?.gender);
  const genderFromDossier = explicitCharacterGender(fields);
  if (gender && genderFromDossier && gender !== genderFromDossier) {
    return "unsupported character creation: gender conflicts with explicit dossier facts.";
  }
  if (tags.some(isProtagonistRoleTag) && !isRichProtagonistFields(fields)) {
    return "unsupported protagonist creation: a protagonist dossier requires a concrete appearance, layered personality, substantial backstory, specific motivation, pressure prompt, and at least three detailed behavior patterns.";
  }
  if (!isRichCharacterFields(fields)) {
    return "unsupported character creation: a persistent character dossier requires distinct tags, concrete appearance, layered personality, substantial backstory, specific motivation, and at least three detailed behavior patterns.";
  }

  if (
    project.characters.some(
      (character) =>
        canonicalDisplayName(character.name) === canonicalDisplayName(name),
    )
  ) {
    return "unsupported character creation: a character with this name already exists.";
  }

  const text = (field: (typeof CHARACTER_TEXT_FIELDS)[number]) =>
    stringValue(fields?.[field]);
  const behaviorPatterns = Array.isArray(fields?.behaviorPatterns)
    ? fields.behaviorPatterns
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const narrativeAlias = stringValue(fields?.narrativeAlias).slice(0, 80);
  const identityStatus =
    fields?.identityStatus === "concealed" && narrativeAlias
      ? "concealed"
      : undefined;
  const storedTags = uniqueStrings([
    ...tags,
    ...(identityStatus === "concealed" ? ["未揭名"] : []),
  ]).slice(0, 12);
  const periods = characterPeriodListValue(fields?.periods);

  return () => {
    project.characters.push({
      id: createId("character"),
      name: name.slice(0, 80),
      gender,
      narrativeAlias: narrativeAlias || undefined,
      identityStatus,
      appearance: text("appearance"),
      personality: text("personality"),
      backstory: text("backstory"),
      motivation: text("motivation"),
      promptTemplate: text("promptTemplate") || undefined,
      behaviorPatterns,
      tags: storedTags,
      flavorTags: [],
      capabilities: [],
      periods,
      relationships: [],
    });
  };
}

function createCharacterPeriodAppendAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const character = findCharacter(
    project,
    stringValue(operation.characterId) ||
      stringValue(operation.targetId) ||
      patch.targetId,
  );
  if (!character) {
    return "unsupported character period append: target character was not found.";
  }

  const periods = characterPeriodListValue(
    operation.periods ?? operation.items ?? operation.value,
  );
  if (periods.length === 0) {
    return "unsupported character period append: at least one complete period is required.";
  }

  return () => {
    const byName = new Map(
      character.periods.map((period) => [period.name, period]),
    );
    for (const period of periods) {
      const existing = byName.get(period.name);
      if (existing) {
        Object.assign(existing, {
          ...period,
          keyEvents: uniqueStrings([
            ...existing.keyEvents,
            ...period.keyEvents,
          ]).slice(0, 12),
        });
      } else {
        character.periods.push(period);
        byName.set(period.name, period);
      }
    }
  };
}

function createCharacterIdentityRevealAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const character = findCharacter(
    project,
    stringValue(operation.characterId) ||
      stringValue(operation.targetId) ||
      patch.targetId,
  );
  if (!character) {
    return "unsupported character identity reveal: target character was not found.";
  }

  return () => {
    character.identityStatus = "revealed";
    character.tags = (character.tags ?? []).filter((tag) => tag !== "未揭名");
  };
}

function createLocationRecordAction(
  project: ProjectData,
  operation: Record<string, unknown>,
): PatchAction | string {
  const fields = objectValue(operation.fields);
  const name = stringValue(fields?.name ?? operation.name);
  if (!name) return "unsupported location creation: name is required.";

  if (
    project.locations.some(
      (location) =>
        canonicalDisplayName(location.name) === canonicalDisplayName(name),
    )
  ) {
    return "unsupported location creation: a location with this name already exists.";
  }

  const visualTags = Array.isArray(fields?.visualTags)
    ? fields.visualTags
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const connectedTo = Array.isArray(fields?.connectedTo)
    ? fields.connectedTo
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 24)
    : [];

  return () => {
    project.locations.push({
      id: createId("location"),
      name: name.slice(0, 80),
      description: stringValue(fields?.description),
      atmosphere: stringValue(fields?.atmosphere),
      visualTags,
      connectedTo,
    });
  };
}

function createRecordFieldAction(
  target: Record<string, unknown> | null,
  operation: Record<string, unknown>,
  options: {
    arrayFields?: readonly string[];
    appendOnlyExistingTextFields?: boolean;
    label: string;
    missingTargetMessage: string;
    modifiedAt?: () => void;
    textFields?: readonly string[];
  },
): PatchAction | string {
  if (!target) {
    return options.missingTargetMessage;
  }

  const name = operationName(operation);

  if (["set-field", "replace-field", "replace", "set"].includes(name)) {
    return () => {
      if (replaceRecordFields(target, operation, options)) {
        options.modifiedAt?.();
      }
    };
  }

  if (["merge-field", "merge-fields", "append-note", "append"].includes(name)) {
    return () => {
      if (mergeRecordFields(target, operation, options)) {
        options.modifiedAt?.();
      }
    };
  }

  if (["append-array-items", "append-items", "append-list"].includes(name)) {
    return () => {
      if (appendRecordArrayItems(target, operation, options)) {
        options.modifiedAt?.();
      }
    };
  }

  return `unsupported field update operation: ${name || "unnamed operation"}.`;
}

function createWorldbuildingAction(
  project: ProjectData,
  operation: Record<string, unknown>,
): PatchAction | string {
  return createRecordFieldAction(
    project.worldbuilding as unknown as Record<string, unknown>,
    operation,
    {
      arrayFields: WORLD_ARRAY_FIELDS,
      appendOnlyExistingTextFields: true,
      label: "World note",
      missingTargetMessage:
        "unsupported worldbuilding update: target worldbuilding profile was not found.",
      modifiedAt: () => {
        project.worldbuilding.modifiedAt = new Date().toISOString();
      },
      textFields: WORLD_TEXT_FIELDS,
    },
  );
}

function createChapterFieldAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const targetId =
    stringValue(operation.chapterId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const chapter = targetId
    ? project.chapters.find((candidate) => candidate.id === targetId)
    : null;

  return createRecordFieldAction(
    chapter as unknown as Record<string, unknown> | null,
    operation,
    {
      arrayFields: CHAPTER_ARRAY_FIELDS,
      label: "Chapter note",
      missingTargetMessage:
        "unsupported chapter update: target chapter was not found.",
      textFields: CHAPTER_TEXT_FIELDS,
    },
  );
}

function createSceneFieldAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const targetId =
    stringValue(operation.sceneId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const scene = targetId
    ? project.scenes.find((candidate) => candidate.id === targetId)
    : null;

  return createRecordFieldAction(
    scene as unknown as Record<string, unknown> | null,
    operation,
    {
      label: "Scene note",
      missingTargetMessage:
        "unsupported scene update: target scene was not found.",
      textFields: SCENE_TEXT_FIELDS,
    },
  );
}

function createLocationFieldAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const targetId =
    stringValue(operation.locationId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const location = targetId
    ? project.locations.find((candidate) => candidate.id === targetId)
    : null;

  return createRecordFieldAction(
    location as unknown as Record<string, unknown> | null,
    operation,
    {
      arrayFields: LOCATION_ARRAY_FIELDS,
      label: "Location note",
      missingTargetMessage:
        "unsupported location update: target location was not found.",
      textFields: LOCATION_TEXT_FIELDS,
    },
  );
}

function createTimelineNoteAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const note =
    stringValue(operation.note) ||
    stringValue(operation.value) ||
    stringValue(operation.text);

  if (!note) {
    return "unsupported timeline note append: note text is required.";
  }

  const targetId =
    stringValue(operation.sceneId) ||
    stringValue(operation.chapterId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const scene = targetId
    ? project.scenes.find((candidate) => candidate.id === targetId)
    : null;
  const chapter = targetId
    ? project.chapters.find((candidate) => candidate.id === targetId)
    : null;

  if (scene) {
    return () => {
      scene.context = appendNote(scene.context, note, "Timeline note");
    };
  }

  if (chapter) {
    return () => {
      chapter.summary = appendNote(chapter.summary, note, "Timeline note");
    };
  }

  return "unsupported timeline note append: target scene or chapter was not found.";
}

function createTimelineArrayAction(
  project: ProjectData,
  operation: Record<string, unknown>,
): PatchAction | string {
  const rawItems = Array.isArray(operation.items)
    ? operation.items
    : Array.isArray(operation.value)
      ? operation.value
      : [operation.value ?? operation.text];
  const items = rawItems.flatMap((item) => {
    const text = stringValue(item);

    if (text) {
      return [text];
    }

    const entry = objectValue(item);
    const content = stringValue(
      entry?.content ??
        entry?.summary ??
        entry?.text ??
        entry?.event ??
        entry?.value,
    );
    const label = stringValue(entry?.label ?? entry?.title ?? entry?.name);

    return content ? [label ? `${label}：${content}` : content] : [];
  });

  if (items.length === 0) {
    return "unsupported timeline append: timeline entry text is required.";
  }

  // Timeline updates are worldbuilding list entries. Normalize common legacy
  // operation and field variants to one safe, append-only destination.
  return createWorldbuildingAction(project, {
    ...operation,
    op: "append-array-items",
    field: "timeline",
    items,
  });
}

function createRelationshipAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const sourceSceneId = stringValue(operation.sourceSceneId);
  const targetSceneId = stringValue(operation.targetSceneId);

  if (sourceSceneId && targetSceneId) {
    const connection: SceneConnection = {
      targetSceneId,
      type: asSceneConnectionType(operation.connectionType ?? operation.type),
      condition: stringValue(operation.condition),
      label:
        stringValue(operation.label) ||
        stringValue(operation.summary) ||
        patch.summary,
    };

    return () => {
      const replaceConnection = (connections: SceneConnection[]) => {
        const index = connections.findIndex(
          (candidate) => candidate.targetSceneId === targetSceneId,
        );

        if (index >= 0) {
          connections[index] = { ...connections[index], ...connection };
        } else {
          connections.push(connection);
        }
      };
      replaceConnection(project.narrative.connections);
      const scene = project.scenes.find(
        (candidate) => candidate.id === sourceSceneId,
      );

      if (scene) {
        replaceConnection(scene.connections);
      }
    };
  }

  const sourceCharacter = findCharacterByReference(
    project,
    stringValue(operation.sourceCharacterId) ||
      stringValue(operation.sourceId) ||
      stringValue(operation.fromId) ||
      stringValue(operation.from) ||
      patch.targetId,
  );
  const targetCharacter = findCharacterByReference(
    project,
    stringValue(operation.targetCharacterId) ||
      stringValue(operation.targetId) ||
      stringValue(operation.toId) ||
      stringValue(operation.to),
  );

  if (!sourceCharacter || !targetCharacter) {
    return "unsupported relationship graph update: source and target characters are required.";
  }

  return () => {
    const intensity = numberValue(operation.intensity);
    const existing = sourceCharacter.relationships.find(
      (relationship) => relationship.targetId === targetCharacter.id,
    );
    const historyNotes = stringListValue(
      operation.historyAppend ?? operation.history,
    ).concat(
      stringListValue(
        stringValue(operation.historyNote) ||
          stringValue(operation.note) ||
          stringValue(operation.summary),
      ),
    );
    const relationshipType =
      stringValue(operation.relationshipType) ||
      stringValue(operation.relationship) ||
      stringValue(operation.relation) ||
      stringValue(operation.type);

    if (existing) {
      existing.type = relationshipType || existing.type;
      existing.intensity = intensity ?? existing.intensity;

      if (historyNotes.length > 0) {
        existing.history.push(...historyNotes);
      }
    } else {
      sourceCharacter.relationships.push({
        targetId: targetCharacter.id,
        type: relationshipType || "related",
        intensity: intensity ?? 1,
        history: historyNotes,
      });
    }
  };
}

function createChapterCanvasAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const note =
    stringValue(operation.note) ||
    stringValue(operation.value) ||
    stringValue(operation.text);

  if (!note) {
    return "unsupported chapter canvas note append: note text is required.";
  }

  const targetId =
    stringValue(operation.chapterId) ||
    stringValue(operation.sceneId) ||
    stringValue(operation.nodeId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const chapter = targetId
    ? project.chapters.find((candidate) => candidate.id === targetId)
    : null;
  const scene = targetId
    ? project.scenes.find((candidate) => candidate.id === targetId)
    : null;

  if (chapter) {
    return () => {
      chapter.summary = appendNote(chapter.summary, note, "Canvas note");
    };
  }

  if (scene) {
    return () => {
      scene.context = appendNote(scene.context, note, "Canvas note");
    };
  }

  return "unsupported chapter canvas note append: target chapter or scene node was not found.";
}

function createWritingStyleAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const targetId =
    stringValue(operation.styleId) ||
    stringValue(operation.targetId) ||
    patch.targetId;
  const style =
    (targetId
      ? project.writingStyles.find((candidate) => candidate.id === targetId)
      : null) ??
    project.writingStyles.find(
      (candidate) => candidate.id === project.activeWritingStyleId,
    ) ??
    null;

  if (!style) {
    return "unsupported writing style update: target style was not found.";
  }

  const name = operationName(operation);

  if (
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createRecordFieldAction(
      style as unknown as Record<string, unknown>,
      operation,
      {
        arrayFields: WRITING_STYLE_ARRAY_FIELDS,
        label: "Style note",
        missingTargetMessage:
          "unsupported writing style update: target style was not found.",
        modifiedAt: () => {
          style.modifiedAt = new Date().toISOString();
        },
        textFields: WRITING_STYLE_TEXT_FIELDS,
      },
    );
  }

  const note =
    stringValue(operation.note) ||
    stringValue(operation.value) ||
    stringValue(operation.text);

  if (!note) {
    return "unsupported writing style note append: note text is required.";
  }

  return () => {
    style.promptDirectives = appendNote(
      style.promptDirectives,
      note,
      "Style note",
    );
    style.modifiedAt = new Date().toISOString();
  };
}

function createRelationshipArrayAction(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: Record<string, unknown>,
): PatchAction | string {
  const items = Array.isArray(operation.items)
    ? operation.items
    : Array.isArray(operation.value)
      ? operation.value
      : [];

  if (items.length === 0) {
    return "unsupported relationship graph append: relationship items are required.";
  }

  const actions: PatchAction[] = [];

  for (const item of items) {
    const relationship = objectValue(item);

    if (!relationship) {
      return "unsupported relationship graph append: every relationship item must be an object.";
    }

    const action = createRelationshipAction(project, patch, relationship);

    if (typeof action === "string") {
      return action;
    }

    actions.push(action);
  }

  return () => {
    for (const action of actions) {
      action();
    }
  };
}

function createActionForOperation(
  project: ProjectData,
  patch: ArtifactPatchRecord,
  operation: unknown,
): PatchAction | string {
  const normalized = objectValue(operation);

  if (!normalized) {
    return "unsupported artifact patch operation: operation must be an object.";
  }

  const name = operationName(normalized);

  if (
    patch.kind === "character" &&
    ["reveal-identity", "reveal-character-identity"].includes(name)
  ) {
    return createCharacterIdentityRevealAction(project, patch, normalized);
  }

  if (
    patch.kind === "character" &&
    ["create-record", "create-character", "add-character"].includes(name)
  ) {
    return createCharacterRecordAction(project, normalized);
  }

  if (
    patch.kind === "character" &&
    ["append-periods", "append-character-periods", "upsert-periods"].includes(
      name,
    )
  ) {
    return createCharacterPeriodAppendAction(project, patch, normalized);
  }

  if (
    patch.kind === "character" &&
    [
      "merge-character-fields",
      "character-field-merge",
      "merge-fields",
      "merge",
    ].includes(name)
  ) {
    return createCharacterFieldMergeAction(project, patch, normalized);
  }

  if (
    patch.kind === "character" &&
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "append-note",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    const character = findCharacter(
      project,
      stringValue(normalized.characterId) ||
        stringValue(normalized.targetId) ||
        patch.targetId,
    );

    return createRecordFieldAction(
      character as unknown as Record<string, unknown> | null,
      normalized,
      {
        arrayFields: CHARACTER_ARRAY_FIELDS,
        label: "Novel agent note",
        missingTargetMessage:
          "unsupported character update: target character was not found.",
        textFields: CHARACTER_TEXT_FIELDS,
      },
    );
  }

  if (
    patch.kind === "worldbuilding" &&
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-note",
      "append",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createWorldbuildingAction(project, normalized);
  }

  if (
    patch.kind === "chapter" &&
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-note",
      "append",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createChapterFieldAction(project, patch, normalized);
  }

  if (
    patch.kind === "scene" &&
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-note",
      "append",
    ].includes(name)
  ) {
    return createSceneFieldAction(project, patch, normalized);
  }

  if (
    patch.kind === "location" &&
    ["create-record", "create-location", "add-location"].includes(name)
  ) {
    return createLocationRecordAction(project, normalized);
  }

  if (
    patch.kind === "location" &&
    [
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-note",
      "append",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createLocationFieldAction(project, patch, normalized);
  }

  if (
    patch.kind === "timeline" &&
    ["append-note", "append-timeline-note", "timeline-note", "append"].includes(
      name,
    )
  ) {
    return createTimelineNoteAction(project, patch, normalized);
  }

  if (
    patch.kind === "timeline" &&
    [
      "append-array-item",
      "append-array-items",
      "append-items",
      "append-list",
      "merge-field",
      "merge",
    ].includes(name)
  ) {
    return createTimelineArrayAction(project, normalized);
  }

  if (
    patch.kind === "relationship-graph" &&
    [
      "upsert-relationship-edge",
      "add-relationship-edge",
      "relationship-edge",
      "upsert-edge",
      "append-note",
    ].includes(name)
  ) {
    return createRelationshipAction(project, patch, normalized);
  }

  if (
    patch.kind === "relationship-graph" &&
    [
      "append-array-item",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createRelationshipArrayAction(project, patch, normalized);
  }

  if (
    patch.kind === "chapter-canvas" &&
    [
      "append-note",
      "append-canvas-note",
      "chapter-canvas-note",
      "append",
    ].includes(name)
  ) {
    return createChapterCanvasAction(project, patch, normalized);
  }

  if (
    patch.kind === "writing-style" &&
    [
      "append-note",
      "append-style-note",
      "writing-style-note",
      "append",
      "set-field",
      "replace-field",
      "replace",
      "set",
      "merge-field",
      "merge-fields",
      "append-array-items",
      "append-items",
      "append-list",
    ].includes(name)
  ) {
    return createWritingStyleAction(project, patch, normalized);
  }

  return `unsupported ${patch.kind} operation: ${name || "unnamed operation"}.`;
}

function clonePatch(
  patch: ArtifactPatchRecord,
  patchUpdate: Partial<ArtifactPatchRecord>,
) {
  return {
    ...patch,
    ...patchUpdate,
  };
}

function appliedPatchSummary(patch: ArtifactPatchRecord) {
  return patch.summary.startsWith("Unsupported artifact patch:")
    ? "已应用此前未能写入的项目档案更新。"
    : patch.summary;
}

export function shouldAutoApplyPatch(
  settings: NovelAgentSettings,
  patch: ArtifactPatchRecord,
) {
  return (
    isNovelAgentAutoMaintenanceEnabled(settings) &&
    (patch.risk === "low" || patch.risk === "medium")
  );
}

export function applyArtifactPatch(
  project: ProjectData,
  patch: ArtifactPatchRecord,
): ApplyArtifactPatchResult {
  const operations = parseOperations(patch);

  if (!operations) {
    const summary =
      "Unsupported artifact patch: operationsJson must be a JSON array.";

    return {
      applied: false,
      patch: clonePatch(patch, { summary }),
      summary,
    };
  }

  const actions: PatchAction[] = [];

  for (const operation of operations) {
    const action = createActionForOperation(project, patch, operation);

    if (typeof action === "string") {
      const summary = `Unsupported artifact patch: ${action}`;

      return {
        applied: false,
        patch: clonePatch(patch, { summary }),
        summary,
      };
    }

    actions.push(action);
  }

  for (const action of actions) {
    action();
  }

  const summary = appliedPatchSummary(patch);

  return {
    applied: true,
    patch: clonePatch(patch, {
      summary,
      status: "applied",
      appliedAt: new Date().toISOString(),
    }),
    summary,
  };
}

export function applyArtifactPatches(
  project: ProjectData,
  patches: ArtifactPatchRecord[],
  options: ApplyArtifactPatchesOptions = {},
): ApplyArtifactPatchesResult {
  const selectedPatchIds = options.patchIds ? new Set(options.patchIds) : null;
  const explicitHighRiskPatchIds = new Set(
    options.explicitHighRiskPatchIds ?? [],
  );
  const rejectPatchIds = new Set(options.rejectPatchIds ?? []);
  const applied: ArtifactPatchRecord[] = [];
  const proposed: ArtifactPatchRecord[] = [];
  const rejected: ArtifactPatchRecord[] = [];
  const skipped: ArtifactPatchRecord[] = [];
  const updatedPatches: ArtifactPatchRecord[] = [];

  for (const patch of patches) {
    const isSelected =
      (!selectedPatchIds || selectedPatchIds.has(patch.id)) &&
      (!options.optionId || patch.optionId === options.optionId);

    if (rejectPatchIds.has(patch.id)) {
      const nextPatch = clonePatch(patch, { status: "rejected" });
      rejected.push(nextPatch);
      updatedPatches.push(nextPatch);
      continue;
    }

    if (!isSelected || patch.status !== "proposed") {
      skipped.push(patch);
      updatedPatches.push(patch);
      continue;
    }

    if (options.proposeOnly) {
      proposed.push(patch);
      updatedPatches.push(patch);
      continue;
    }

    const canApply = options.settings
      ? shouldAutoApplyPatch(options.settings, patch)
      : patch.risk !== "high" ||
        options.allowHighRisk === true ||
        explicitHighRiskPatchIds.has(patch.id);

    if (!canApply) {
      proposed.push(patch);
      updatedPatches.push(patch);
      continue;
    }

    const result = applyArtifactPatch(project, patch);

    if (result.applied) {
      applied.push(result.patch);
      updatedPatches.push(result.patch);
    } else {
      proposed.push(result.patch);
      updatedPatches.push(result.patch);
    }
  }

  return {
    applied,
    proposed,
    rejected,
    skipped,
    updatedPatches,
  };
}
