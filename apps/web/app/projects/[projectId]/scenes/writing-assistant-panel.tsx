"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import {
  CheckIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ClipboardIcon,
  FileTextIcon,
  ListBulletIcon,
  CubeIcon,
  PaperPlaneIcon,
  Pencil1Icon,
  QuoteIcon,
  StopIcon,
} from "@radix-ui/react-icons";
import { Select } from "radix-ui";

import {
  formatContextWindowLabel,
  listAiModelProfiles,
  resolveAiModelProfile,
} from "../../../../lib/ai/model-profiles";
import type { NovelAgentTaskType } from "@kaminoval/domain";
import {
  isSupportedAiProvider,
  type AiModelCapabilitySnapshot,
  type SupportedAiProvider,
} from "@kaminoval/providers";
import type { WritingAssistantSkillId } from "../../../../lib/ai/skill-registry";

export interface AssistantPendingPatch {
  id: string;
  label?: string;
  risk: "high" | "low" | "medium";
  status: "applied" | "proposed" | "rejected" | "skipped";
  summary: string;
  uiId?: string;
}

export interface AssistantPendingUpdates {
  patches: AssistantPendingPatch[];
  status?: "applied" | "rejected";
  taskId: string;
}

export interface AssistantAppliedUpdate {
  id: string;
  label: string;
  status: "applied";
  summary: string;
}

export interface AssistantMessage {
  appliedUpdates?: AssistantAppliedUpdate[];
  content: string;
  id: string;
  meta?: string;
  pendingUpdates?: AssistantPendingUpdates;
  role: "assistant" | "error" | "user";
  thinking?: {
    status: "done" | "error" | "pending";
    steps: string[];
    title?: string;
  };
}

type AssistantProvider = SupportedAiProvider;
type AssistantEffortLevel = "auto" | "high" | "low" | "medium" | "off";

interface AssistantSettingsStatus {
  activeModel?: string;
  activeProvider?: AssistantProvider;
  reasoningEffort?: string;
}

interface AssistantModelCatalogItem {
  contextWindowTokens?: number;
  id: string;
  label: string;
  provider: AssistantProvider;
  source: "fallback" | "remote";
  supportsReasoning: boolean;
  supportsSkillInvocation: boolean;
}

interface AssistantModelCatalogResponse {
  catalog?: {
    models?: AssistantModelCatalogItem[];
    source?: "fallback" | "remote";
  };
}

interface QuickAssistantPrompt {
  action: "continue" | "outline" | "polish" | "summarize";
  description: string;
  prompt: string;
  skillId: WritingAssistantSkillId;
  title: string;
}

interface NovelAgentQuickAction {
  description: string;
  prompt: string;
  taskType: NovelAgentTaskType;
  title: string;
}

interface ComposerAttachment {
  content?: string;
  id: string;
  name: string;
  size: number;
  type: string;
}

interface SlashCommand {
  description: string;
  id: string;
  prompt: string;
  skillId?: WritingAssistantSkillId;
  title: string;
}

interface WritingAssistantPanelProps {
  assistantCapabilities?: AiModelCapabilitySnapshot | null;
  assistantMessages: AssistantMessage[];
  assistantModel: string;
  assistantPrompt: string;
  assistantProvider: AssistantProvider;
  className?: string;
  isAssistantPending: boolean;
  latestAssistantReply?: AssistantMessage;
  sceneTitle: string;
  isNovelAgentPending?: boolean;
  showQuickActions?: boolean;
  onAssistantModelChange: (value: string) => void;
  onAssistantPromptChange: (value: string) => void;
  onAssistantProviderChange: (value: AssistantProvider) => void;
  activeAssistantSessionId?: string | null;
  assistantSessions?: Array<{
    id: string;
    messageCount: number;
    title: string;
    updatedAt: string;
  }>;
  onArchiveSession?: () => void | Promise<void>;
  onCreateSession?: () => void;
  onSelectSession?: (sessionId: string) => void;
  onClearMessages: () => void;
  onInsertLatestReply: () => void;
  onNovelAgentTask?: (input: {
    prompt: string;
    taskType: NovelAgentTaskType;
  }) => void;
  onQuickPrompt: (input: {
    action: QuickAssistantPrompt["action"];
    prompt: string;
    skillId: WritingAssistantSkillId;
  }) => void;
  onStopAssistant: () => void;
  onSubmitPrompt: (
    prompt?:
      | string
      | {
          displayPrompt?: string;
          prompt: string;
          skillId?: WritingAssistantSkillId;
        },
  ) => void;
}

const CURATED_MODEL_OPTIONS = listAiModelProfiles();
const QUICK_ASSISTANT_PROMPTS: QuickAssistantPrompt[] = [
  {
    action: "summarize",
    description: "整理情节、冲突和待补内容。",
    prompt:
      "请总结当前文档，列出这一场景已经完成的内容、核心冲突和下一步需要补强的地方。",
    skillId: "summarize-scene",
    title: "总结当前文档",
  },
  {
    action: "outline",
    description: "整理标题、推进和情绪变化。",
    prompt:
      "基于当前内容，整理一个清晰的大纲，包含段落推进、情绪变化和下一步落笔重点。",
    skillId: "outline-scene",
    title: "找一个大纲",
  },
  {
    action: "polish",
    description: "压紧句子，突出犹豫与危险。",
    prompt: "请润色当前正文，让句子更紧凑，突出角色的犹豫与场景的危险。",
    skillId: "polish-selection",
    title: "润色选中文本",
  },
  {
    action: "continue",
    description: "沿着当前气口继续往下写。",
    prompt: "请直接续写当前场景，保持当前叙事视角、语气和张力。",
    skillId: "continue-scene",
    title: "续写当前场景",
  },
] as const;

const NOVEL_AGENT_ACTIONS: NovelAgentQuickAction[] = [
  {
    description: "整理当前角色、文风与世界观，形成可选择的剧情树起点。",
    prompt:
      "请基于当前项目已经收集的角色、文风、世界观、地点和关系，整理出 3 个可用于启动剧情树的方向。每个方向说明它利用了哪些已有资料、当前压力、第一处关键选择、将延续的疑问，以及仍由我决定的部分。题材只可作为可选参考，不能替我规定情节或写法。",
    taskType: "shape-story",
    title: "整理创作资料",
  },
  {
    description: "产出多条可比较的发展路线，并可更新项目档案。",
    prompt:
      "请基于当前场景和项目上下文，生成 3 个后续剧情分支，每个分支说明推进逻辑、风险和可直接落笔的片段。",
    taskType: "plot-branches",
    title: "生成剧情分支",
  },
  {
    description: "按当前项目风险自动挑选 2–4 个重点维度审校。",
    prompt:
      "请审校当前草稿。请优先处理本次审校计划选出的风险维度；每项结论给出证据、影响和最小修订建议。若没有可靠问题，请明确通过，不要为凑数量臆造缺陷。",
    taskType: "review-draft",
    title: "审校",
  },
  {
    description: "结合选中文本或全文生成可替换的修订稿。",
    prompt:
      "请修订当前草稿，保留叙事视角与关键信息，增强节奏、张力和人物行动的清晰度。",
    taskType: "revise-draft",
    title: "修订",
  },
] as const;

const SLASH_COMMANDS: SlashCommand[] = [
  {
    description: "调用项目上下文，整理当前文档的冲突与待补内容。",
    id: "summarize",
    prompt:
      "请总结当前文档，列出这一场景已经完成的内容、核心冲突和下一步需要补强的地方。",
    skillId: "summarize-scene",
    title: "/总结",
  },
  {
    description: "根据当前场景整理推进、情绪变化与下一步落笔重点。",
    id: "outline",
    prompt:
      "基于当前内容，整理一个清晰的大纲，包含段落推进、情绪变化和下一步落笔重点。",
    skillId: "outline-scene",
    title: "/大纲",
  },
  {
    description: "结合当前正文，以更紧凑的节奏润色选中的文本。",
    id: "polish",
    prompt: "请润色当前正文，让句子更紧凑，突出角色的犹豫与场景的危险。",
    skillId: "polish-selection",
    title: "/润色",
  },
  {
    description: "沿着当前视角、语气和张力继续写作。",
    id: "continue",
    prompt: "请直接续写当前场景，保持当前叙事视角、语气和张力。",
    skillId: "continue-scene",
    title: "/续写",
  },
  {
    description: "查看当前助手已接入的写作技能及其适用场景。",
    id: "skills",
    prompt: "请列出当前可用的写作技能，并说明每项技能适合解决什么创作问题。",
    title: "/skills",
  },
  {
    description:
      "使用项目上下文工具，检查当前项目可读取的角色、地点和章节资料。",
    id: "mcp",
    prompt:
      "请使用当前可用的项目上下文工具，概览可读取的角色、地点、世界观与章节资料，并说明接下来可以如何协助我。",
    title: "/mcp",
  },
  {
    description: "查看当前可用的插件与外部能力；未接入的能力会明确标注。",
    id: "plugins",
    prompt:
      "请说明当前助手已启用的插件、技能与外部能力；若某项能力尚未接入，请明确说明而不要假设可用。",
    title: "/plugins",
  },
];

function AttachmentIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d="M8.4 12.8 14 7.2a3.1 3.1 0 0 1 4.4 4.4l-7.3 7.3a4.6 4.6 0 0 1-6.5-6.5l7-7" />
    </svg>
  );
}

function joinClassNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function quickPromptIcon(action: QuickAssistantPrompt["action"]) {
  if (action === "outline") {
    return <ListBulletIcon />;
  }

  if (action === "polish") {
    return <QuoteIcon />;
  }

  if (action === "continue") {
    return <ArrowRightIcon />;
  }

  return <FileTextIcon />;
}

function novelAgentIcon(taskType: NovelAgentTaskType) {
  if (taskType === "plot-branches" || taskType === "shape-story") {
    return <ListBulletIcon />;
  }

  if (taskType === "revise-draft") {
    return <Pencil1Icon />;
  }

  return <FileTextIcon />;
}

function createMessagePreview(message: AssistantMessage) {
  const normalized = message.content.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "空消息";
  }

  return normalized.length > 86 ? `${normalized.slice(0, 84)}...` : normalized;
}

function ArchiveOutlineIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d="M5 8.5h14v9.1a1.9 1.9 0 0 1-1.9 1.9H6.9A1.9 1.9 0 0 1 5 17.6Z" />
      <path d="M4 5.2h16v3.3H4Z" />
      <path d="M9.3 12.4h5.4" />
    </svg>
  );
}

function getLatestAssistantMessageId(messages: AssistantMessage[]) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];

    if (message?.role === "assistant") {
      return message.id;
    }
  }

  return null;
}

function createControlledPrompt({
  effortLevel,
  prompt,
}: {
  effortLevel: string;
  prompt: string;
}) {
  return [
    "<assistant_controls>",
    `<effort>${effortLevel}</effort>`,
    "</assistant_controls>",
    "<interaction_protocol>",
    '当任务存在会显著改变创作方向、范围、结构或不可逆修改时，不要自行替用户决定。请先用 <kaminoval-options title="需要确认的方向"> 包裹 2-4 个选项，每行格式为 - 选项名称 | 简短影响说明，然后停止并等待用户选择。其他普通问题直接回答。',
    "</interaction_protocol>",
    "",
    prompt,
  ].join("\n");
}

function parseChoiceRequest(content: string) {
  const matched =
    /<kaminoval-options(?:\s+title="([^"]+)")?\s*>([\s\S]*?)<\/kaminoval-options>/iu.exec(
      content,
    );

  if (!matched) {
    return null;
  }

  const options = matched[2]
    .split(/\r?\n/u)
    .map((line) => /^\s*-\s*(.+?)(?:\s*\|\s*(.+))?\s*$/u.exec(line))
    .filter((line): line is RegExpExecArray => Boolean(line))
    .slice(0, 4)
    .map((line) => ({
      description: line[2]?.trim() ?? "",
      label: line[1].trim(),
    }));

  if (options.length === 0) {
    return null;
  }

  return {
    content: content
      .replace(matched[0], "")
      .replace(/\n{3,}/gu, "\n\n")
      .trim(),
    options,
    title: matched[1]?.trim() || "需要确认的方向",
  };
}

function createAttachmentContext(attachments: ComposerAttachment[]) {
  if (attachments.length === 0) {
    return "";
  }

  return [
    "",
    "<attachments>",
    ...attachments.map((attachment) =>
      [
        `<file name="${attachment.name}" type="${attachment.type || "unknown"}" size="${attachment.size}">`,
        attachment.content ||
          "此附件不是文本格式；请根据文件名与类型向用户确认下一步处理方式。",
        "</file>",
      ].join("\n"),
    ),
    "</attachments>",
  ].join("\n");
}

function normalizeEffortLevel(value: unknown): AssistantEffortLevel {
  return value === "off" ||
    value === "low" ||
    value === "medium" ||
    value === "high"
    ? value
    : "auto";
}

function effortLabel(value: AssistantEffortLevel) {
  return {
    auto: "自动",
    high: "高",
    low: "低",
    medium: "中",
    off: "关闭",
  }[value];
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/gu;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];

    if (token.startsWith("**")) {
      parts.push(
        <strong key={`${match.index}-strong`}>{token.slice(2, -2)}</strong>,
      );
    } else {
      parts.push(<code key={`${match.index}-code`}>{token.slice(1, -1)}</code>);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function looksLikeMarkdown(content: string) {
  return /(^|\n)(#{1,4}\s|[-*]\s|\d+\.\s|```|>\s)|\*\*[^*]+\*\*|`[^`]+`/u.test(
    content,
  );
}

function renderMarkdownContent(content: string) {
  const lines = content.split(/\r?\n/u);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let codeLines: string[] = [];
  let inCode = false;

  function flushList(key: string) {
    if (listItems.length === 0) {
      return;
    }

    blocks.push(
      <ul key={key}>
        {listItems.map((item, index) => (
          <li key={`${key}-${index}`}>{renderInlineMarkdown(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  }

  function flushCode(key: string) {
    if (codeLines.length === 0) {
      return;
    }

    blocks.push(
      <pre key={key}>
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
    codeLines = [];
  }

  lines.forEach((line, index) => {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        flushCode(`code-${index}`);
        inCode = false;
      } else {
        flushList(`list-before-code-${index}`);
        inCode = true;
      }
      return;
    }

    if (inCode) {
      codeLines.push(line);
      return;
    }

    const trimmed = line.trim();

    if (!trimmed) {
      flushList(`list-${index}`);
      return;
    }

    const heading = /^(#{1,4})\s+(.+)$/u.exec(trimmed);

    if (heading) {
      flushList(`list-before-heading-${index}`);
      const level = Math.min(4, heading[1].length);
      const HeadingTag = `h${level}` as keyof JSX.IntrinsicElements;
      blocks.push(
        <HeadingTag key={`heading-${index}`}>
          {renderInlineMarkdown(heading[2])}
        </HeadingTag>,
      );
      return;
    }

    const list =
      /^[-*]\s+(.+)$/u.exec(trimmed) ?? /^\d+\.\s+(.+)$/u.exec(trimmed);

    if (list) {
      listItems.push(list[1]);
      return;
    }

    flushList(`list-before-p-${index}`);
    blocks.push(<p key={`p-${index}`}>{renderInlineMarkdown(trimmed)}</p>);
  });

  flushList("list-final");
  flushCode("code-final");

  return <div className="kv-writing-assistant__markdown">{blocks}</div>;
}

function renderMessageContent(
  content: string,
  onChoiceSelect?: (option: { description: string; label: string }) => void,
) {
  const choiceRequest = parseChoiceRequest(content);
  const visibleContent = choiceRequest?.content ?? content;
  const body = !looksLikeMarkdown(visibleContent) ? (
    <p>{visibleContent}</p>
  ) : (
    renderMarkdownContent(visibleContent)
  );

  if (!choiceRequest) {
    return body;
  }

  return (
    <>
      {visibleContent ? body : null}
      <section
        className="kv-writing-assistant__choice-card"
        aria-label={choiceRequest.title}
      >
        <div className="kv-writing-assistant__choice-title">
          {choiceRequest.title}
        </div>
        <p>请选择一个方向，助手会据此继续推进。</p>
        <div
          className="kv-writing-assistant__choice-options"
          role="radiogroup"
          aria-label={choiceRequest.title}
        >
          {choiceRequest.options.map((option) => (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked="false"
              onClick={() => onChoiceSelect?.(option)}
            >
              <span aria-hidden="true" />
              <strong>{option.label}</strong>
              {option.description ? <em>{option.description}</em> : null}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

export function WritingAssistantPanel({
  assistantCapabilities,
  assistantMessages,
  assistantModel,
  assistantPrompt,
  assistantProvider,
  className,
  isAssistantPending,
  isNovelAgentPending = false,
  latestAssistantReply,
  sceneTitle,
  showQuickActions = true,
  onAssistantModelChange,
  onAssistantPromptChange,
  onAssistantProviderChange,
  onArchiveSession,
  onInsertLatestReply,
  onNovelAgentTask,
  onStopAssistant,
  onSubmitPrompt,
}: WritingAssistantPanelProps) {
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());
  const archiveNoticeTimerRef = useRef<number | null>(null);
  const initializedMessagesRef = useRef(false);
  const focusedAssistantMessageIdRef = useRef<string | null>(null);
  const [effortLevel, setEffortLevel] = useState<AssistantEffortLevel>("auto");
  // The action tray contains many choices; start compact so a reopened
  // assistant returns focus to the conversation and composer.
  const [quickActionsCollapsed, setQuickActionsCollapsed] = useState(true);
  const [stagedSkillId, setStagedSkillId] = useState<
    WritingAssistantSkillId | undefined
  >();
  const [stagedNovelAgentTaskType, setStagedNovelAgentTaskType] = useState<
    NovelAgentTaskType | undefined
  >();
  const [displayedAssistantContent, setDisplayedAssistantContent] = useState<
    Record<string, string>
  >({});
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [syncedModelOptions, setSyncedModelOptions] = useState<
    AssistantModelCatalogItem[]
  >([]);

  const activeModelProfile = useMemo(
    () => resolveAiModelProfile(assistantModel, assistantProvider),
    [assistantModel, assistantProvider],
  );
  const providerModelOptions = useMemo(() => {
    const remoteOptions = syncedModelOptions
      .filter((entry) => entry.provider === assistantProvider)
      .map((entry) => ({
        description: undefined,
        id: entry.id,
        label: entry.label || entry.id,
      }));
    const options =
      remoteOptions.length > 0
        ? remoteOptions
        : CURATED_MODEL_OPTIONS.filter(
            (entry) => entry.provider === assistantProvider,
          ).map((entry) => ({
            description: entry.description,
            id: entry.id,
            label: entry.label,
          }));
    const activeOption = options.find((option) => option.id === assistantModel);

    return activeOption
      ? options
      : [
          {
            description:
              remoteOptions.length > 0
                ? undefined
                : activeModelProfile?.description,
            id: assistantModel,
            label: assistantModel,
          },
          ...options,
        ];
  }, [
    activeModelProfile,
    assistantModel,
    assistantProvider,
    syncedModelOptions,
  ]);
  const effortOptions: AssistantEffortLevel[] = [
    "auto",
    "off",
    "low",
    "medium",
    "high",
  ];
  const contextWindowTokens =
    assistantCapabilities?.contextWindowTokens ??
    activeModelProfile?.contextWindowTokens ??
    128_000;
  const activeModelLabel =
    providerModelOptions.find((option) => option.id === assistantModel)
      ?.label ?? assistantModel;

  useEffect(() => {
    let cancelled = false;

    const syncAssistantSettings = () => {
      void fetch("/api/settings/ai/status", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) {
            return;
          }

          const settings = (await response.json()) as AssistantSettingsStatus;
          if (cancelled) {
            return;
          }

          if (
            settings.activeProvider &&
            isSupportedAiProvider(settings.activeProvider)
          ) {
            onAssistantProviderChange(settings.activeProvider);
          }
          if (
            typeof settings.activeModel === "string" &&
            settings.activeModel.trim()
          ) {
            onAssistantModelChange(settings.activeModel);
          }
          setEffortLevel(normalizeEffortLevel(settings.reasoningEffort));

          const provider =
            settings.activeProvider &&
            isSupportedAiProvider(settings.activeProvider)
              ? settings.activeProvider
              : assistantProvider;
          const catalogResponse = await fetch(
            `/api/settings/ai/models?provider=${encodeURIComponent(provider)}`,
            { cache: "no-store" },
          );
          if (!catalogResponse.ok || cancelled) {
            return;
          }
          const catalog =
            (await catalogResponse.json()) as AssistantModelCatalogResponse;
          if (!cancelled && catalog.catalog?.models) {
            setSyncedModelOptions(catalog.catalog.models);

            const configuredModel = settings.activeModel?.trim();
            const replacementModel = catalog.catalog.models[0]?.id;
            const hasConfiguredModel = catalog.catalog.models.some(
              (model) => model.id === configuredModel,
            );

            // A successful upstream catalog is authoritative: if the saved model has
            // disappeared, immediately select and persist the first available model.
            if (
              catalog.catalog.source === "remote" &&
              configuredModel &&
              !hasConfiguredModel &&
              replacementModel
            ) {
              onAssistantModelChange(replacementModel);
              void fetch("/api/settings/ai", {
                body: JSON.stringify({
                  activeModel: replacementModel,
                  activeProvider: provider,
                }),
                headers: { "Content-Type": "application/json" },
                method: "PATCH",
              })
                .then((saveResponse) => {
                  if (saveResponse.ok) {
                    window.dispatchEvent(
                      new Event("kaminoval:ai-settings-changed"),
                    );
                  }
                })
                .catch(() => undefined);
            }
          }
        })
        .catch(() => undefined);
    };

    syncAssistantSettings();
    window.addEventListener(
      "kaminoval:ai-settings-changed",
      syncAssistantSettings,
    );
    window.addEventListener(
      "kaminoval:settings-changed",
      syncAssistantSettings,
    );

    return () => {
      cancelled = true;
      window.removeEventListener(
        "kaminoval:ai-settings-changed",
        syncAssistantSettings,
      );
      window.removeEventListener(
        "kaminoval:settings-changed",
        syncAssistantSettings,
      );
    };
  }, []);
  const estimatedContextTokens = useMemo(() => {
    const messageCharacters = assistantMessages.reduce(
      (total, message) => total + message.content.length,
      0,
    );
    return Math.ceil((messageCharacters + assistantPrompt.length) / 1.8);
  }, [assistantMessages, assistantPrompt]);
  const contextUsagePercent = useMemo(
    () =>
      Math.min(
        99,
        Math.max(
          1,
          Math.round((estimatedContextTokens / contextWindowTokens) * 100),
        ),
      ),
    [estimatedContextTokens, contextWindowTokens],
  );
  const slashQuery = assistantPrompt.trimStart().slice(1).trim().toLowerCase();
  const slashCommands = useMemo(
    () =>
      assistantPrompt.trimStart().startsWith("/")
        ? SLASH_COMMANDS.filter((command) =>
            `${command.title} ${command.description}`
              .toLowerCase()
              .includes(slashQuery),
          )
        : [],
    [assistantPrompt, slashQuery],
  );
  const messageIndexItems = useMemo(
    () =>
      assistantMessages
        .filter((message) => message.role === "user")
        .map((message, index) => ({
          id: message.id,
          index: index + 1,
          preview: createMessagePreview(message),
          role: message.role,
        })),
    [assistantMessages],
  );
  const latestAssistantMessageId = useMemo(
    () => getLatestAssistantMessageId(assistantMessages),
    [assistantMessages],
  );

  useEffect(() => {
    if (!initializedMessagesRef.current) {
      initializedMessagesRef.current = true;
      setDisplayedAssistantContent(
        Object.fromEntries(
          assistantMessages
            .filter((message) => message.role === "assistant")
            .map((message) => [message.id, message.content]),
        ),
      );
      return;
    }

    setDisplayedAssistantContent((current) => {
      let changed = false;
      const next = { ...current };
      const assistantIds = new Set(
        assistantMessages
          .filter((message) => message.role === "assistant")
          .map((message) => message.id),
      );

      for (const id of Object.keys(next)) {
        if (!assistantIds.has(id)) {
          delete next[id];
          changed = true;
        }
      }

      for (const message of assistantMessages) {
        if (message.role !== "assistant") {
          continue;
        }

        const existing = next[message.id];

        if (existing === undefined) {
          next[message.id] =
            message.id === latestAssistantMessageId && isAssistantPending
              ? ""
              : message.content;
          changed = true;
        } else if (existing.length > message.content.length) {
          next[message.id] = message.content;
          changed = true;
        }
      }

      return changed ? next : current;
    });
  }, [assistantMessages, isAssistantPending, latestAssistantMessageId]);

  useEffect(() => {
    const pendingAnimations = assistantMessages
      .filter((message) => message.role === "assistant")
      .filter(
        (message) =>
          (displayedAssistantContent[message.id] ?? "").length <
          message.content.length,
      );

    if (pendingAnimations.length === 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setDisplayedAssistantContent((current) => {
        const next = { ...current };
        let changed = false;

        for (const message of pendingAnimations) {
          const visible = next[message.id] ?? "";

          if (visible.length < message.content.length) {
            next[message.id] = message.content.slice(0, visible.length + 1);
            changed = true;
          }
        }

        return changed ? next : current;
      });
    }, 12);

    return () => window.clearInterval(timer);
  }, [assistantMessages, displayedAssistantContent]);

  useEffect(() => {
    if (!latestAssistantMessageId) {
      focusedAssistantMessageIdRef.current = null;
      return;
    }

    const element = messageRefs.current.get(latestAssistantMessageId);

    if (!element) {
      return;
    }

    element.scrollIntoView({ behavior: "smooth", block: "center" });

    if (focusedAssistantMessageIdRef.current !== latestAssistantMessageId) {
      focusedAssistantMessageIdRef.current = latestAssistantMessageId;
      window.setTimeout(() => element.focus({ preventScroll: true }), 80);
    }
  }, [assistantMessages, latestAssistantMessageId]);

  useEffect(() => {
    return () => {
      if (archiveNoticeTimerRef.current !== null) {
        window.clearTimeout(archiveNoticeTimerRef.current);
      }
    };
  }, []);

  async function copyAssistantMessage(message: AssistantMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      window.setTimeout(() => {
        setCopiedMessageId((current) =>
          current === message.id ? null : current,
        );
      }, 1400);
    } catch {
      setCopiedMessageId(null);
    }
  }

  function scrollToMessage(messageId: string) {
    messageRefs.current.get(messageId)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  async function addAttachments(files: FileList | null) {
    if (!files?.length) {
      return;
    }

    const nextAttachments = await Promise.all(
      Array.from(files)
        .slice(0, 4)
        .map(async (file) => {
          const canReadText =
            file.type.startsWith("text/") ||
            /\.(md|mdx|txt|json|csv|ts|tsx|js|jsx|py|rs|html|css)$/iu.test(
              file.name,
            );
          let content: string | undefined;

          if (canReadText && file.size <= 160_000) {
            try {
              content = (await file.text()).slice(0, 12_000);
            } catch {
              content = undefined;
            }
          }

          return {
            content,
            id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(16).slice(2)}`,
            name: file.name,
            size: file.size,
            type: file.type,
          } satisfies ComposerAttachment;
        }),
    );

    setAttachments((current) => [...current, ...nextAttachments].slice(0, 4));
  }

  async function archiveCurrentSession() {
    if (!onArchiveSession || isAssistantPending) {
      return;
    }

    await onArchiveSession();
    setArchiveNotice("会话已归档，已开始新对话");

    if (archiveNoticeTimerRef.current !== null) {
      window.clearTimeout(archiveNoticeTimerRef.current);
    }

    archiveNoticeTimerRef.current = window.setTimeout(() => {
      setArchiveNotice(null);
      archiveNoticeTimerRef.current = null;
    }, 3_000);
  }

  function selectSlashCommand(command: SlashCommand) {
    stageAssistantPrompt(
      command.prompt,
      command.skillId ? { skillId: command.skillId } : undefined,
    );
  }

  function submitChoice(option: { description: string; label: string }) {
    onSubmitPrompt({
      displayPrompt: `已选择：${option.label}`,
      prompt: createControlledPrompt({
        effortLevel,
        prompt: `我选择「${option.label}」。${option.description ? `原因/影响：${option.description}` : ""}\n请按这个方向继续。`,
      }),
    });
  }

  function submitWithControls(
    prompt = assistantPrompt,
    options?: { skillId?: WritingAssistantSkillId },
  ) {
    const trimmedPrompt = prompt.trim();

    if (!trimmedPrompt) {
      return;
    }

    if (stagedNovelAgentTaskType && onNovelAgentTask) {
      onNovelAgentTask({
        prompt: trimmedPrompt,
        taskType: stagedNovelAgentTaskType,
      });
      onAssistantPromptChange("");
      setStagedNovelAgentTaskType(undefined);
      setStagedSkillId(undefined);
      return;
    }

    const attachmentContext = createAttachmentContext(attachments);
    const attachmentLabel = attachments.length
      ? `\n\n已附加：${attachments.map((attachment) => attachment.name).join("、")}`
      : "";

    onSubmitPrompt({
      displayPrompt: `${trimmedPrompt}${attachmentLabel}`,
      prompt: createControlledPrompt({
        effortLevel,
        prompt: `${trimmedPrompt}${attachmentContext}`,
      }),
      ...(options?.skillId || stagedSkillId
        ? { skillId: options?.skillId ?? stagedSkillId }
        : {}),
    });
    setAttachments([]);
    setStagedSkillId(undefined);
  }

  function stageAssistantPrompt(
    prompt: string,
    options?: {
      novelAgentTaskType?: NovelAgentTaskType;
      skillId?: WritingAssistantSkillId;
    },
  ) {
    onAssistantPromptChange(prompt);
    setStagedSkillId(options?.skillId);
    setStagedNovelAgentTaskType(options?.novelAgentTaskType);
    window.setTimeout(() => {
      composerRef.current?.focus();
      const length = prompt.length;
      composerRef.current?.setSelectionRange(length, length);
    }, 0);
  }

  function updateEffortLevel(nextEffort: AssistantEffortLevel) {
    setEffortLevel(nextEffort);
    void fetch("/api/settings/local", {
      body: JSON.stringify({
        settings: { modelProfileReasoningEffort: nextEffort },
      }),
      headers: { "Content-Type": "application/json" },
      method: "PATCH",
    })
      .then((response) => {
        if (response.ok) {
          window.dispatchEvent(new Event("kaminoval:settings-changed"));
        }
      })
      .catch(() => undefined);
  }

  function updateAssistantModel(nextModel: string) {
    onAssistantModelChange(nextModel);
    void fetch("/api/settings/ai", {
      body: JSON.stringify({
        activeModel: nextModel,
        activeProvider: assistantProvider,
      }),
      headers: { "Content-Type": "application/json" },
      method: "PATCH",
    })
      .then((response) => {
        if (response.ok) {
          window.dispatchEvent(new Event("kaminoval:ai-settings-changed"));
        }
      })
      .catch(() => undefined);
  }

  const latestMessage = assistantMessages[assistantMessages.length - 1];
  const shouldShowPendingBubble =
    isAssistantPending &&
    (!latestMessage ||
      latestMessage.role !== "assistant" ||
      (!latestMessage.thinking &&
        latestMessage.id === latestAssistantMessageId &&
        (displayedAssistantContent[latestMessage.id] ?? "").length === 0));

  return (
    <aside
      className={joinClassNames("kv-writing-assistant-pane", className)}
      aria-label="AI 写作助手"
    >
      <div className="kv-writing-assistant-pane__header">
        <div className="kv-writing-assistant-pane__header-actions">
          {latestAssistantReply ? (
            <button
              type="button"
              className="kv-writing-assistant__secondary kv-writing-assistant__secondary--wide"
              onClick={onInsertLatestReply}
            >
              插入正文
            </button>
          ) : null}
          <input
            ref={attachmentInputRef}
            className="kv-writing-assistant__attachment-input"
            type="file"
            multiple
            onChange={(event) => {
              void addAttachments(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            className="kv-writing-assistant__icon-button"
            onClick={() => attachmentInputRef.current?.click()}
            disabled={isAssistantPending}
            aria-label="添加附件"
            title="添加附件"
          >
            <AttachmentIcon />
            <span className="kv-writing-assistant__icon-tooltip" role="tooltip">
              添加附件
            </span>
          </button>
          {onArchiveSession ? (
            <button
              type="button"
              className="kv-writing-assistant__icon-button"
              onClick={() => {
                void archiveCurrentSession();
              }}
              disabled={isAssistantPending}
              aria-label="归档当前会话并新建对话"
              title="归档当前会话并新建对话"
            >
              <ArchiveOutlineIcon />
              <span
                className="kv-writing-assistant__icon-tooltip"
                role="tooltip"
              >
                归档会话并新建对话
              </span>
            </button>
          ) : null}
          {archiveNotice ? (
            <span className="kv-writing-assistant__archive-toast" role="status">
              {archiveNotice}
            </span>
          ) : null}
        </div>
      </div>

      <div className="kv-writing-assistant-pane__body">
        {assistantMessages.length > 0 ? (
          <div className="kv-writing-assistant__conversation">
            <nav
              className="kv-writing-assistant__message-index"
              aria-label="消息记录定位"
            >
              {messageIndexItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`kv-writing-assistant__message-jump kv-writing-assistant__message-jump--${item.role}`}
                  onClick={() => scrollToMessage(item.id)}
                  aria-label={`查看第 ${item.index} 条消息`}
                >
                  <span aria-hidden="true" />
                  <em>{item.preview}</em>
                </button>
              ))}
            </nav>
            <div className="kv-writing-assistant__messages" aria-live="polite">
              {assistantMessages.map((message) => {
                const isAssistant = message.role === "assistant";
                const isLatestAssistant =
                  message.id === latestAssistantMessageId;
                const visibleContent = isAssistant
                  ? (displayedAssistantContent[message.id] ?? message.content)
                  : message.content;
                const isThinking =
                  isAssistant && isLatestAssistant && isAssistantPending;
                const thinking = message.thinking;
                const isComplete =
                  isAssistant &&
                  !isAssistantPending &&
                  visibleContent.length >= message.content.length &&
                  message.content.trim().length > 0;

                return (
                  <div
                    key={message.id}
                    ref={(element) => {
                      if (element) {
                        messageRefs.current.set(message.id, element);
                      } else {
                        messageRefs.current.delete(message.id);
                      }
                    }}
                    className={joinClassNames(
                      "kv-writing-assistant__bubble",
                      `kv-writing-assistant__bubble--${message.role}`,
                      isThinking && "kv-writing-assistant__bubble--thinking",
                      isComplete && "kv-writing-assistant__bubble--complete",
                    )}
                    tabIndex={isAssistant ? -1 : undefined}
                  >
                    {thinking ? (
                      <details
                        key={`${message.id}-${thinking.status}`}
                        className={joinClassNames(
                          "kv-writing-assistant__thinking",
                          `kv-writing-assistant__thinking--${thinking.status}`,
                        )}
                        {...(thinking.status === "pending"
                          ? { open: true }
                          : {})}
                      >
                        <summary>
                          <span
                            className={joinClassNames(
                              "kv-writing-assistant__reply-status",
                              thinking.status === "pending"
                                ? "kv-writing-assistant__reply-status--thinking"
                                : "kv-writing-assistant__reply-status--done",
                            )}
                          >
                            {thinking.status === "pending"
                              ? "思考中"
                              : thinking.status === "error"
                                ? "思考中断"
                                : "已思考"}
                          </span>
                          <em>{thinking.title ?? "思考过程"}</em>
                        </summary>
                        <ol>
                          {thinking.steps.map((step, index) => (
                            <li key={`${message.id}-thinking-${index}`}>
                              {step}
                            </li>
                          ))}
                        </ol>
                      </details>
                    ) : isThinking ? (
                      <span className="kv-writing-assistant__reply-status kv-writing-assistant__reply-status--thinking">
                        思考中
                      </span>
                    ) : null}
                    {visibleContent.trim()
                      ? renderMessageContent(visibleContent, submitChoice)
                      : null}
                    {message.appliedUpdates?.length ? (
                      <section
                        className="kv-writing-assistant__applied-updates"
                        aria-label="已更新项目档案"
                      >
                        <span className="kv-writing-assistant__applied-updates-title">
                          已更新项目
                        </span>
                        <div className="kv-writing-assistant__applied-updates-list">
                          {message.appliedUpdates.map((update) => (
                            <article
                              className="kv-writing-assistant__applied-update"
                              key={update.id}
                            >
                              <span
                                aria-hidden="true"
                                className="kv-writing-assistant__applied-update-mark"
                              >
                                ✓
                              </span>
                              <div>
                                <strong>{update.label}</strong>
                                <p>{update.summary}</p>
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    ) : null}
                    {isComplete ? (
                      <div className="kv-writing-assistant__reply-footer">
                        <span className="kv-writing-assistant__reply-status kv-writing-assistant__reply-status--done">
                          回答结束
                        </span>
                        <button
                          type="button"
                          className="kv-writing-assistant__copy-button"
                          onClick={() => copyAssistantMessage(message)}
                          aria-label="复制这条回复"
                          title="复制回复"
                        >
                          <ClipboardIcon />
                          <span>
                            {copiedMessageId === message.id ? "已复制" : "复制"}
                          </span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {shouldShowPendingBubble ? (
                <div className="kv-writing-assistant__bubble kv-writing-assistant__bubble--assistant kv-writing-assistant__bubble--pending kv-writing-assistant__bubble--thinking">
                  <span className="kv-writing-assistant__reply-status kv-writing-assistant__reply-status--thinking">
                    思考中
                  </span>
                  <p>正在生成回复...</p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {showQuickActions ? (
        <section className="kv-writing-assistant__fixed-actions">
          <button
            type="button"
            className="kv-writing-assistant__quick-toggle"
            onClick={() => setQuickActionsCollapsed((value) => !value)}
            aria-expanded={!quickActionsCollapsed}
          >
            <span>写作动作</span>
            <ChevronDownIcon />
          </button>
          {quickActionsCollapsed ? null : (
            <div className="kv-writing-assistant__quick-list">
              {QUICK_ASSISTANT_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() =>
                    stageAssistantPrompt(item.prompt, { skillId: item.skillId })
                  }
                  disabled={isAssistantPending}
                >
                  <span
                    className={`kv-writing-assistant__action-icon kv-writing-assistant__action-icon--${item.action}`}
                  >
                    {quickPromptIcon(item.action)}
                  </span>
                  <span className="kv-writing-assistant__action-copy">
                    <span>{item.title}</span>
                    <em>{item.description}</em>
                  </span>
                </button>
              ))}
              {onNovelAgentTask ? (
                <div
                  className="kv-writing-assistant__agent-actions"
                  aria-label="小说智能体动作"
                >
                  <span>小说智能体 · 项目上下文</span>
                  {NOVEL_AGENT_ACTIONS.map((item) => (
                    <button
                      key={item.taskType}
                      type="button"
                      onClick={() =>
                        stageAssistantPrompt(item.prompt, {
                          novelAgentTaskType: item.taskType,
                        })
                      }
                      disabled={isAssistantPending || isNovelAgentPending}
                    >
                      <span
                        className={`kv-writing-assistant__action-icon kv-writing-assistant__action-icon--${item.taskType}`}
                      >
                        {novelAgentIcon(item.taskType)}
                      </span>
                      <span className="kv-writing-assistant__action-copy">
                        <span>{item.title}</span>
                        <em>{item.description}</em>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      <div
        className={`kv-writing-assistant__composer${
          isAssistantPending ? " kv-writing-assistant__composer--running" : ""
        }`}
      >
        <textarea
          ref={composerRef}
          value={assistantPrompt}
          onChange={(event) => {
            onAssistantPromptChange(event.target.value);
            setStagedSkillId(undefined);
            setStagedNovelAgentTaskType(undefined);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              submitWithControls();
            }
          }}
          rows={3}
          placeholder="输入消息，输入 / 调用技能..."
        />
        {slashCommands.length ? (
          <div
            className="kv-writing-assistant__slash-menu"
            role="listbox"
            aria-label="助手命令"
          >
            <span className="kv-writing-assistant__slash-menu-title">
              助手命令
            </span>
            {slashCommands.map((command) => (
              <button
                key={command.id}
                type="button"
                role="option"
                onClick={() => selectSlashCommand(command)}
              >
                <strong>{command.title}</strong>
                <span>{command.description}</span>
              </button>
            ))}
          </div>
        ) : null}
        {attachments.length ? (
          <div
            className="kv-writing-assistant__attachment-list"
            aria-label="已添加附件"
          >
            {attachments.map((attachment) => (
              <span key={attachment.id}>
                {attachment.name}
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((items) =>
                      items.filter((item) => item.id !== attachment.id),
                    )
                  }
                  aria-label={`移除附件 ${attachment.name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <div className="kv-writing-assistant__actions">
          <div
            className="kv-writing-assistant__claudian-status"
            aria-label="写作助手模型状态"
          >
            <Select.Root
              value={assistantModel}
              onValueChange={updateAssistantModel}
            >
              <Select.Trigger
                className="kv-writing-assistant__model-select-trigger"
                aria-label={`选择模型，当前模型：${activeModelLabel}`}
                title={`选择模型（当前：${activeModelLabel}）`}
              >
                <CubeIcon aria-hidden="true" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Content
                  className="kv-writing-assistant__model-select-content"
                  position="popper"
                  side="top"
                  align="start"
                  sideOffset={6}
                >
                  <Select.Viewport>
                    {providerModelOptions.map((option) => (
                      <Select.Item
                        className="kv-writing-assistant__model-select-item"
                        key={option.id}
                        value={option.id}
                        title={option.description ?? option.label}
                      >
                        <Select.ItemText>{option.label}</Select.ItemText>
                        <Select.ItemIndicator>
                          <CheckIcon aria-hidden="true" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
            <div className="kv-writing-assistant__hover-group kv-writing-assistant__hover-group--effort">
              <button
                type="button"
                className="kv-writing-assistant__effort"
                title="切换推理强度"
              >
                <span>Effort:</span>
                <strong>{effortLabel(effortLevel)}</strong>
              </button>
              <div
                className="kv-writing-assistant__hover-card kv-writing-assistant__hover-card--effort"
                role="listbox"
                aria-label="推理强度"
              >
                {effortOptions.map((option) => {
                  const selected = option === effortLevel;
                  return (
                    <button
                      key={option}
                      type="button"
                      className={
                        selected
                          ? "kv-writing-assistant__hover-chip kv-writing-assistant__hover-chip--selected"
                          : "kv-writing-assistant__hover-chip"
                      }
                      onClick={() => updateEffortLevel(option)}
                    >
                      {effortLabel(option)}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="kv-writing-assistant__hover-group kv-writing-assistant__hover-group--context">
              <button
                type="button"
                className="kv-writing-assistant__context-meter"
                style={
                  {
                    "--kv-context-percent": `${contextUsagePercent}%`,
                  } as CSSProperties
                }
                title={`上下文窗口约 ${formatContextWindowLabel(contextWindowTokens)}`}
              >
                <i aria-hidden="true" />
                <b>{contextUsagePercent}%</b>
              </button>
              <span
                className="kv-writing-assistant__context-popover"
                role="status"
              >
                <strong>
                  {formatContextWindowLabel(estimatedContextTokens)} /{" "}
                  {formatContextWindowLabel(contextWindowTokens)}
                </strong>
                <em>当前会话上下文用量</em>
              </span>
            </div>
          </div>
          {isAssistantPending ? (
            <button
              type="button"
              className="kv-writing-assistant__primary kv-writing-assistant__primary--stop"
              onClick={onStopAssistant}
              aria-label="停止生成"
              title="停止生成"
            >
              <StopIcon />
            </button>
          ) : (
            <button
              type="button"
              className="kv-writing-assistant__primary"
              onClick={() => submitWithControls()}
              disabled={!assistantPrompt.trim()}
            >
              <PaperPlaneIcon />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
