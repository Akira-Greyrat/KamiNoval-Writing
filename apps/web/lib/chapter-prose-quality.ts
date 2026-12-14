import type {
  SceneProseQualityAnalysis,
  SceneProseQualitySignal,
  SceneWritingRiskCard,
} from "@kaminoval/domain";

type ChapterLike = {
  content?: string;
  id: string;
  summary?: string;
  title: string;
};

type ChapterControlLike = {
  chapterId: string;
  closingState?: string;
  informationPlan?: string;
  openingState?: string;
  protagonistGoal?: string;
  protagonistMotive?: string;
  protagonistPlan?: string;
  responsibility?: string;
};

export type ChapterProseQualitySignal = SceneProseQualitySignal;
export type ChapterProseQualityAnalysis = SceneProseQualityAnalysis;
export type ChapterWritingRiskCard = SceneWritingRiskCard;

export type ActNarrativeRhythmReport = {
  chapters: Array<{
    chapterId: string;
    ending: string;
    length: number;
    signals: string[];
    title: string;
  }>;
  recommendations: string[];
  summary: string;
};

const LOOKBACK_CHAPTER_COUNT = 4;
const SIMILE_PATTERN = /像|仿佛|如同|宛如|似乎/g;
const CONTRAST_PATTERN = /不是[^。！？\n]{0,36}(?:而是|是)/g;
const EXPLANATION_PATTERN =
  /这意味着|这说明|换句话说|也就是说|原来如此|答案是/g;
const ANSWER_CHAIN_PATTERN =
  /原来|答案|真相|这意味着|这说明|由此|因此|也就是说|换句话说|确认(?:了)?|证明(?:了)?/gu;
const DIALOGUE_SUMMARY_PATTERN =
  /其实|问题(?:在于)?|重点|原因|道理|应该|明白|真正|不是[^。！？]{0,30}(?:而是|是)/gu;
const STANCE_CHANGE_PATTERN =
  /决定|答应|原谅|放下|转身|离开|选择|承认|接受|站到/g;
const FORMATION_PROCESS_PATTERN =
  /想起|犹豫|迟疑|停(?:了)?|沉默|攥|咬|看着|听见|害怕|不肯|忍住/g;

function compact(value: string, maximum = 64) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maximum
    ? `${normalized.slice(0, maximum)}…`
    : normalized;
}

function count(pattern: RegExp, value: string) {
  pattern.lastIndex = 0;
  return [...value.matchAll(pattern)].length;
}

function hasMatch(pattern: RegExp, value: string) {
  pattern.lastIndex = 0;
  return pattern.test(value);
}

function sentences(value: string) {
  return value
    .split(/[。！？\n]+/u)
    .map((sentence) => sentence.replace(/\s+/g, "").trim())
    .filter((sentence) => sentence.length >= 14);
}

function trailingSentence(value: string) {
  return sentences(value).at(-1) ?? "";
}

function leadingSentence(value: string) {
  return sentences(value)[0] ?? "";
}

function matchedSentenceEvidence(value: string, pattern: RegExp, maximum = 3) {
  return sentences(value)
    .filter((sentence) => hasMatch(pattern, sentence))
    .slice(0, maximum)
    .map((sentence) => `“${compact(sentence, 48)}”`);
}

function longestMarkedRun(value: string, pattern: RegExp) {
  let longest = 0;
  let current = 0;
  for (const sentence of sentences(value)) {
    if (hasMatch(pattern, sentence)) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
  }
  return longest;
}

function dialogueSummarySentences(value: string) {
  return [...value.matchAll(/“([^”]{8,120})”/gu)]
    .map((match) => match[1].replace(/\s+/g, "").trim())
    .filter((dialogue) => hasMatch(DIALOGUE_SUMMARY_PATTERN, dialogue));
}

/**
 * Reusable editorial risk cards. They do not impose a writing template;
 * generation and revision use them as a final check when the situation exists.
 */
export function buildChapterWritingRiskCards(input?: {
  chapterControls?: readonly ChapterControlLike[];
  currentChapterId?: string;
}): ChapterWritingRiskCard[] {
  const control = input?.chapterControls?.find(
    (candidate) => candidate.chapterId === input.currentChapterId,
  );
  const chapterIntent = compact(
    [
      control?.responsibility,
      control?.protagonistGoal,
      control?.protagonistPlan,
      control?.informationPlan,
    ]
      .filter(Boolean)
      .join("；"),
    160,
  );

  return [
    {
      id: "answer-must-change-the-scene",
      title: "信息必须改变场景",
      instruction:
        "当线索被确认、规则被解释或真相被揭开时，核对它是否立刻改变人物的行动、关系、风险或判断；若只是把已知答案再说一遍，优先删并让后果留在场景里。",
    },
    {
      id: "character-interest-before-consensus",
      title: "角色先有立场，再有结论",
      instruction:
        "对话中的每个关键角色先按自己的利益、恐惧、误解或关系说话；允许回避、打断或判断错误，不让多人轮流替作者完整说明同一个主题。",
    },
    {
      id: "formation-needs-a-process",
      title: "人物转变需要过程",
      instruction:
        "人物改主意、承担代价、结盟、原谅或背离时，要在正文中给出可见触发、犹豫/行动和代价；不要用一句结论跳过变化过程。",
    },
    {
      id: "rule-explained-once",
      title: "规则先被使用，再被解释",
      instruction:
        "同一条世界规则只在读者理解当前行动确有必要时直接说明一次；后续通过人物的误判、代价、选择或关系变化证明它，不让旁白、对话和内心各自复述一遍。",
    },
    {
      id: "ending-follows-chapter-need",
      title: "章末服从本章后果",
      instruction:
        "本章可以停在决定、关系余波、行动后果或安静画面；只有新信息确实改变下一步选择时才使用强钩子，不要为每章制造同一种异象或反转。",
    },
    ...(chapterIntent
      ? [
          {
            id: "answer-must-change-the-scene" as const,
            title: "本章控制卡核验",
            instruction: `本章预期职能：${chapterIntent}。只让实际发生的选择与后果承担这项职能，不把控制卡逐条翻译为旁白说明。`,
          },
        ]
      : []),
  ];
}

function repeatedSentences(current: string, previous: readonly ChapterLike[]) {
  const previousSentences = previous.flatMap((chapter) =>
    sentences(chapter.content ?? "").map((sentence) => ({
      chapter: chapter.title,
      sentence,
    })),
  );

  const matches: string[] = [];
  for (const sentence of sentences(current)) {
    const same = previousSentences.find(
      (candidate) =>
        candidate.sentence === sentence ||
        (sentence.length >= 22 && candidate.sentence.includes(sentence)),
    );
    if (same) matches.push(`与《${same.chapter}》重复：${compact(sentence)}`);
    if (matches.length >= 3) break;
  }
  return matches;
}

function endingShape(value: string) {
  const ending = trailingSentence(value);
  if (!ending) return "";
  if (/不是|原来|答案|却|忽然|竟|终于/u.test(ending)) return "揭示/反转式收束";
  if (/[？?!！]/u.test(ending)) return "疑问式收束";
  return "平实或行动式收束";
}

/** A whole-act editorial report. It surfaces repeated shapes without imposing a formula. */
export function analyzeActNarrativeRhythm(input: {
  chapterControls?: readonly ChapterControlLike[];
  chapters: readonly ChapterLike[];
}): ActNarrativeRhythmReport {
  const chapters = input.chapters.filter((chapter) => chapter.content?.trim());
  const rows = chapters.map((chapter) => {
    const analysis = analyzeChapterProseQuality({
      chapterControls: input.chapterControls,
      chapters,
      currentChapterId: chapter.id,
      currentContent: chapter.content ?? "",
    });
    return {
      chapterId: chapter.id,
      ending: endingShape(chapter.content ?? "") || "尚未可判断",
      length: (chapter.content ?? "").replace(/\s+/gu, "").length,
      signals: analysis.signals.map((signal) => signal.title),
      title: chapter.title,
    };
  });
  const lengths = rows.map((row) => row.length).filter(Boolean);
  const average = lengths.length
    ? Math.round(
        lengths.reduce((total, length) => total + length, 0) / lengths.length,
      )
    : 0;
  const narrowLengths =
    lengths.length >= 3 &&
    Math.max(...lengths) - Math.min(...lengths) <=
      Math.max(280, average * 0.12);
  const endingCounts = new Map<string, number>();
  rows.forEach((row) =>
    endingCounts.set(row.ending, (endingCounts.get(row.ending) ?? 0) + 1),
  );
  const recommendations = [
    ...(narrowLengths
      ? [
          "章节篇幅过于接近。仅在实际剧情需要处展开或收短，不要为整齐而补写相同功能的段落。",
        ]
      : []),
    ...[...endingCounts.entries()]
      .filter(([, count]) => count >= 3)
      .map(
        ([ending, count]) =>
          `“${ending}”收束出现 ${count} 次。后续可按剧情选择行动后果、关系余波或安静收束，不必强制换钩子。`,
      ),
    ...rows
      .filter(
        (row) =>
          row.signals.includes("规则解释密度候选") ||
          row.signals.includes("单向答案链候选"),
      )
      .map(
        (row) =>
          `《${row.title}》存在解释/答案链候选；核对每次说明是否改变人物当下选择。`,
      ),
  ];
  return {
    chapters: rows,
    recommendations: Array.from(new Set(recommendations)),
    summary: rows.length
      ? `已分析本幕 ${rows.length} 章已保存正文，平均每章约 ${average} 字。报告只提示可能的结构重复，不评价作者身份，也不会自动改写正文。`
      : "本幕尚无已保存正文，生成后即可分析章节节奏与重复。",
  };
}

/**
 * Local, deterministic candidates only. They are evidence for the reviewer,
 * never a verdict about authorship or an automatic reason to rewrite prose.
 */
export function analyzeChapterProseQuality(input: {
  chapters: readonly ChapterLike[];
  chapterControls?: readonly ChapterControlLike[];
  currentChapterId: string;
  currentContent: string;
}): ChapterProseQualityAnalysis {
  const currentIndex = input.chapters.findIndex(
    (chapter) => chapter.id === input.currentChapterId,
  );
  const previous = input.chapters
    .slice(0, currentIndex < 0 ? input.chapters.length : currentIndex)
    .filter((chapter) => chapter.content?.trim())
    .slice(-LOOKBACK_CHAPTER_COUNT);
  const content = input.currentContent.trim();
  const signals: ChapterProseQualitySignal[] = [];
  const simileCount = count(SIMILE_PATTERN, content);
  const contrastCount = count(CONTRAST_PATTERN, content);
  const explanationCount = count(EXPLANATION_PATTERN, content);
  const answerChainCount = count(ANSWER_CHAIN_PATTERN, content);
  const answerRun = longestMarkedRun(content, ANSWER_CHAIN_PATTERN);
  const dialogueSummary = dialogueSummarySentences(content);
  const stanceChangeCount = count(STANCE_CHANGE_PATTERN, content);
  const formationProcessCount = count(FORMATION_PROCESS_PATTERN, content);
  const repetitions = repeatedSentences(content, previous);
  const previousEndingShapes = previous.map((chapter) =>
    endingShape(chapter.content ?? ""),
  );
  const currentEndingShape = endingShape(content);

  if (simileCount >= 10) {
    signals.push({
      id: "simile-density",
      title: "比喻触发词密度候选",
      evidence: [`本章“像/仿佛/如同/宛如/似乎”共 ${simileCount} 次。`],
      recommendation:
        "仅在意象同质或挤占动作信息时删改，保留真正承担画面和人物感受的修辞。",
    });
  }
  if (contrastCount >= 4) {
    signals.push({
      id: "formulaic-contrast",
      title: "纠正揭示句式候选",
      evidence: [`本章“不是……而是/是……”结构共 ${contrastCount} 次。`],
      recommendation:
        "保留最有力的一两处；其余直接写出动作、判断或结果，避免连续揭示节奏。",
    });
  }
  if (explanationCount >= 4) {
    signals.push({
      id: "repeated-explanation",
      title: "规则解释密度候选",
      evidence: [`本章解释性连接语共 ${explanationCount} 次。`],
      recommendation:
        "若行动已证明规则，删去重复翻译，让人物仍停留在当下可知范围内。",
    });
  }
  if (answerChainCount >= 4 || answerRun >= 3) {
    signals.push({
      id: "answer-corridor",
      title: "单向答案链候选",
      evidence: [
        `本章连续确认/解释性表达共 ${answerChainCount} 处，最长相邻串 ${answerRun} 句。`,
        ...matchedSentenceEvidence(content, ANSWER_CHAIN_PATTERN),
      ],
      recommendation:
        "逐项核验信息出现后是否改变行动、关系、风险或人物判断；若只是在验证既有答案，合并解释并把篇幅留给行动后果、误判或未解矛盾。",
    });
  }
  if (dialogueSummary.length >= 3) {
    signals.push({
      id: "shared-author-voice",
      title: "角色共用作者腔候选",
      evidence: [
        `本章至少 ${dialogueSummary.length} 句对白带有总结/定论语气。`,
        ...dialogueSummary
          .slice(0, 3)
          .map((dialogue) => `“${compact(dialogue, 48)}”`),
      ],
      recommendation:
        "检查这些话是否可互换给另一角色；让关键对白回到各自利益、恐惧、关系和当下目的，保留不完整、回避或错误的判断。",
    });
  }
  if (stanceChangeCount >= 3 && formationProcessCount <= 1) {
    signals.push({
      id: "character-formation-gap",
      title: "人物形成过程缺口候选",
      evidence: [
        `本章出现 ${stanceChangeCount} 处立场/选择变化词，但可见的犹豫、触发或行动过程词仅 ${formationProcessCount} 处。`,
        ...matchedSentenceEvidence(content, STANCE_CHANGE_PATTERN),
      ],
      recommendation:
        "仅核验真正的重大转变；若存在跳变，在既有事件中补出触发、选择或代价，不补写新设定和额外剧情。",
    });
  }
  if (repetitions.length > 0) {
    signals.push({
      id: "literal-repetition",
      title: "跨章字面复述候选",
      evidence: repetitions,
      recommendation:
        "只处理没有新增信息、视角或情绪作用的复述；必要回顾应保留。",
    });
  }
  if (
    previous.length >= 2 &&
    currentEndingShape === "揭示/反转式收束" &&
    previousEndingShapes.filter((shape) => shape === currentEndingShape)
      .length >= 2
  ) {
    signals.push({
      id: "templated-ending",
      title: "章末收束趋同候选",
      evidence: [
        `本章为${currentEndingShape}；最近 ${previous.length} 章中同类收束 ${previousEndingShapes.filter((shape) => shape === currentEndingShape).length} 次。`,
      ],
      recommendation:
        "仅在本章确实依赖同一种钩子时调整；可让行动后果、关系余波或未完成选择自然收束。",
    });
  }

  const history = previous
    .map((chapter) => {
      const control = input.chapterControls?.find(
        (candidate) => candidate.chapterId === chapter.id,
      );
      const summary = compact(chapter.summary ?? "", 42);
      const opening = compact(leadingSentence(chapter.content ?? ""), 28);
      const responsibility = compact(control?.responsibility ?? "", 30);
      const state = compact(
        [control?.openingState, control?.closingState]
          .filter(Boolean)
          .join(" → "),
        42,
      );
      return [
        `《${chapter.title}》：${endingShape(chapter.content ?? "")}`,
        responsibility ? `章节职能 ${responsibility}` : "",
        opening ? `开场 ${opening}` : "",
        state ? `状态 ${state}` : "",
        summary ? `摘要 ${summary}` : "",
      ]
        .filter(Boolean)
        .join("；");
    })
    .join("\n");
  const trendSummary = previous.length
    ? [
        `最近 ${previous.length} 章趋势（仅用于避免机械重复，不要求刻意换腔）：`,
        history,
        `本章当前收束形态：${currentEndingShape || "尚未可判断"}。`,
      ].join("\n")
    : "此前没有可用于比较的已完成章节；按本章剧情自然推进即可。";

  return {
    riskCards: buildChapterWritingRiskCards({
      chapterControls: input.chapterControls,
      currentChapterId: input.currentChapterId,
    }),
    signals,
    trendSummary,
  };
}

export function buildChapterVariationBrief(input: {
  chapters: readonly ChapterLike[];
  chapterControls?: readonly ChapterControlLike[];
  currentChapterId: string;
}) {
  const analysis = analyzeChapterProseQuality({
    chapters: input.chapters,
    chapterControls: input.chapterControls,
    currentChapterId: input.currentChapterId,
    currentContent: "",
  });
  return [
    analysis.trendSummary,
    "结构自然度风险卡（只在实际情境出现时使用；不要为了逐项完成而新增剧情）：",
    ...analysis.riskCards.map((card) => `- ${card.title}：${card.instruction}`),
  ].join("\n");
}

/**
 * Initial-draft constraints for chapter generation. They guide the manuscript
 * before the optional quality gate, without turning a chapter into a checklist
 * or treating any single rhythm as a defect.
 */
export function buildChapterGenerationCraftBrief() {
  return [
    "初稿主动质量约束（直接写进正文，不要输出说明或自检过程）：",
    "信息按当下行动所需分层揭示。若一段对话、独白或旁白同时能解释因果、历史、身份动机和世界规则，只保留会迫使人物在本章采取下一步行动的核心信息；其余可保留为可观察迹象、相互矛盾的说法、人物误判或尚未验证的问题，留待后文用代价和行动验证。不要故意隐瞒已被本章大纲明确要求揭示的事实。",
    "不要把“验证线索→得出结论→追加一条规则”写成每章默认闭环。规则已经由场景行动证明时，不再让旁白、对白或内心重复翻译；允许章节停在行动后果、关系余波、等待、安静观察或一次合理但未必正确的判断，而不是每章都追加异象、反转或钩子。",
    "篇幅只服从本章实际材料，不为整齐向区间中点靠拢。简单过场可以更短；有冲突、关系变化、观察和犹疑需要展开时可以更长。不同章节不必拥有同一种推进速度、信息量或结尾强度。",
    "句子节奏要自然交替。短句只承担转折、动作落点、情绪打断或留白；描写空间关系、因果链、人物犹疑和连续动作时，使用完整且有层次的长句承载信息。避免连续多句同样短促，也不要为了凑长句堆砌修辞、从句或抽象解释。",
    "保留人物在局面中的利益、恐惧、误解与选择，让未知通过后果而非集中讲解维持张力。",
  ].join("\n");
}

export function formatChapterProseQualityEvidence(
  analysis: ChapterProseQualityAnalysis,
) {
  return [
    analysis.trendSummary,
    "结构自然度风险卡（均需基于正文事实核验，不能直接当作缺陷）：",
    ...analysis.riskCards.map((card) => `- ${card.title}：${card.instruction}`),
    analysis.signals.length > 0
      ? "本地候选（均需结合语境复核，不能直接当作缺陷）："
      : "本地扫描未发现需要优先核验的字面候选。",
    ...analysis.signals.flatMap((signal) => [
      `- ${signal.title}：${signal.evidence.join("；")}`,
      `  建议：${signal.recommendation}`,
    ]),
  ].join("\n");
}
