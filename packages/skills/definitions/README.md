# KamiNoval 内置创作 Skills

这里保存应用运行时加载的 Markdown Skill。每个 Skill 由前置元数据和正文构成：

- 元数据描述标识、标签、任务类型和所需工具；
- 正文是传递给模型的执行规则；
- 规则只描述 KamiNoval 的创作体验，不引用外部项目、角色或工作流。

代码负责选择 Skill、装配项目上下文和校验输出；不要把生成规则重新写回 TypeScript。

小说 Agent 会共同加载 shared/story-principles.md；它保持作者优先、资料分层、题材可选和证据化审校的基础行为。

`genres/` 是可多选的题材能力包。项目只会加载作者明确启用的能力包；它们提供任务相关的关注点和审校问题，始终低于作者指令、已确认项目资料与当前文风。

每个能力包还包含 `avoidances.md`。其中使用 `hard-conflict`、`high-risk` 和 `author-choice` 三档，区分项目事实冲突、常见失效写法与纯作者偏好；它们不会形成未经作者确认的内容禁令。
