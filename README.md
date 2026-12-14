<p align="center">
  <img src="apps/web/public/kaminoval-icon.png" width="92" alt="KamiNoval 图标" />
</p>

<h1 align="center">KamiNoval</h1>

<p align="center"><strong>免费开源的本地小说创作工具</strong></p>

<p align="center">
  创作者主导，人工智能辅助。把世界观、人物、长线、章节与正文放在同一条可持续的写作工作流中。
</p>

<p align="center">
  <a href="apps/desktop/README.md">桌面端文档</a> ·
  <a href="docs/README.md">全部文档</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-1f6feb?style=flat-square" alt="MIT" />
  <img src="https://img.shields.io/badge/desktop-Tauri%202-24c8a5?style=flat-square" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/web-Next.js%2015-111827?style=flat-square" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/package%20manager-pnpm-f69220?style=flat-square" alt="pnpm" />
</p>

<br />

## 为长篇创作而设计

KamiNoval 不替作者决定故事。它让作者自己设定题材、世界、人物与结局，并在每一次生成、确认和写作之后，把新发生的事实积累为下一步可用的上下文。

| ✦ 从灵感开始 | ⌘ 让设定可追溯 | ◌ 让故事走向结局 |
| --- | --- | --- |
| 通过 AI 对话整理世界观、冲突、人物动机与起步建议，然后生成第一幕。 | 角色、地点、资料、章节摘要与连续性状态持续更新，避免设定在长篇中失效。 | 用篇幅契约、终局目标、必回收线索与多条叙事线，约束每一幕的推进方向。 |

## 核心工作流

```mermaid
flowchart LR
  A[新建项目] --> B[设定世界观与资料]
  B --> C[剧情树起步建议]
  C --> D[故事目标与终局]
  D --> E[生成幕大纲]
  E --> F[质量检测 / 世界观更新]
  F --> G[连续性确认]
  G --> H[确认大纲并生成正文]
  H --> I[沉淀事实与长期记忆]
  I --> E
```

## 你可以用它做什么

- 🧭 **从灵感到第一幕**：通过起步建议、世界观对话、小说类别和故事目标，建立可执行的首幕大纲。
- 🧵 **长篇不写崩**：管理主线、情感线、世界观线，以及支线、伏笔线、线索线等跨幕叙事线。
- ✅ **连续性可确认**：在确认幕大纲和生成正文前，检查事实提交、角色地点档案、未回收线索与终局约束。
- 📚 **设定会积累**：剧情推进后，可将新事实、新实体、世界观变化和章节摘要同步回项目资料与长期记忆。
- **本地资源库**支持跨项目复用角色、地点、文风和世界观，在本机导入、收藏和导出 JSON 文件。

## 快速开始

KamiNoval 无需注册、激活或购买会员。写作、角色绘图、剧情树、质量报告、修订和项目导出均开放。手动写作无需配置模型。

使用 Node.js 24 和 pnpm 11.7.0，在仓库根目录运行以下命令。

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

打开 [项目工作台](http://127.0.0.1:3000/projects)，新建或导入项目。Windows 用户可参考[桌面版说明](apps/desktop/README.md)运行 `pnpm desktop:dev` 或自行打包。开源版不连接原有账号、支付或自动更新服务。

### AI 和本地数据

- 在「设置」中选择模型服务、填写自己的 API Key 和模型名称。提示词和相关创作上下文会发送给选定的服务商。生成章节后的自动审校和修订也可能产生额外请求。费用由服务商决定。
- Web 版默认将工作区保存在仓库根目录的 `data/`，可在启动前设置环境变量 `KAMINOVAL_DATA_DIR` 指向其他绝对路径。工作区可能包含模型密钥、正文、附件和会话记录，请单独备份并妥善保管。
- 服务默认监听 `127.0.0.1`，面向本机单用户使用。请勿直接暴露到公网或共享网络。
- 首次启动时，空白 SQLite 工作区会创建唯一的示例项目《雾铜钟塔》，包含 11 章正文、角色、地点、世界观和剧情大纲。示例没有模型配置、对话记录或私人附件。删除后不会自动恢复，已有工作区也不会被覆盖。
- 自定义字体可放入工作区的 `fonts/` 目录。源码不附带个人字库。

## 开发与验证

| 目录 | 用途 |
| --- | --- |
| `apps/web` | Next.js 写作工作台和本地 API |
| `apps/desktop` | Tauri 2 桌面窗口、文件操作与本地服务 |
| `packages/` | 领域模型、存储、导出、模型适配、写作技能和 UI |

```sh
pnpm test
pnpm exec turbo run typecheck --filter=!@kaminoval/desktop
pnpm --filter @kaminoval/web build
pnpm --filter @kaminoval/web start
```

## 许可证

项目采用 [MIT](LICENSE)。第三方依赖和资源各自遵循其许可，项目画布使用 tldraw。发布前请核对所用版本及分发场景的授权条件。
