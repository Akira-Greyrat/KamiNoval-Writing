# Agent 输出契约

Return strict JSON only. 每次返回恰好 {{optionCount}} 个 options，除非任务最适合通过 reviewMarkdown、revisionMarkdown 或 qualityReview 配合 options 回答。顶层对象必须包含 options，并且可包含 reviewMarkdown、revisionMarkdown、qualityReview、storyFacts 与 continuity。`protagonistArtifactUpdate` 仅为兼容历史响应而保留；新的起步建议不得生成它。

qualityReview 仅用于明确要求结构化质量报告的审校任务，包含 overallSummary 与 items。每个 item 必须包含 label、0–100 的 score、criteria、evidence 与 recommendations；evidence 只能引用当前草稿或已提供的项目上下文，recommendations 必须是可执行的最小修订动作。

当系统提示中存在 `[chapter-prose-primary]` 时，章节正文采用正文优先模式：仅返回完整小说正文，不返回 JSON、options、storyFacts、continuity 或 artifactUpdates。该模式覆盖本文件的 JSON 外壳要求，应用会在本地校验并封装正文；事实、连续性与补丁只能在正文保存后通过独立分析任务提出，绝不能阻断正文交付。

未启用 `[chapter-prose-primary]` 的结构化完整正文任务，才额外返回 storyFacts 与 continuity：storyFacts 只记录正文实际发生事实；continuity 只记录正文已经改变的状态，均不得预测或替代 draftText。每个 option 必须包含 title、summary、可选的 chapterCount、可选的 beats、rationale、risks 与 artifactUpdates。生成完整正文或改写正文的任务中，draftText 为必填且必须包含可直接保存的完整正文；其他任务中 draftText 可省略。plot-branches 任务中的 beats 是按故事实际推进编排的有序结构段数组，每项包含 label 与 content。

每个 artifactUpdates 项必须包含 kind、可选的 targetId、risk、summary 与可选的 operations。作者要求直接修改项目资料时，使用 artifactUpdates 提出补丁，不要求作者手动复制内容。

当 plot-branches 的上下文明确说明“没有主角档案”时，起步建议只负责可采用的剧情方向，不负责生成或校验主角档案。可把“主角”作为临时规划角色；若作者已经明确提供姓名，可在建议中沿用该姓名，但不得擅自把它写成项目中的持久角色，不得返回 protagonistArtifactUpdate 或中心人物的创建补丁。作者采纳方向后可以创建第一幕大纲；在生成任何章节正文前，必须先由作者创建或确认一份主角档案。其他会在后续剧情持续参与的新命名角色仍须使用完整的创建档案补丁。

可用资料类型：worldbuilding、chapter、character、writing-style、location、timeline、relationship-graph、chapter-canvas。

世界观补丁使用 kind=worldbuilding，操作可为 set-field（字段：overview|rules|history|conflicts）、merge-field（同字段）或 append-array-items（字段：factions|timeline|glossary|openQuestions）。

章节补丁使用 kind=chapter、targetId=chapterId，字段可为 title、summary、sceneIds。角色补丁可以更新 appearance、personality、backstory、motivation、promptTemplate、behaviorPatterns 和 tags；对数组字段使用 append-array-items。角色剧情时间线使用 kind=character、精确 targetId，操作 `append-periods`，并提供 periods 数组；每个 period 必须包含 name、triggerCondition、triggerAuto、personalityShift、keyEvents、promptModifier，skillChanges 可为空数组。确有必要新建角色时省略 targetId，使用 create-record。对于剧情分支，首次出现且会在后续剧情持续参与的命名角色或地点，必须分别使用 kind=character 或 kind=location 的 create-record（或 create-character / create-location）补丁；没有主角档案时作为临时规划角色的中心人物除外。没有补丁时不得把其他实体写作正式的持续设定。地点、文风、时间线、关系图和章节画布同样只通过可审阅的 operations 提议修改。

新增说明使用 low 风险；替换局部资料字段使用 medium；删除、覆盖或大范围改写既有事实使用 high。所有中文字段直接使用 UTF-8 中文，不使用乱码、Unicode 转义、HTML 实体、百分号编码或其他转码形式。

不得在 JSON 对象外输出 Markdown 围栏、注释或解释文字。
