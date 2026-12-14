export type WritingSelectionAiAction =
  | "expand-action"
  | "expand-detail"
  | "expand-psychology"
  | "polish"
  | "rewrite";

const PRESERVATION_AND_VARIETY_RULES =
  "只处理选中文本；不新增或改写既有事实、人物关系、时空、叙事视角和作者原有文风。只修选段中能指认的问题，不为追求“去 AI 腔”而重写有效的留白。删除只换词不换信息的重复，不复述刚出现的画面或结论；避免堆叠同质比喻，尤其少用“像、仿佛、如同、宛如”，也避免连续“不是……而是……”和“X 是 Y”式的整齐解释句。优先用具体动作、声音、触感、空间变化、停顿、选择与后果呈现信息，不要把分析说明写进正文，更不得额外补入反转、异象、结论或章末钩子。";

export const WRITING_SELECTION_AI_ACTIONS: Record<
  WritingSelectionAiAction,
  { instruction: string; label: string }
> = {
  "expand-action": {
    instruction: `围绕人物动作、动作过程、环境反馈与节奏展开扩写。${PRESERVATION_AND_VARIETY_RULES}`,
    label: "动作扩写",
  },
  "expand-detail": {
    instruction: `补充可感知的环境、物件、声音、光线与细微观察，让画面更具体；只加入能推动当下情绪、行动或判断的细节。${PRESERVATION_AND_VARIETY_RULES}`,
    label: "细节扩写",
  },
  "expand-psychology": {
    instruction: `补充角色当下能被行动、感官或短促念头支撑的感受、判断、犹豫或欲望，保持现有叙事视角。${PRESERVATION_AND_VARIETY_RULES}`,
    label: "心理扩写",
  },
  polish: {
    instruction: `润色句式、节奏和措辞，让表达自然、克制且有个人节奏；不要为了“文采”把普通信息改成密集修辞。${PRESERVATION_AND_VARIETY_RULES}`,
    label: "润色",
  },
  rewrite: {
    instruction: `在保持核心事实与叙事功能不变的前提下重写，使表达更有张力、更自然；新稿必须以不同的句法和落点组织信息，而不是同义词替换。${PRESERVATION_AND_VARIETY_RULES}`,
    label: "重写",
  },
};

export function isWritingSelectionAiAction(
  value: unknown,
): value is WritingSelectionAiAction {
  return typeof value === "string" && value in WRITING_SELECTION_AI_ACTIONS;
}
