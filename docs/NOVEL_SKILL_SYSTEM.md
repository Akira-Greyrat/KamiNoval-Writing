# Novel Skill 系统设计

## 目标

Novel Skill 系统用于在通用大模型之上提供“小说创作专用优化层”。  
系统不直接把一次用户请求原样发给模型，而是根据创作阶段、项目结构、角色状态和场景目标，调用合适的 Skill 对输入进行组织、约束、增强和校验。

---

## 设计定位

产品不是单纯的“AI 写作聊天框”，而是：

- 雪花写作工作台
- 角色与世界设定管理器
- 场景推进与对话生成器
- 长篇一致性维护工具

Novel Skill 是把这些能力连接起来的中间层。

---

## 设计原则

1. Skill 可组合  
   单个 Skill 只负责一类明确任务。

2. Skill 可配置  
   不同题材、风格、平台倾向可通过配置覆盖默认行为。

3. Skill 依赖项目上下文  
   Skill 的输入必须能读取角色、场景、雪花阶段和叙事结构。

4. Skill 输出可被审阅  
   任何生成结果都应是“可编辑建议”，而不是直接不可追踪地写入项目。

5. Skill 高于 Prompt  
   Prompt 只是 Skill 的执行细节；Skill 才是产品层能力单元。

---

## 系统分层

```mermaid
graph TD
    UI[用户操作]
    TASK[创作任务]
    ENGINE[Novel Skill Engine]
    REGISTRY[Skill Registry]
    CONTEXT[Project Context Assembler]
    PROMPT[Prompt Composer]
    PROVIDER[AI Provider Layer]
    REVIEW[Result Review / Validation]

    UI --> TASK
    TASK --> ENGINE
    ENGINE --> REGISTRY
    ENGINE --> CONTEXT
    ENGINE --> PROMPT
    PROMPT --> PROVIDER
    PROVIDER --> REVIEW
```

---

## Skill 分类

### 一、结构生成类

用于从抽象到具体推进故事结构。

- `snowflake_expand`
- `synopsis_refine`
- `scene_breakdown`
- `branch_path_generator`

### 二、角色塑造类

- `character_consistency`
- `motivation_sharpen`
- `dialogue_voice_style`
- `relationship_tension_boost`

### 三、场景推进类

- `scene_conflict_intensify`
- `scene_goal_alignment`
- `dialogue_turn_planner`
- `subtext_enhancer`

### 四、校验分析类

- `setting_conflict_check`
- `foreshadow_audit`
- `pacing_review`
- `arc_continuity_check`

### 五、导出整理类

- `outline_cleanup`
- `chapter_summary_pack`
- `export_polish`

---

## MVP 建议首批 Skill

第一版建议只做 5 个核心 Skill：

1. `snowflake_expand`  
   用于雪花法 1-7 阶段推进与扩写建议

2. `character_consistency`  
   用于保持角色说话方式、目标与动机一致

3. `dialogue_voice_style`  
   用于生成更符合角色标签的对话

4. `scene_conflict_intensify`  
   用于提升场景张力，避免“平铺直叙”

5. `setting_conflict_check`  
   用于发现前后设定不一致、角色行为冲突与信息矛盾

---

## Skill 生命周期

```mermaid
sequenceDiagram
    participant U as 用户
    participant APP as 应用层
    participant ENGINE as Skill Engine
    participant CTX as Context Assembler
    participant MODEL as Provider Layer
    participant VALID as Validator

    U->>APP: 发起任务
    APP->>ENGINE: 指定 skill + 参数
    ENGINE->>CTX: 收集项目上下文
    CTX-->>ENGINE: 返回结构化上下文
    ENGINE->>ENGINE: 生成 skill 执行计划
    ENGINE->>MODEL: 提交 prompt
    MODEL-->>ENGINE: 返回结果
    ENGINE->>VALID: 执行格式/一致性检查
    VALID-->>ENGINE: 返回检查结果
    ENGINE-->>APP: 输出建议结果
```

---

## 输入上下文结构

每个 Skill 不应直接面对原始项目数据，而应由 Context Assembler 提供标准化上下文。

### 示例

```json
{
  "project": {
    "name": "Great Novel",
    "genre": "steampunk mystery"
  },
  "snowflake": {
    "current_stage": 4,
    "stage_outputs": {}
  },
  "characters": [
    {
      "name": "Elias Thorne",
      "personality": "克制、执拗、背负愧疚",
      "flavor_tags": ["冷静", "压抑", "理性"],
      "motivation": "阻止钟楼崩塌"
    }
  ],
  "scene": {
    "title": "Abandoned Clock Tower",
    "conflict": "复仇与真相的冲突",
    "goals": ["逼问真相"],
    "constraints": ["不能直接动手"]
  }
}
```

---

## Skill 接口建议

```ts
interface NovelSkillInput {
  skillId: string
  context: ProjectContext
  params?: Record<string, unknown>
  modelPresetId?: string
}

interface NovelSkillOutput {
  content: string
  structured?: Record<string, unknown>
  warnings?: string[]
  suggestedNextActions?: string[]
  trace?: {
    skillId: string
    model: string
    provider: string
  }
}
```

---

## Skill 配置模型

建议把 Skill 配置做成可数据化对象，而不是把逻辑散落在 UI 代码里。

### SkillDefinition

- `id`
- `name`
- `category`
- `description`
- `input_schema`
- `output_schema`
- `default_model_preset_id`
- `prompt_template_id`
- `validator_ids`

### SkillPreset

- `id`
- `name`
- `target_genre`
- `tone_preferences`
- `platform_style`
- `enabled_skill_ids`

### PromptTemplate

- `id`
- `system_template`
- `user_template`
- `variables`

---

## 与现有数据模型的关系

Novel Skill 系统需要直接读取并消费以下现有对象：

- `SnowflakeData`
- `Character`
- `Period`
- `Relationship`
- `Location`
- `Scene`
- `NarrativeGraph`

建议在现有数据模型基础上增加：

### SkillExecutionRecord

- `id`
- `skill_id`
- `target_entity_type`
- `target_entity_id`
- `provider`
- `model`
- `input_snapshot`
- `output_snapshot`
- `created_at`

### SkillPreference

- `project_id`
- `enabled_skill_ids`
- `preferred_style`
- `preferred_model_preset_ids`

---

## 校验与审阅机制

Novel Skill 的结果必须经过最少一层审阅。

### 审阅原则

- 不直接覆盖用户原文
- 默认以“建议”、“对比稿”、“候选结果”呈现
- 支持一键采纳、局部采纳、重新生成

### 校验方式

- JSON 结构校验
- 字数范围检查
- 角色名引用检查
- 设定冲突扫描
- 场景目标对齐检查

---

## 题材化与平台化

这是未来的重要商业价值点。

Skill 不仅能做“通用小说优化”，还可以继续演化为：

- 男频网文节奏预设
- 女频情感推进预设
- 日轻对话与人物反应预设
- 悬疑推理伏笔审查预设
- 多线史诗群像预设

这样可以支撑后续的高级版、风格包与专业模板市场。

---

## 为什么 Skill 是护城河

用户自己可以更换模型，但很难自己稳定复现以下能力组合：

- 雪花法阶段化推进
- 角色一致性约束
- 场景冲突强化
- 伏笔与设定校验
- 叙事网络辅助生成

因此，Novel Skill 系统才是产品最核心的差异化资产。

---

## 实现建议

### 第一阶段

- 以配置驱动方式定义 Skill
- 每个 Skill 只调用一次模型
- 结果以建议卡片形式展示

### 第二阶段

- 增加多步 Skill Pipeline
- 增加题材预设
- 增加自动校验器

### 第三阶段

- 开放自定义 Skill 模板
- 开放 Skill Marketplace
- 支持团队共享 Skill

---

## 结论

Novel Skill 系统是本产品从“通用模型调用器”升级为“小说创作专业工具”的关键。  
架构上应将 Skill 抽象为独立能力层，使其既能消费项目上下文，又能在多供应商模型之上保持稳定、可配置、可审阅的输出。
