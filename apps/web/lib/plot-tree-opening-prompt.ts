export interface OpeningSuggestionPromptInput {
  genreTags: readonly string[];
  opening: string;
  openingStyle: string;
  projectName: string;
  storyContract: {
    lengthMode?: string;
    mainOutcome?: string;
    protagonistDestination?: string;
    targetChapterMax?: number;
    targetChapterMin?: number;
  };
}

/**
 * Builds the first-act recommendation prompt in one testable place.  The
 * free-text field is author guidance for the recommendations themselves, not
 * merely a fallback used when the author skips the recommendations.
 */
export function buildOpeningSuggestionPrompt({
  genreTags,
  opening,
  openingStyle,
  projectName,
  storyContract,
}: OpeningSuggestionPromptInput) {
  const customOpening = opening.trim();

  return [
    `为《${projectName}》生成第一卷第一幕的三个起步建议。`,
    `用户选择的小说类别：${genreTags.join("、") || "未选择，请从项目资料推断"}。`,
    `用户偏好的开篇方式：${openingStyle || "未选择，可自行判断最合适的开场"}。`,
    customOpening
      ? `作者自定义的第一幕构想（作者明确指令，优先于自动补全）：${customOpening}。三个方向都必须保留其中的人物、事件与前提，并从不同冲突或切入点展开；不得忽略、替换为无关设定，或只在 rationale 中提及。`
      : "作者未填写自定义第一幕构想，可根据项目资料自行补全。",
    `故事目标：${storyContract.mainOutcome || "尚未填写，请从项目资料推断"}。`,
    `主角终点：${storyContract.protagonistDestination || "尚未填写，请从项目资料推断"}。`,
    `篇幅预算：${storyContract.lengthMode === "target-range" ? `${storyContract.targetChapterMin ?? "未定"}–${storyContract.targetChapterMax ?? "未定"} 章` : "暂不设章节范围"}。`,
    "请从项目上下文读取并综合小说类别、题材、开篇方式、项目概述、世界观、已有角色与地点资料；不要把这些资料逐项复述。",
    "每个方向都要以具体事件开场，明确中心人物当下处境、触发事件、首次阻力，以及第一幕结尾留下的悬念或压力。作者输入中的“主角”只是指代：如项目上下文已有主角档案，所有可见故事内容必须直接使用其档案姓名，不能输出“主角”这一占位称呼；如没有主角档案，本次只生成大纲，可用“主角”作为临时规划角色，或沿用作者明确提供的姓名；不得创建人物档案或返回人物创建补丁。采纳建议后可以创建第一幕，但生成正文前必须先创建或确认主角档案。",
    "每个方向应给出可直接作为第一幕标题的 title，以及仅包含故事事实的 summary；不要在 title 或 summary 中使用“核心变化”“下一幕转向”等元说明。",
    '第一幕的 trajectory 必须是 continue。每个方向都必须给出 1–12 的整数 chapterCount，按开篇信息量、冲突密度、角色与地点切换、转折、高潮和收束的实际需要估算。每个方向还必须给出 3–12 个有序 beats，每项包含 label 和 content，按开篇实际事件组织；label 只能是“建置”“触发”“冲突”“转折”“高潮”“收束”之一，并按该段实际剧情选择。类别可重复、无需凑齐六类，也不允许把具体事件标题拼接进 label；具体事件写入 content。可以有多个冲突、多个转折或多个高潮。另给出 0–8 项 longLineChanges，仅填写本幕确实发生变化的长线，允许同一幕并行推进多条线。kind 只能是 main、growth、suspense、truth、relationship，分别对应主线、中心人物成长、悬疑线索、真相揭露、关系/情感线；每项必须含 title、change 和 threadIds。threadIds 只能引用上下文已有的叙事线 ID；开篇首次创建的叙事线可以为空数组。不要为了凑齐类别而编造，允许为空。任何首次出现、拥有明确名称且会在本幕后持续参与剧情的角色或地点，必须附带对应 kind=character 或 kind=location 的 create-record（或 create-character / create-location）补丁；没有补丁就不得把它写成持续设定。一次性路人、无名群众和纯氛围地点无需建档。若项目没有主角档案，中心人物仅为本次起步建议的临时规划角色：不得为其返回 create-record、create-character、protagonistArtifactUpdate 或任何人物创建补丁。每个其他新建持续角色的 fields 必须包含 name、gender（仅为 "female" 或 "male"，且必须与“之女”“女弟子”“少侠”“之子”等明确身份相符）、至少 3 个差异化 tags、appearance、personality、backstory、motivation 和至少 3 条 behaviorPatterns；四项文本分别至少约 48、96、160、80 个中文字符，内容依次必须覆盖可辨识外形、优势/缺陷/矛盾与受压表现、塑造经历/当前处境/未解牵连、当下欲望/行动缘由/恐惧代价；每条行为模式都须为不同的触发—行动—风险/后果，至少约 24 个中文字符，禁止用标签或重复形容词凑数。新地点的 fields 至少提供 name，并尽量提供 description、atmosphere、visualTags、connectedTo。',
    '若项目中有未揭名角色，只有在开篇确实需要时才安排可靠揭名；揭名所在 beat 必须清楚写出“代称自称档案姓名”或证据充分的可靠指认，之前只能使用代称。安排揭名的方向必须附带 kind=character、targetId 为该角色精确 ID、risk=low、operations=[{op:"reveal-identity"}] 的 artifactUpdates；未安排可靠揭名时不得附带该补丁。',
    "不要生成正文。",
  ].join("\n");
}
