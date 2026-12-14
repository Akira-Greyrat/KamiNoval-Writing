import type { NovelAgentQualityReview } from "@kaminoval/domain";
import { isChapterWordCountInRange } from "./chapter-word-count";

const AUTO_REPAIR_SCORE = 65;
const MIN_QUALITY_REVIEW_TOKENS = 32_000;
const QUALITY_REVIEW_RETRY_TOKENS = 64_000;

/**
 * A quality report is short, but reasoning-capable Anthropic-compatible
 * models may consume their output allowance before the first visible JSON
 * token. Keep the review budget independent of the lightweight assistant
 * defaults so the report can retain thinking without becoming empty.
 */
export function chapterQualityReviewMaxTokens(configuredMaxTokens: number) {
  return Math.max(configuredMaxTokens, MIN_QUALITY_REVIEW_TOKENS);
}

/** Retry only the provider's explicit no-visible-text exhaustion once. */
export function chapterQualityReviewRetryMaxTokens(
  currentMaxTokens: number,
  error: unknown,
) {
  if (
    currentMaxTokens < QUALITY_REVIEW_RETRY_TOKENS &&
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "AI_OUTPUT_TOKEN_LIMIT_BEFORE_TEXT"
  ) {
    return QUALITY_REVIEW_RETRY_TOKENS;
  }

  return null;
}

/**
 * Quality reviews are editorial signals, not a claim about who wrote a text.
 * A repair is only worthwhile when the reviewer cites concrete evidence and
 * considers the issue material enough to score below the threshold.
 */
export function needsChapterQualityRepair(
  review: NovelAgentQualityReview | undefined,
) {
  return Boolean(
    review?.items.some(
      (item) => item.score <= AUTO_REPAIR_SCORE && item.evidence.length > 0,
    ),
  );
}

function averageQualityScore(review: NovelAgentQualityReview) {
  if (review.items.length === 0) return 0;
  return (
    review.items.reduce((total, item) => total + item.score, 0) /
    review.items.length
  );
}

/**
 * Keep the first complete draft unless the review can demonstrate that one
 * targeted repair improved it. A missing or weaker final review is not enough
 * reason to overwrite a manuscript.
 */
export function shouldAdoptChapterQualityRevision(
  initial: NovelAgentQualityReview | undefined,
  final: NovelAgentQualityReview | undefined,
  prose?: { draftText: string; minimum: number; maximum: number },
) {
  if (prose && !isChapterWordCountInRange(prose.draftText, prose)) return false;
  if (
    !initial ||
    !final ||
    initial.items.length === 0 ||
    final.items.length === 0
  )
    return false;

  const initialMaterialIssues = initial.items.filter(
    (item) => item.score <= AUTO_REPAIR_SCORE && item.evidence.length > 0,
  ).length;
  const finalMaterialIssues = final.items.filter(
    (item) => item.score <= AUTO_REPAIR_SCORE && item.evidence.length > 0,
  ).length;
  const initialAverage = averageQualityScore(initial);
  const finalAverage = averageQualityScore(final);

  return (
    finalAverage >= initialAverage + 2 ||
    (finalAverage >= initialAverage &&
      finalMaterialIssues < initialMaterialIssues)
  );
}

export function buildChapterQualityReviewRequest(input: {
  deterministicEvidence?: string;
  phase: "initial" | "final";
  originalRequest: string;
}) {
  return [
    "[chapter-quality-gate]",
    `这是完整章节生成后的${input.phase === "initial" ? "首次" : "返修后最终"}质量门禁。`,
    "只审校当前草稿和已提供的项目上下文；不要根据题材套路、个人偏好或作者选择虚构问题。",
    "必须返回 strict JSON，顶层含 qualityReview；items 必须恰好覆盖：事实与连续性、场景因果与推进、人物与对话、展示与解释、重复与模板化表达、节奏与段落呼吸、章末未收束压力。",
    "每项给 0–100 分。只要分数低于 66，evidence 必须引用草稿中的具体句子或可定位事实，recommendations 只能给最小可执行修订。",
    "“重复与模板化表达”必须逐项核对：相邻章节复述是否只换词不换信息；“像、仿佛、如同、宛如、似乎”等比喻触发词是否密集且同质；“不是……而是……”等句式是否机械重复；每段末尾是否都被刻意收成反转或悬钩。还要核对是否把已经由行动证明的规则反复用对白、独白或旁白翻译。若确有问题，evidence 要给出原句并说明频率或相邻位置；没有足够证据时必须判为无问题，不能为了凑条目挑刺。",
    "“场景因果与推进”还要核对：人物是否至少作出一个会改变局面的判断、误判或选择；倒计时或时间推进是否有可感知的时间锚点；谜面是否被过早解释得过于整齐。有效的未知、误判和非线性推进应保留。",
    "“场景因果与推进、人物与对话”还要核对三项结构自然度：线索确认、解释和收束是否形成只给答案却不改变行动/关系/风险的单向走廊；关键角色的对白是否可互换、都在替作者完整总结主题；重大立场、结盟、原谅、背离或承担是否跳过了触发、行动和代价。只有正文能给出具体证据时才扣分；有效的沉默、留白、共识和快速决定不自动构成问题。",
    "把反模板化视为写作质量信号，绝不可据此判断作者身份；有意的留白、重复、修辞或慢节奏，若在当前场景有效，不得扣分。",
    input.deterministicEvidence
      ? `以下是本地扫描得到的候选证据和近章趋势。它们不是问题结论：逐项确认是否真的损害阅读；无充分语境证据时，不得因此扣分或要求返修。\n${input.deterministicEvidence}`
      : "",
    "不得重写正文，不得新增事实，也不要把审校过程写入 options 的 draftText。",
    `原始生成要求如下，仅用于核对目标：${input.originalRequest}`,
  ].join("\n\n");
}

export function buildChapterQualityRevisionRequest(input: {
  originalRequest: string;
  review: NovelAgentQualityReview;
}) {
  return [
    "根据以下带证据的章节质量报告，输出一份完整、可保存的修订后章节正文。",
    "只修报告中有具体证据的问题；保持事件顺序、人物的行为结果、称谓、时间地点、已建立世界规则、线索、伏笔、章末未收束问题和整体字数区间稳定。",
    "不得为消除模板腔而新增事件、人物、设定、第一人称评论或作者立场；不把有效的风格选择洗成统一口吻。",
    "若报告指出重复比喻、复述或模板句式：删除只换词不换信息的句子；优先用动作、声音、触感、空间变化和人物选择承担气氛，不用同一类“像……”意象反复代替描写。已经由行动证明的规则，不再追加对白、独白或旁白翻译；不要为了修正文风而追加反转、异象、总结或章末钩子。保留每一个仍有新信息或独特视角的修辞。",
    "若报告指出解释过快或时间线模糊：不新增事实，只把部分结论退回为人物当下可见的迹象、疑问或误判；在已有时间推进处补足简洁时间锚点，保留真正未知，不把谜底一次讲齐。",
    "若报告指出结构自然度问题：让每个保留的信息揭示落到既有场景中的行动、关系变化、风险或未解代价；让对白回到角色各自的利益、恐惧、误解和当下目的，不把总结性话语平均分给所有人；重大立场变化只在原文已经具备的触发和行动之间补足过程，不能新增人物、设定或事件。",
    "在唯一 option 的 draftText 中返回完整修订稿；revisionMarkdown 只简述实际改动，不能代替正文。",
    `原始生成要求：${input.originalRequest}`,
    `质量报告：${JSON.stringify(input.review)}`,
  ].join("\n\n");
}
