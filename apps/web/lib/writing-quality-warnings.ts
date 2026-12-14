import type { ChapterProseQualityAnalysis } from "./chapter-prose-quality";

export type WritingQualityWarning = {
  id: string;
  recommendation: string;
  title: string;
  text: string;
};

const PATTERNS: Record<string, RegExp> = {
  "answer-corridor":
    /原来|答案|真相|这意味着|这说明|由此|因此|也就是说|换句话说|确认(?:了)?|证明(?:了)?/gu,
  "formulaic-contrast": /不是[^。！？\n]{0,36}(?:而是|是)/gu,
  "repeated-explanation": /这意味着|这说明|换句话说|也就是说|原来如此|答案是/gu,
  "shared-author-voice":
    /其实|问题(?:在于)?|重点|原因|道理|应该|明白|真正|不是[^。！？]{0,30}(?:而是|是)/gu,
  "simile-density": /像|仿佛|如同|宛如|似乎/gu,
};

type LocalWarningRule = {
  id: string;
  pattern: RegExp;
  recommendation: string;
  title: string;
};

/**
 * High-confidence, display-only candidates based on the explicit whitelist in
 * lieflat-less-ai-tone. These are not an authorship verdict and deliberately
 * exclude sentence-length, ordinary metaphor, passive voice, and long-sentence
 * heuristics, which the reference rules identify as unreliable for this job.
 */
const LOCAL_WARNING_RULES: LocalWarningRule[] = [
  {
    id: "formulaic-contrast",
    pattern: /不是[^。！？\n]{0,36}(?:而是|是)/gu,
    recommendation:
      "核对这句是否先虚构误解再揭示答案；若不是实际的认知修正过程，可直接写出判断、动作或结果。",
    title: "翻案腔候选",
  },
  {
    id: "dense-enumeration",
    pattern: /[\p{Script=Han}A-Za-z0-9]{1,12}(?:、[\p{Script=Han}A-Za-z0-9]{1,12}){2,}/gu,
    recommendation:
      "核对同一句是否用顿号塞入三项以上同构信息；必要项目可保留，其他情况可概括或调整句法。",
    title: "顿号罗列密度候选",
  },
  {
    id: "summary-colon",
    pattern: /(?:一句话总结|核心是|关键在于|原因如下|结论|本质上|换句话说)\s*：/gu,
    recommendation:
      "核对冒号前的提示语是否承担承接信息；不承担时可直接写内容，承担时可改用句号或逗号。",
    title: "提示语冒号候选",
  },
  {
    id: "banned-opener",
    pattern: /(?:说白了|说穿了|先说结论)[，,：:]/gu,
    recommendation: "删去起手提示语后直接给出判断。",
    title: "结论起手式候选",
  },
  {
    id: "idealized-role-metaphor",
    pattern:
      /(?:像|相当于)\s*(?:一位|一个)[^。！？\n]{0,18}(?:智慧的|永不疲倦的|全能的|贴身的)[^。！？\n]{0,18}(?:导师|秘书|助手|顾问|管家|审查员|实习生)/gu,
    recommendation:
      "若这只是理想化职业比喻，可改为工具、系统或流程实际完成的工作；小说中承担人物或画面意义的比喻不应改动。",
    title: "理想化职业喻体候选",
  },
  {
    id: "nominalized-action",
    pattern:
      /(?:完成了对[^。！？\n]{1,30}的[^。！？\n]{1,16}|实现了[^。！？\n]{1,24}的提升|进行了[^。！？\n]{1,24}的优化)/gu,
    recommendation:
      "核对是否可恢复为原文已有的具体动作；不要补写原文没有的事实、数字或结果。",
    title: "动作名词化候选",
  },
];

const REPEATED_EXPLANATION_PATTERN =
  /这意味着|这表明|这说明|换句话说|也就是说|原来如此|答案是/gu;

function matchesForRule(rule: LocalWarningRule, content: string) {
  rule.pattern.lastIndex = 0;
  return Array.from(content.matchAll(rule.pattern))
    .slice(0, 24)
    .map((match, index) => ({
      id: `${rule.id}-${index}`,
      recommendation: rule.recommendation,
      title: rule.title,
      text: match[0],
    }));
}

function uniqueWarnings(warnings: WritingQualityWarning[]) {
  const seen = new Set<string>();
  return warnings.filter((warning) => {
    const key = `${warning.id}:${warning.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Produces display-only warning excerpts from deterministic quality candidates.
 * They are deliberately suggestions, never an authorship verdict or a rewrite.
 */
export function collectWritingQualityWarnings(
  analysis: ChapterProseQualityAnalysis | null,
  content: string,
): WritingQualityWarning[] {
  if (!content.trim()) return [];

  const warnings = (analysis?.signals ?? []).flatMap((signal) => {
    const pattern = PATTERNS[signal.id];
    if (!pattern) return [];
    pattern.lastIndex = 0;
    return Array.from(content.matchAll(pattern))
      .slice(0, 24)
      .map((match, index) => ({
        id: `${signal.id}-${index}`,
        recommendation: signal.recommendation,
        title: signal.title,
        text: match[0],
      }));
  });

  warnings.push(
    ...LOCAL_WARNING_RULES.flatMap((rule) => matchesForRule(rule, content)),
  );

  REPEATED_EXPLANATION_PATTERN.lastIndex = 0;
  const explanationMatches = Array.from(
    content.matchAll(REPEATED_EXPLANATION_PATTERN),
  );
  if (explanationMatches.length >= 2) {
    warnings.push(
      ...explanationMatches.slice(0, 24).map((match, index) => ({
        id: `repeated-explanation-${index}`,
        recommendation:
          "核对这句是否只是在复述前一句已经给出的结论；若没有新增判断或后果，可合并表达。",
        title: "解释复述候选",
        text: match[0],
      })),
    );
  }

  const emDashMatches = Array.from(content.matchAll(/—{1,2}/gu));
  if (emDashMatches.length >= 8) {
    warnings.push(
      ...emDashMatches.slice(0, 24).map((match, index) => ({
        id: `em-dash-density-${index}`,
        recommendation:
          "保留真正需要停顿或转折的破折号；其余可改为句号或逗号，让节奏不依赖同一种停顿。",
        title: "破折号节奏密度候选",
        text: match[0],
      })),
    );
  }

  return uniqueWarnings(warnings);
}
