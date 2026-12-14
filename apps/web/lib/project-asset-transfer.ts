import { createId } from "@kaminoval/common";
import { characterSchema, locationSchema } from "@kaminoval/domain";
import type {
  Character,
  Location,
  ProjectData,
  WritingStyleFingerprint,
  WritingStyleProfile,
} from "@kaminoval/domain";

export type ProjectAssetType = "characters" | "locations" | "writingStyles";

export interface ProjectAssetImportResult {
  count: number;
  type: ProjectAssetType;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asStringArray(value: unknown, limit = 80) {
  if (Array.isArray(value)) {
    return value.map(asString).filter(Boolean).slice(0, limit);
  }

  return asString(value)
    .split(/\r?\n|[,，]/u)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function asNumber(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? Math.min(max, Math.max(min, parsed))
    : fallback;
}

function asWritingStyleFingerprint(
  value: unknown,
): WritingStyleFingerprint | undefined {
  const record = asRecord(value);
  const sourceCharacterCount = Math.round(
    asNumber(record.sourceCharacterCount, 0, 0, Number.MAX_SAFE_INTEGER),
  );
  const sampledCharacterCount = Math.round(
    asNumber(record.sampledCharacterCount, 0, 0, Number.MAX_SAFE_INTEGER),
  );

  if (sourceCharacterCount === 0 && sampledCharacterCount === 0) {
    return undefined;
  }

  const allowedSignalKinds = new Set([
    "metaphor",
    "contrastReveal",
    "rhetoricalQuestion",
  ]);
  const signals = Array.isArray(record.signals)
    ? record.signals
        .map(asRecord)
        .filter((entry) => allowedSignalKinds.has(asString(entry.kind)))
        .slice(0, 8)
        .map((entry) => ({
          kind: asString(
            entry.kind,
          ) as WritingStyleFingerprint["signals"][number]["kind"],
          count: Math.round(
            asNumber(entry.count, 0, 0, Number.MAX_SAFE_INTEGER),
          ),
          perThousand: asNumber(
            entry.perThousand,
            0,
            0,
            Number.MAX_SAFE_INTEGER,
          ),
        }))
    : [];
  const repeatedOpenings = Array.isArray(record.repeatedOpenings)
    ? record.repeatedOpenings
        .map(asRecord)
        .map((entry) => ({
          text: asString(entry.text).slice(0, 24),
          count: Math.round(
            asNumber(entry.count, 0, 0, Number.MAX_SAFE_INTEGER),
          ),
        }))
        .filter((entry) => entry.text && entry.count > 0)
        .slice(0, 5)
    : [];

  return {
    sourceCharacterCount,
    sampledCharacterCount,
    sampleRegions: asStringArray(record.sampleRegions, 8),
    sentenceCount: Math.round(
      asNumber(record.sentenceCount, 0, 0, Number.MAX_SAFE_INTEGER),
    ),
    averageSentenceLength: asNumber(
      record.averageSentenceLength,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    sentenceLengthStdDev: asNumber(
      record.sentenceLengthStdDev,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    sentenceLengthP25: asNumber(
      record.sentenceLengthP25,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    sentenceLengthP75: asNumber(
      record.sentenceLengthP75,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    shortSentenceRatio: asNumber(record.shortSentenceRatio, 0, 0, 1),
    paragraphCount: Math.round(
      asNumber(record.paragraphCount, 0, 0, Number.MAX_SAFE_INTEGER),
    ),
    averageParagraphLength: asNumber(
      record.averageParagraphLength,
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    paragraphLengthMinimum: Math.round(
      asNumber(record.paragraphLengthMinimum, 0, 0, Number.MAX_SAFE_INTEGER),
    ),
    paragraphLengthMaximum: Math.round(
      asNumber(record.paragraphLengthMaximum, 0, 0, Number.MAX_SAFE_INTEGER),
    ),
    characterDiversity: asNumber(record.characterDiversity, 0, 0, 1),
    dialogueRatio: asNumber(record.dialogueRatio, 0, 0, 1),
    repeatedOpenings,
    signals,
  };
}

function extractItems(payload: unknown, type: ProjectAssetType): unknown[] {
  const root = asRecord(payload);
  if (Array.isArray(root.payloads)) return root.payloads.flatMap((entry) => extractItems(entry, type));
  const expectedMarketCategory =
    type === "characters"
      ? "character"
      : type === "locations"
        ? "location"
        : "writing-style";
  const marketPayload =
    root.category === expectedMarketCategory ? root.payload : undefined;
  const candidates = [
    root.items,
    root[type],
    type === "writingStyles" ? root.styles : undefined,
    type === "characters" ? root.character : undefined,
    type === "locations" ? root.location : undefined,
    type === "writingStyles" ? root.style : undefined,
    marketPayload,
    payload,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }

    if (candidate && typeof candidate === "object") {
      return [candidate];
    }
  }

  return [];
}

export function getProjectAssetTypeLabel(type: ProjectAssetType) {
  return type === "characters"
    ? "character"
    : type === "locations"
      ? "location"
      : "writing-style";
}

export function getProjectAssetTypeDirectory(type: ProjectAssetType) {
  return type === "writingStyles" ? "writing-styles" : type;
}

export function getProjectAssetTypeItems(
  project: ProjectData,
  type: ProjectAssetType,
) {
  return type === "characters"
    ? project.characters
    : type === "locations"
      ? project.locations
      : project.writingStyles;
}

export function buildSingleProjectAssetExport(input: {
  exportedAt: string;
  item: Character | Location | WritingStyleProfile;
  project: Pick<ProjectData, "id" | "name">;
  type: ProjectAssetType;
}) {
  const label = getProjectAssetTypeLabel(input.type);

  return {
    schema: `kaminoval.${label}.export.v1`,
    exportedAt: input.exportedAt,
    project: {
      id: input.project.id,
      name: input.project.name,
    },
    type: input.type,
    [label === "writing-style" ? "style" : label]: input.item,
  };
}

const CHARACTER_ATTRIBUTE_DIMENSIONS = [
  "智力",
  "体能",
  "外观",
  "魅力",
  "意志",
] as const;

const characterAttributeAliases: Record<
  (typeof CHARACTER_ATTRIBUTE_DIMENSIONS)[number],
  string[]
> = {
  智力: ["智力", "智慧", "谋略", "洞察", "能力"],
  体能: ["体能", "力量", "敏捷", "战斗", "行动"],
  外观: ["外观", "容貌", "形象", "气质"],
  魅力: ["魅力", "社交", "亲和", "影响", "关系"],
  意志: ["意志", "精神", "信念", "韧性", "变化"],
};

const CHARACTER_TIMELINE_META_PATTERN =
  /回答时|回复时|用户|AI|模型|提示词|prompt|Prompt|作为.*助手|生成时|输出时/u;
const MIN_CHARACTER_TIMELINE_PERIODS = 5;
const MAX_CHARACTER_TIMELINE_PERIODS = 60;

const CHARACTER_TIMELINE_TEMPLATES = [
  {
    name: "早期烙印",
    triggerCondition: "角色在成长环境中形成最初的恐惧、渴望或生存方式。",
    personalityShift:
      "这一阶段奠定角色最核心的防御机制：他学会用某种姿态保护自己，同时也留下日后剧情会反复触碰的软肋。",
  },
  {
    name: "初次觉醒",
    triggerCondition: "一次关键事件迫使角色意识到自己不能再停留在原有生活里。",
    personalityShift:
      "角色开始主动追问自身位置与目标，表面的顺从或迟疑被打破，行动欲望第一次超过逃避本能。",
  },
  {
    name: "试炼入局",
    triggerCondition: "角色被卷入更大的冲突、组织、旅途或权力结构。",
    personalityShift:
      "角色在压力下暴露短板，也第一次看清他人与世界的真实规则，性格从单纯反应转向有意识地选择策略。",
  },
  {
    name: "关系牵连",
    triggerCondition: "角色与重要人物建立合作、依赖、竞争或债务关系。",
    personalityShift:
      "角色不再只为个人目标行动，新的关系让他获得支撑，也制造了牵绊、误解、责任与被背叛的风险。",
  },
  {
    name: "核心危机",
    triggerCondition: "角色遭遇足以动摇信念的失败、失去、背叛或真相揭露。",
    personalityShift:
      "角色原本依赖的处世方式失效，被迫直面自身欲望与恐惧，性格出现明显裂痕或更坚定的重铸。",
  },
  {
    name: "转折成形",
    triggerCondition:
      "角色在危机后做出不可逆选择，并承担由此产生的关系与命运后果。",
    personalityShift:
      "角色完成阶段性蜕变，新的行动原则取代旧有惯性，也为后续剧情中的牺牲、胜利或堕落埋下伏笔。",
  },
] as const;

function normalizeCharacterAttributeDimensions(
  tags: Array<{ description: string; intensity: number; name: string }>,
) {
  return CHARACTER_ATTRIBUTE_DIMENSIONS.map((name, index) => {
    const aliases = characterAttributeAliases[name];
    const matched =
      tags.find((tag) => tag.name === name) ??
      tags.find((tag) =>
        aliases.some(
          (alias) => tag.name.includes(alias) || alias.includes(tag.name),
        ),
      );
    const fallback = tags[index];

    return {
      name,
      intensity: asNumber(matched?.intensity ?? fallback?.intensity, 0.5, 0, 1),
      description:
        matched?.description || fallback?.description || `${name}属性`,
    };
  });
}

function cleanTimelineText(value: string) {
  const trimmed = value.trim();

  return CHARACTER_TIMELINE_META_PATTERN.test(trimmed) ? "" : trimmed;
}

function buildTimelineFallbackEvents(input: {
  backstory: string;
  motivation: string;
  name: string;
  personality: string;
  stageName: string;
}) {
  const subject = input.name || "该角色";
  const origin = input.backstory || `${subject}的过往经历尚未完全揭开`;
  const motivation =
    input.motivation || `${subject}仍在寻找真正想守护或夺回的东西`;
  const personality = input.personality || `${subject}的性格在压力中逐渐显形`;

  return [
    `${subject}在“${input.stageName}”阶段承受来自过往的影响：${origin.slice(0, 80)}，这让他的处事方式带有清晰的个人伤痕。`,
    `围绕“${motivation.slice(0, 80)}”这一目标，${subject}做出新的选择，并因此改变与身边人物、地点或势力的距离。`,
    `${subject}的性格表现为：${personality.slice(0, 80)}；这个阶段会强化其优势，也暴露出可被剧情利用的弱点。`,
  ];
}

function createFallbackPeriod(input: {
  backstory: string;
  index: number;
  motivation: string;
  name: string;
  personality: string;
}) {
  const template =
    CHARACTER_TIMELINE_TEMPLATES[
      input.index % CHARACTER_TIMELINE_TEMPLATES.length
    ];

  return {
    name: template.name,
    triggerCondition: template.triggerCondition,
    triggerAuto: false,
    personalityShift: template.personalityShift,
    skillChanges: [],
    keyEvents: buildTimelineFallbackEvents({
      backstory: input.backstory,
      motivation: input.motivation,
      name: input.name,
      personality: input.personality,
      stageName: template.name,
    }),
    promptModifier: "",
  };
}

function buildFallbackBehaviorPatterns(input: {
  motivation: string;
  name: string;
  personality: string;
}) {
  const subject = input.name || "该角色";
  const motivation = input.motivation || "核心目标尚未明确";
  const personality = input.personality || "性格特征仍待补充";

  return [
    `当局势触及核心目标“${motivation.slice(0, 48)}”时，${subject}会优先采取主动靠近或争夺资源的行动，但容易忽略旁人的真实立场。`,
    `当外部压力暴露其性格惯性“${personality.slice(0, 48)}”时，${subject}倾向用熟悉的防御方式处理冲突，因此可能错过更直接的沟通窗口。`,
    `当重要关系出现背离、隐瞒或利益冲突时，${subject}会先观察并试探对方底线，再决定合作、切割或反击。`,
  ];
}

export function normalizeProjectCharacter(input: unknown): Character | null {
  const record = asRecord(input);
  if (!asString(record.name) && !asString(record.title)) return null;
  const nowName = asString(record.name) || asString(record.title) || "抽取角色";
  const appearance = asString(record.appearance);
  const personality = asString(record.personality);
  const backstory = asString(record.backstory);
  const motivation = asString(record.motivation);
  const behaviorPatterns = asStringArray(
    record.behaviorPatterns ??
      record.behaviorPattern ??
      record.actionPatterns ??
      record.decisionPatterns ??
      record.behavior ??
      record.behaviours,
    12,
  );
  const rawFlavorTags = Array.isArray(record.flavorTags)
    ? record.flavorTags
    : Array.isArray(record.dimensions)
      ? record.dimensions
      : [];
  const rawCapabilities = Array.isArray(record.capabilities)
    ? record.capabilities
    : [];
  const rawPeriods = Array.isArray(record.periods)
    ? record.periods
    : Array.isArray(record.timeline)
      ? record.timeline
      : [];
  const periods = rawPeriods
    .map((entry) => {
      const period = asRecord(entry);
      const name = cleanTimelineText(
        asString(period.name) || asString(period.label),
      );
      const triggerCondition = cleanTimelineText(
        asString(period.triggerCondition),
      );
      const personalityShift = cleanTimelineText(
        asString(period.personalityShift) || asString(period.description),
      );
      const keyEvents = asStringArray(
        period.keyEvents ?? period.events ?? period.summary,
        12,
      )
        .map(cleanTimelineText)
        .filter(Boolean);

      return {
        name: name || "关键时期",
        triggerCondition,
        triggerAuto: Boolean(period.triggerAuto),
        personalityShift,
        skillChanges: [],
        keyEvents:
          keyEvents.length > 0
            ? keyEvents
            : buildTimelineFallbackEvents({
                backstory,
                motivation,
                name: nowName,
                personality,
                stageName: name || "关键时期",
              }),
        promptModifier: cleanTimelineText(asString(period.promptModifier)),
      };
    })
    .filter(
      (period) =>
        period.personalityShift ||
        period.triggerCondition ||
        period.keyEvents.some((event) => event.trim()),
    )
    .slice(0, MAX_CHARACTER_TIMELINE_PERIODS);

  while (periods.length < MIN_CHARACTER_TIMELINE_PERIODS) {
    periods.push(
      createFallbackPeriod({
        backstory,
        index: periods.length,
        motivation,
        name: nowName,
        personality,
      }),
    );
  }

  return {
    id: createId("character"),
    name: nowName,
    gender: record.gender === "female" || record.gender === "male" ? record.gender : undefined,
    tags: asStringArray(record.tags),
    narrativeAlias: asString(record.narrativeAlias) || undefined,
    identityStatus:
      record.identityStatus === "concealed" && asString(record.narrativeAlias)
        ? "concealed"
        : undefined,
    imagePath: asString(record.imagePath),
    appearance,
    personality,
    backstory,
    motivation,
    behaviorPatterns:
      behaviorPatterns.length > 0
        ? behaviorPatterns
        : buildFallbackBehaviorPatterns({
            motivation,
            name: nowName,
            personality,
          }),
    flavorTags: normalizeCharacterAttributeDimensions(
      rawFlavorTags
        .map((entry) => {
          const tag = asRecord(entry);
          return {
            name: asString(tag.name) || asString(tag.label),
            intensity: asNumber(tag.intensity ?? tag.value, 0.5, 0, 1),
            description: asString(tag.description),
          };
        })
        .filter((entry) => entry.name),
    ),
    capabilities: rawCapabilities
      .map((entry) => {
        const capability = asRecord(entry);
        return {
          name: asString(capability.name),
          level: Math.round(asNumber(capability.level, 5, 1, 10)),
          description: asString(capability.description),
          unlocks: asStringArray(capability.unlocks, 10),
        };
      })
      .filter((entry) => entry.name)
      .slice(0, 12),
    periods,
    relationships: [],
    promptTemplate: asString(record.promptTemplate) || undefined,
  };
}

export function normalizeProjectWritingStyle(
  input: unknown,
): WritingStyleProfile | null {
  const record = asRecord(input);
  const now = new Date().toISOString();
  const sampleExcerpts = (
    Array.isArray(record.sampleExcerpts)
      ? asStringArray(record.sampleExcerpts, 3)
      : [
          asString(record.sampleExcerpt1),
          asString(record.sampleExcerpt2),
          asString(record.sampleExcerpt3),
          asString(record.sampleExcerpt),
        ].filter(Boolean)
  ).slice(0, 3);

  return {
    id: createId("style"),
    name: asString(record.name) || "提取文风",
    summary: asString(record.summary),
    tags: asStringArray(record.tags, 12),
    pointOfView: asString(record.pointOfView),
    tense: asString(record.tense),
    narrativeDistance: asString(record.narrativeDistance),
    sentenceRhythm: asString(record.sentenceRhythm),
    diction: asString(record.diction),
    languageDensity: asString(record.languageDensity),
    imageryStyle: asString(record.imageryStyle),
    dialogueStyle: asString(record.dialogueStyle),
    pacing: asString(record.pacing),
    emotionalTemperature: asString(record.emotionalTemperature),
    preferredPatterns: asStringArray(record.preferredPatterns, 40),
    avoidances: asStringArray(record.avoidances, 40),
    sampleExcerpt: sampleExcerpts[0] ?? "",
    sampleExcerpts,
    promptDirectives: asString(record.promptDirectives),
    fingerprint: asWritingStyleFingerprint(record.fingerprint),
    createdAt: now,
    modifiedAt: now,
  };
}
export function normalizeProjectLocation(input: unknown): Location | null {
  const record = asRecord(input);
  if (!asString(record.name) && !asString(record.title)) return null;
  const archived = locationSchema.safeParse(record);
  if (archived.success) return { ...archived.data, id: createId("location") };

  return {
    id: createId("location"),
    name: asString(record.name) || asString(record.title) || "导入地点",
    imagePath: asString(record.imagePath),
    description: asString(record.description),
    atmosphere: asString(record.atmosphere),
    visualTags: asStringArray(record.visualTags ?? record.tags, 20),
    connectedTo: asStringArray(record.connectedTo, 40),
  };
}

export function buildProjectAssetExport(
  project: ProjectData,
  type: ProjectAssetType,
) {
  const items = getProjectAssetTypeItems(project, type);

  return {
    schema: `kaminoval.${type}.export.v1`,
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: project.name,
    },
    type,
    items,
  };
}

export function importProjectAssets(
  project: ProjectData,
  type: ProjectAssetType,
  payload: unknown,
): ProjectAssetImportResult {
  const items = extractItems(payload, type);
  const normalized =
    type === "characters"
      ? items
          .map((item) => {
            // Archive imports must be lossless; AI enrichment remains in the
            // normalizer for loose/legacy extractions only.
            const archived = characterSchema.safeParse(item);
            return archived.success && archived.data.name.trim()
              ? { ...archived.data, id: createId("character") }
              : normalizeProjectCharacter(item);
          })
          .filter((item): item is Character => Boolean(item))
      : type === "locations"
        ? items
            .map(normalizeProjectLocation)
            .filter((item): item is Location => Boolean(item))
        : items
            .map(normalizeProjectWritingStyle)
            .filter((item): item is WritingStyleProfile => Boolean(item));

  if (normalized.length === 0) {
    return { count: 0, type };
  }

  if (type === "characters") {
    const characters = normalized as Character[];
    const idMap = new Map<string, string>();
    const validItems = items.filter((item) => asString(asRecord(item).name) || asString(asRecord(item).title));
    validItems.forEach((item, index) => {
      const oldId = asString(asRecord(item).id);
      if (oldId && characters[index]) idMap.set(oldId, characters[index]!.id);
    });
    for (const character of characters) {
      character.relationships = character.relationships.map((relationship) => ({
        ...relationship, targetId: idMap.get(relationship.targetId) ?? relationship.targetId,
      }));
    }
    project.characters = [
      ...(normalized as Character[]),
      ...project.characters,
    ];
  } else if (type === "locations") {
    project.locations = [...(normalized as Location[]), ...project.locations];
  } else {
    project.writingStyles = [
      ...(normalized as WritingStyleProfile[]),
      ...project.writingStyles,
    ];
    project.activeWritingStyleId ??= normalized[0]?.id;
  }

  project.modifiedAt = new Date().toISOString();

  return { count: normalized.length, type };
}
