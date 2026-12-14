import { notFound, redirect } from "next/navigation";

import { createId } from "@kaminoval/common";
import type {
  ChapterControlCard,
  CurrentStateKind,
  NarrativeThreadKind,
  NarrativeThreadStatus,
  ReaderKnowledgeState,
} from "@kaminoval/domain";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { aiRuntime } from "@kaminoval/providers";
import { normalizeNovelAgentCenterResult } from "../../../../lib/novel-agent/result-normalizer";
import { loadEffectiveAiSettings } from "../../../../lib/effective-ai-settings";
import {
  applyGeneratedContinuity,
  buildContinuityBackfillPrompt,
  currentStateEntriesForChapter,
  currentStateSourceLabel,
  isCompleteChapterControl,
} from "../../../../lib/chapter-continuity";
import {
  chapterGenerationTimeoutMs,
  chapterMaxTokens,
} from "../../../../lib/chapter-generation-tokens";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import {
  acceptStoryFactCommit,
  rejectStoryFactCommit,
} from "../../../../lib/story-fact-system";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { ContinuityBackfillSubmitButton } from "./continuity-backfill-submit-button";
import { ContinuityChapterLocator } from "./continuity-chapter-locator";
import { ContinuitySection } from "./continuity-section";
import { RadixFormSelect } from "./radix-form-select";

const inputClassName =
  "w-full rounded-[12px] border border-stone-300/80 bg-white/80 px-3 py-2 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] bg-amber-300 px-3.5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200";
const secondaryButtonClassName =
  "inline-flex items-center justify-center rounded-[12px] border border-slate-600/80 bg-slate-950/30 px-3.5 py-2 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80";

const threadKindLabels: Record<NarrativeThreadKind, string> = {
  clue: "线索",
  promise: "承诺 / 悬念",
  relationship: "关系变化",
  resource: "资源 / 条件",
  rule: "规则 / 代价",
  other: "其他",
};
const threadStatusLabels: Record<NarrativeThreadStatus, string> = {
  seeded: "已埋下",
  active: "推进中",
  "partially-resolved": "部分回应",
  resolved: "已收束",
  retired: "作者停用",
};
const stateKindLabels: Record<CurrentStateKind, string> = {
  character: "角色",
  relationship: "关系",
  world: "世界",
  chapter: "章节",
};
const readerKnowledgeStateLabels: Record<ReaderKnowledgeState, string> = {
  hinted: "留下提示",
  suspected: "形成怀疑",
  believed: "暂时相信",
  confirmed: "得到确认",
  misdirected: "被有意误导",
  reframed: "重新理解",
};
const readerKnowledgeStates = new Set<ReaderKnowledgeState>([
  "hinted",
  "suspected",
  "believed",
  "confirmed",
  "misdirected",
  "reframed",
]);
const readerKnowledgeDeliveries = new Set([
  "action",
  "dialogue",
  "evidence",
  "consequence",
  "omission",
]);

function splitLines(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}
function optionalText(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function pressureValue(value: FormDataEntryValue | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5
    ? parsed
    : undefined;
}

/** Each line: subject｜reader state｜delivery｜author intent｜required｜thread IDs. */
function plannedReaderKnowledgeChanges(
  value: FormDataEntryValue | null,
  chapterId: string,
): NonNullable<ChapterControlCard["planning"]>["readerKnowledgeChanges"] {
  return splitLines(value)
    .flatMap((line, index) => {
      const [
        subject,
        rawState,
        rawDelivery,
        authorIntent,
        rawRequired,
        rawThreadIds,
      ] = line.split("｜").map((part) => part.trim());
      if (
        !subject ||
        !readerKnowledgeStates.has(rawState as ReaderKnowledgeState) ||
        !readerKnowledgeDeliveries.has(rawDelivery)
      ) {
        return [];
      }
      return [
        {
          id: `${chapterId}_reader_plan_${index + 1}`,
          subject: subject.slice(0, 600),
          from: undefined,
          to: rawState as ReaderKnowledgeState,
          delivery: rawDelivery as
            "action" | "dialogue" | "evidence" | "consequence" | "omission",
          authorIntent: (authorIntent ?? "").slice(0, 1200),
          required: !["否", "false", "optional"].includes(
            (rawRequired ?? "").toLocaleLowerCase(),
          ),
          relatedThreadIds: (rawThreadIds ?? "")
            .split(/[，,]/u)
            .map((threadId) => threadId.trim())
            .filter(Boolean)
            .slice(0, 12),
        },
      ];
    })
    .slice(0, 12);
}

async function saveChapterControlCardAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "");
  const chapterId = String(formData.get("chapterId") ?? "").trim();
  const project = await getStorage().loadProject(projectId);
  if (!project || !project.chapters.some((chapter) => chapter.id === chapterId))
    notFound();
  const now = new Date().toISOString();
  const existingIndex = project.chapterControlCards.findIndex(
    (entry) => entry.chapterId === chapterId,
  );
  const planningStatus = String(formData.get("planningStatus") ?? "").trim();
  const planning: ChapterControlCard["planning"] = [
    "draft",
    "confirmed",
    "superseded",
  ].includes(planningStatus)
    ? {
        version: 1,
        status: planningStatus as "draft" | "confirmed" | "superseded",
        openingPressure: pressureValue(formData.get("openingPressure")),
        closingPressure: pressureValue(formData.get("closingPressure")),
        endingMode: optionalText(formData.get("endingMode")) as
          NonNullable<ChapterControlCard["planning"]>["endingMode"] | undefined,
        bannedRepetition: splitLines(formData.get("bannedRepetition"))
          .map((item) => item.slice(0, 240))
          .slice(0, 12),
        readerKnowledgeChanges: plannedReaderKnowledgeChanges(
          formData.get("readerKnowledgeChanges"),
          chapterId,
        ),
        updatedAt: now,
      }
    : undefined;
  const card = {
    id:
      String(formData.get("cardId") ?? "").trim() ||
      createId("chapter_control"),
    chapterId,
    responsibility: String(formData.get("responsibility") ?? "").trim(),
    openingState: String(formData.get("openingState") ?? "").trim(),
    closingState: String(formData.get("closingState") ?? "").trim(),
    protagonistGoal: String(formData.get("protagonistGoal") ?? "").trim(),
    protagonistMotive: String(formData.get("protagonistMotive") ?? "").trim(),
    protagonistPlan: String(formData.get("protagonistPlan") ?? "").trim(),
    obstacle: String(formData.get("obstacle") ?? "").trim(),
    sceneUnits: splitLines(formData.get("sceneUnits")),
    informationPlan: String(formData.get("informationPlan") ?? "").trim(),
    payoff: String(formData.get("payoff") ?? "").trim(),
    unresolved: splitLines(formData.get("unresolved")),
    relatedThreadIds: formData
      .getAll("relatedThreadIds")
      .map(String)
      .filter(Boolean),
    authorConfirmed: formData.get("authorConfirmed") === "on",
    planning,
    updatedAt: now,
  };
  if (existingIndex < 0) project.chapterControlCards.push(card);
  else project.chapterControlCards[existingIndex] = card;
  project.modifiedAt = now;
  await getStorage().saveProject(project);
  redirect(`/projects/${projectId}/continuity?chapter=${chapterId}`);
}

async function saveNarrativeThreadAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "");
  const project = await getStorage().loadProject(projectId);
  if (!project) notFound();
  const kind = String(formData.get("kind") ?? "other") as NarrativeThreadKind;
  const status = String(
    formData.get("status") ?? "seeded",
  ) as NarrativeThreadStatus;
  const now = new Date().toISOString();
  const thread = {
    id:
      String(formData.get("threadId") ?? "").trim() ||
      createId("narrative_thread"),
    title: String(formData.get("title") ?? "").trim(),
    kind: Object.hasOwn(threadKindLabels, kind) ? kind : "other",
    statement: String(formData.get("statement") ?? "").trim(),
    status: Object.hasOwn(threadStatusLabels, status) ? status : "seeded",
    introducedIn: optionalText(formData.get("introducedIn")),
    expectedWindow: optionalText(formData.get("expectedWindow")),
    evidence: splitLines(formData.get("evidence")),
    resolutionNote: optionalText(formData.get("resolutionNote")),
    authorDecision: optionalText(formData.get("authorDecision")),
    updatedAt: now,
  };
  const index = project.narrativeThreads.findIndex(
    (entry) => entry.id === thread.id,
  );
  if (index < 0) project.narrativeThreads.push(thread);
  else project.narrativeThreads[index] = thread;
  project.modifiedAt = now;
  await getStorage().saveProject(project);
  redirect(`/projects/${projectId}/continuity`);
}

async function saveCurrentStateAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "");
  const project = await getStorage().loadProject(projectId);
  if (!project) notFound();
  const kind = String(formData.get("kind") ?? "character") as CurrentStateKind;
  const now = new Date().toISOString();
  const entry = {
    id:
      String(formData.get("stateId") ?? "").trim() || createId("current_state"),
    kind: Object.hasOwn(stateKindLabels, kind) ? kind : "character",
    subject: String(formData.get("subject") ?? "").trim(),
    state: String(formData.get("state") ?? "").trim(),
    facts: splitLines(formData.get("facts")),
    openQuestions: splitLines(formData.get("openQuestions")),
    sourceChapterId: optionalText(formData.get("sourceChapterId")),
    updatedAt: now,
  };
  const index = project.currentStateEntries.findIndex(
    (item) => item.id === entry.id,
  );
  if (index < 0) project.currentStateEntries.push(entry);
  else project.currentStateEntries[index] = entry;
  project.modifiedAt = now;
  await getStorage().saveProject(project);
  redirect(`/projects/${projectId}/continuity`);
}

async function acceptStoryFactCommitAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "");
  const commitId = String(formData.get("commitId") ?? "").trim();
  const project = await getStorage().loadProject(projectId);
  if (!project || !commitId) notFound();
  acceptStoryFactCommit(project, commitId, new Date().toISOString());
  project.modifiedAt = new Date().toISOString();
  await getStorage().saveProject(project);
  redirect(`/projects/${projectId}/continuity`);
}

async function rejectStoryFactCommitAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "");
  const commitId = String(formData.get("commitId") ?? "").trim();
  const project = await getStorage().loadProject(projectId);
  if (!project || !commitId) notFound();
  rejectStoryFactCommit(project, commitId);
  project.modifiedAt = new Date().toISOString();
  await getStorage().saveProject(project);
  redirect(`/projects/${projectId}/continuity`);
}

async function rebuildContinuityAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "").trim();
  const chapterId = String(formData.get("chapterId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();
  if (!project.chapters.some((chapter) => chapter.content?.trim())) {
    redirect(`/projects/${projectId}/continuity?continuity=empty`);
  }

  const ai = await loadEffectiveAiSettings(storage);
  const targets = project.chapters.filter((chapter) => {
    const card = project.chapterControlCards.find(
      (entry) => entry.chapterId === chapter.id,
    );
    return (
      chapter.content?.trim() &&
      !card?.authorConfirmed &&
      !isCompleteChapterControl(card)
    );
  });
  let incomplete = false;
  for (const target of targets) {
    const current = await storage.loadProject(projectId);
    if (!current) notFound();
    const currentChapter = current.chapters.find(
      (chapter) => chapter.id === target.id,
    );
    const currentCard = current.chapterControlCards.find(
      (card) => card.chapterId === target.id,
    );
    if (
      !currentChapter?.content?.trim() ||
      currentCard?.authorConfirmed ||
      isCompleteChapterControl(currentCard)
    )
      continue;
    const sourceProse = currentChapter.content;
    const prompt = buildContinuityBackfillPrompt(current, [target.id]);
    try {
      const result = await aiRuntime.generateText({
        apiKey: ai.apiKey,
        baseUrl: ai.baseUrl,
        maxTokens: chapterMaxTokens(ai.maxTokens, ai.chapterWordCountMaximum, {
          model: ai.model,
          provider: ai.provider,
          reasoningProtocol: ai.reasoningProtocol,
        }),
        model: ai.model,
        provider: ai.provider,
        proxyEnabled: ai.proxyEnabled,
        proxyUrl: ai.proxyUrl,
        reasoningEffort: ai.reasoningEffort,
        reasoningProtocol: ai.reasoningProtocol,
        systemPrompt: prompt.systemPrompt,
        temperature: Math.min(ai.temperature, 0.4),
        timeoutMs: chapterGenerationTimeoutMs(ai.streamIdleTimeoutMs),
        userPrompt: prompt.userPrompt,
      });
      const normalized = normalizeNovelAgentCenterResult(
        result.text,
        createId("continuity_backfill"),
      );
      const control = normalized.continuity?.chapterControls.find(
        (card) => card.chapterId === target.id,
      );
      if (!normalized.continuity || !isCompleteChapterControl(control)) {
        incomplete = true;
        continue;
      }
      // Reload after the model request: preserve edits made while extraction ran.
      const latest = await storage.loadProject(projectId);
      if (!latest) {
        incomplete = true;
        break;
      }
      const latestChapter = latest.chapters.find(
        (chapter) => chapter.id === target.id,
      );
      const latestCard = latest.chapterControlCards.find(
        (card) => card.chapterId === target.id,
      );
      if (latestChapter?.content !== sourceProse) {
        incomplete = true;
        continue;
      }
      if (JSON.stringify(latestCard) !== JSON.stringify(currentCard)) {
        incomplete = true;
        continue;
      }
      const updatedAt = new Date().toISOString();
      applyGeneratedContinuity(
        latest,
        {
          ...normalized.continuity,
          chapterControls: control ? [control] : [],
          currentStates: normalized.continuity.currentStates.filter(
            (state) => state.sourceChapterId === target.id,
          ),
        },
        updatedAt,
      );
      latest.modifiedAt = updatedAt;
      await storage.saveProject(latest);
    } catch {
      // Earlier chapters have already been saved; leave remaining gaps retryable.
      incomplete = true;
      break;
    }
  }
  redirect(
    `/projects/${projectId}/continuity?chapter=${encodeURIComponent(chapterId)}&continuity=${incomplete ? "partial" : "rebuilt"}`,
  );
}

function TextareaField({
  defaultValue,
  label,
  name,
  rows = 2,
}: {
  defaultValue?: string;
  label: string;
  name: string;
  rows?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-stone-700">
        {label}
      </span>
      <textarea
        className={inputClassName}
        defaultValue={defaultValue}
        name={name}
        rows={rows}
      />
    </label>
  );
}

function ThreadFields({
  thread,
}: {
  thread?: {
    authorDecision?: string;
    evidence: string[];
    expectedWindow?: string;
    introducedIn?: string;
    kind: NarrativeThreadKind;
    resolutionNote?: string;
    statement: string;
    status: NarrativeThreadStatus;
    title: string;
  };
}) {
  return (
    <>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-stone-700">
          名称
        </span>
        <input
          className={inputClassName}
          defaultValue={thread?.title}
          name="title"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <RadixFormSelect
          ariaLabel="叙事线类型"
          className={inputClassName}
          defaultValue={thread?.kind ?? "other"}
          name="kind"
          options={Object.entries(threadKindLabels).map(([value, label]) => ({
            label,
            value,
          }))}
        />
        <RadixFormSelect
          ariaLabel="叙事线状态"
          className={inputClassName}
          defaultValue={thread?.status ?? "seeded"}
          name="status"
          options={Object.entries(threadStatusLabels).map(([value, label]) => ({
            label,
            value,
          }))}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-stone-700">
            埋设章节
          </span>
          <input
            className={inputClassName}
            defaultValue={thread?.introducedIn}
            name="introducedIn"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-stone-700">
            预期回应窗口
          </span>
          <input
            className={inputClassName}
            defaultValue={thread?.expectedWindow}
            name="expectedWindow"
          />
        </label>
      </div>
      <TextareaField
        defaultValue={thread?.statement}
        label="叙事线内容"
        name="statement"
      />
      <TextareaField
        defaultValue={thread?.evidence.join("\n")}
        label="证据或已发生事件（每行一个）"
        name="evidence"
      />
      <TextareaField
        defaultValue={thread?.resolutionNote}
        label="收束说明"
        name="resolutionNote"
      />
      <TextareaField
        defaultValue={thread?.authorDecision}
        label="作者决策"
        name="authorDecision"
      />
    </>
  );
}

function StateFields({
  chapters,
  entry,
}: {
  chapters: Array<{ id: string; title: string }>;
  entry?: {
    facts: string[];
    kind: CurrentStateKind;
    openQuestions: string[];
    sourceChapterId?: string;
    state: string;
    subject: string;
  };
}) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <RadixFormSelect
          ariaLabel="状态类型"
          className={inputClassName}
          defaultValue={entry?.kind ?? "character"}
          name="kind"
          options={Object.entries(stateKindLabels).map(([value, label]) => ({
            label,
            value,
          }))}
        />
        <RadixFormSelect
          ariaLabel="来源章节"
          className={inputClassName}
          defaultValue={entry?.sourceChapterId ?? ""}
          name="sourceChapterId"
          options={[
            { label: "不绑定章节", value: "" },
            ...chapters.map((chapter, index) => ({
              label: `第 ${index + 1} 章 · ${chapter.title || "未命名章节"}`,
              value: chapter.id,
            })),
          ]}
        />
      </div>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-stone-700">
          对象
        </span>
        <input
          className={inputClassName}
          defaultValue={entry?.subject}
          name="subject"
        />
      </label>
      <TextareaField
        defaultValue={entry?.state}
        label="当前状态"
        name="state"
      />
      <TextareaField
        defaultValue={entry?.facts.join("\n")}
        label="已确认事实（每行一个）"
        name="facts"
      />
      <TextareaField
        defaultValue={entry?.openQuestions.join("\n")}
        label="待确认问题（每行一个）"
        name="openQuestions"
      />
    </>
  );
}

export default async function ContinuityPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ chapter?: string; q?: string; continuity?: string }>;
}) {
  const { projectId } = await params;
  const {
    chapter: requestedChapterId,
    continuity: continuityStatus,
    q = "",
  } = await searchParams;
  const project = await loadProjectForRender(projectId);
  if (!project) notFound();
  const query = q.trim().toLocaleLowerCase();
  const matchedChapters = project.chapters
    .filter(
      (chapter, index) =>
        !query ||
        `${index + 1} ${chapter.title} ${chapter.summary}`
          .toLocaleLowerCase()
          .includes(query),
    )
    .slice(0, 100);
  const selectedChapter =
    project.chapters.find((chapter) => chapter.id === requestedChapterId) ??
    matchedChapters[0] ??
    project.chapters[0] ??
    null;
  const card = selectedChapter
    ? project.chapterControlCards.find(
        (item) => item.chapterId === selectedChapter.id,
      )
    : null;
  const currentStateEntries = currentStateEntriesForChapter(
    project,
    selectedChapter?.id,
  );
  const pendingFactCommits = project.storySystem.commits
    .filter((commit) => commit.status === "proposed")
    .slice(-12)
    .reverse();
  const acceptedFactCommitCount = project.storySystem.commits.filter(
    (commit) => commit.status === "accepted",
  ).length;
  const recentReaderKnowledge = project.storySystem.readerKnowledge
    .slice(-12)
    .reverse();

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="连续性工作台"
      leftRail={<KunProjectSidebar activeArea="continuity" project={project} />}
      title={`${project.name} · 连续性工作台`}
      variant="detail"
    >
      <div className="grid gap-5">
        <GlassPanel className="p-5">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,0.72fr)_minmax(460px,1.28fr)] xl:items-end">
            <div>
              <SectionLabel>Chapter Control Card</SectionLabel>
              <h2 className="mt-2 text-xl font-semibold text-slate-50">
                {selectedChapter
                  ? `第 ${project.chapters.indexOf(selectedChapter) + 1} 章 · ${selectedChapter.title || "未命名章节"}`
                  : "尚未创建章节"}
              </h2>
              <form action={rebuildContinuityAction} className="mt-3">
                <input type="hidden" name="projectId" value={project.id} />
                <input
                  type="hidden"
                  name="chapterId"
                  value={selectedChapter?.id ?? ""}
                />
                <ContinuityBackfillSubmitButton
                  className={secondaryButtonClassName}
                />
              </form>
            </div>
            <ContinuityChapterLocator
              chapterId={selectedChapter?.id ?? ""}
              chapters={matchedChapters.map((chapter) => ({
                label: `第 ${project.chapters.indexOf(chapter) + 1} 章 · ${chapter.title || "未命名章节"}`,
                value: chapter.id,
              }))}
              initialQuery={q}
              projectId={project.id}
            />
          </div>
          {continuityStatus === "rebuilt" ? (
            <p className="mt-3 text-sm text-emerald-300">
              缺失控制卡已按已保存正文逐章补全，并更新对应状态与叙事线；已有完整或作者确认的控制卡未被覆盖。
            </p>
          ) : null}
          {continuityStatus === "partial" ? (
            <p role="status" className="mt-3 text-sm text-amber-300">
              补全尚未全部完成：部分章节未返回完整控制卡、正文在提取期间发生变化或请求中断。已完成章节已保存，可再次点击补全剩余章节。
            </p>
          ) : null}
          {selectedChapter?.content?.trim() &&
          !isCompleteChapterControl(card) ? (
            <p role="status" className="mt-3 text-sm text-amber-300">
              本章正文已保存，但控制卡尚未补完整；正文事实已接受不代表控制卡已补全。
              {card?.authorConfirmed
                ? "此卡已由作者确认，请先补充字段或取消确认后再一键补全。"
                : "可点击上方“一键补全已写正文的连续性”补齐。"}
            </p>
          ) : null}
          {continuityStatus === "empty" ? (
            <p className="mt-3 text-sm text-amber-300">
              暂无可补全的已写正文。
            </p>
          ) : null}
          {continuityStatus === "unavailable" ? (
            <p className="mt-3 text-sm text-amber-300">
              连续性提取未返回可保存结构，请重试。
            </p>
          ) : null}
          {selectedChapter ? (
            <ContinuitySection
              className="mt-5 border-t border-slate-700/60 pt-3"
              title={
                <h3 className="font-semibold text-stone-700">章节控制卡详情</h3>
              }
            >
              <form
                key={selectedChapter.id}
                action={saveChapterControlCardAction}
                className="mt-3 grid gap-3"
              >
                <input type="hidden" name="projectId" value={project.id} />
                <input
                  type="hidden"
                  name="chapterId"
                  value={selectedChapter.id}
                />
                <input type="hidden" name="cardId" value={card?.id ?? ""} />
                <TextareaField
                  defaultValue={card?.responsibility}
                  label="本章唯一责任"
                  name="responsibility"
                />
                <div className="grid gap-3 md:grid-cols-2">
                  <TextareaField
                    defaultValue={card?.openingState}
                    label="开场状态"
                    name="openingState"
                  />
                  <TextareaField
                    defaultValue={card?.closingState}
                    label="结尾状态"
                    name="closingState"
                  />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <TextareaField
                    defaultValue={card?.protagonistGoal}
                    label="主角目标"
                    name="protagonistGoal"
                  />
                  <TextareaField
                    defaultValue={card?.protagonistMotive}
                    label="主角动机"
                    name="protagonistMotive"
                  />
                  <TextareaField
                    defaultValue={card?.protagonistPlan}
                    label="主角计划"
                    name="protagonistPlan"
                  />
                  <TextareaField
                    defaultValue={card?.obstacle}
                    label="阻力 / 代价"
                    name="obstacle"
                  />
                </div>
                <TextareaField
                  defaultValue={card?.sceneUnits.join("\n")}
                  label="场景单元（每行一个）"
                  name="sceneUnits"
                  rows={3}
                />
                <TextareaField
                  defaultValue={card?.informationPlan}
                  label="信息投放计划"
                  name="informationPlan"
                />
                <TextareaField
                  defaultValue={card?.payoff}
                  label="兑现点 / 回报"
                  name="payoff"
                />
                <TextareaField
                  defaultValue={card?.unresolved.join("\n")}
                  label="未收束问题（每行一个）"
                  name="unresolved"
                />
                <fieldset className="grid gap-3 rounded-[12px] border border-slate-700/70 p-3">
                  <legend className="px-1 text-xs text-slate-300">
                    本章叙事计划（生成前约束，不等于已发生事实）
                  </legend>
                  <p className="text-xs leading-5 text-slate-400">
                    确认后才会随该章的生成上下文发送；留空则不设置计划。计划不会自动改写正文。
                  </p>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <label className="grid gap-1 text-sm text-slate-200">
                      <span>计划状态</span>
                      <RadixFormSelect
                        ariaLabel="章节计划状态"
                        defaultValue={card?.planning?.status ?? ""}
                        name="planningStatus"
                        options={[
                          { label: "暂不设置", value: "" },
                          { label: "草拟", value: "draft" },
                          { label: "作者确认", value: "confirmed" },
                          { label: "已过期", value: "superseded" },
                        ]}
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-slate-200">
                      <span>开场压力（1–5）</span>
                      <input
                        className={inputClassName}
                        defaultValue={card?.planning?.openingPressure ?? ""}
                        max="5"
                        min="1"
                        name="openingPressure"
                        type="number"
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-slate-200">
                      <span>收束压力（1–5）</span>
                      <input
                        className={inputClassName}
                        defaultValue={card?.planning?.closingPressure ?? ""}
                        max="5"
                        min="1"
                        name="closingPressure"
                        type="number"
                      />
                    </label>
                    <label className="grid gap-1 text-sm text-slate-200">
                      <span>收束方式</span>
                      <RadixFormSelect
                        ariaLabel="章节收束方式"
                        defaultValue={card?.planning?.endingMode ?? ""}
                        name="endingMode"
                        options={[
                          { label: "不指定", value: "" },
                          { label: "事件钩子", value: "event-hook" },
                          { label: "信息缺口", value: "information-gap" },
                          { label: "行动后果", value: "consequence" },
                          {
                            label: "关系余波",
                            value: "relationship-afterglow",
                          },
                          { label: "平静留白", value: "quiet" },
                          { label: "阶段性收束", value: "resolution" },
                        ]}
                      />
                    </label>
                  </div>
                  <TextareaField
                    defaultValue={card?.planning?.bannedRepetition.join("\n")}
                    label="避免重复的表达或收束（每行一个）"
                    name="bannedRepetition"
                    rows={2}
                  />
                  <TextareaField
                    defaultValue={card?.planning?.readerKnowledgeChanges
                      .map((change) =>
                        [
                          change.subject,
                          change.to,
                          change.delivery,
                          change.authorIntent,
                          change.required ? "是" : "否",
                          change.relatedThreadIds.join(","),
                        ].join("｜"),
                      )
                      .join("\n")}
                    label="读者认知目标（每行：对象｜状态｜呈现方式｜作者意图｜是否必须｜关联叙事线ID）"
                    name="readerKnowledgeChanges"
                    rows={3}
                  />
                </fieldset>
                <fieldset className="grid gap-1 rounded-[12px] border border-slate-700/70 p-3">
                  <legend className="px-1 text-xs text-slate-300">
                    关联叙事线
                  </legend>
                  {project.narrativeThreads.map((thread) => (
                    <label
                      className="inline-flex items-center gap-2 text-sm text-slate-200"
                      key={thread.id}
                    >
                      <input
                        defaultChecked={card?.relatedThreadIds.includes(
                          thread.id,
                        )}
                        name="relatedThreadIds"
                        type="checkbox"
                        value={thread.id}
                      />
                      {thread.title || "未命名叙事线"}
                    </label>
                  ))}
                </fieldset>
                <label className="inline-flex items-center gap-2 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    name="authorConfirmed"
                    defaultChecked={card?.authorConfirmed}
                  />
                  作者确认，后续生成不得覆盖
                </label>
                <button className={primaryButtonClassName} type="submit">
                  保存控制卡
                </button>
              </form>
            </ContinuitySection>
          ) : (
            <p className="mt-5 border-t border-slate-700/60 pt-5 text-sm text-slate-400">
              先从剧情树确认一幕并创建章节工作区。
            </p>
          )}
        </GlassPanel>
        <GlassPanel className="p-5">
          <ContinuitySection
            title={
              <>
                <SectionLabel>Story Fact Commits</SectionLabel>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-50">
                      正文事实提交
                    </h2>
                    <p className="mt-1 text-sm text-slate-300">
                      正文生成后自动建立提案；接受后才同步叙事线、当前状态、长期记忆与检索索引。
                    </p>
                  </div>
                  <p className="text-sm text-slate-300">
                    已接受 {acceptedFactCommitCount} 条 · 待确认{" "}
                    {pendingFactCommits.length} 条
                  </p>
                </div>
              </>
            }
          >
            {pendingFactCommits.length ? (
              <div className="mt-4 grid gap-3">
                {pendingFactCommits.map((commit) => (
                  <article
                    key={commit.id}
                    className="rounded-[12px] border border-slate-700/70 bg-slate-950/30 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-slate-100">
                        {commit.chapterTitle || "未命名章节"}
                      </strong>
                      <span className="text-xs text-slate-300">
                        审查：
                        {commit.review.status === "ready"
                          ? "可接受"
                          : commit.review.status === "blocked"
                            ? "存在阻断"
                            : "需要留意"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-200">
                      {commit.summary || "本章缺少摘要，请先补充正文摘要。"}
                    </p>
                    {commit.threadUpdates.length ? (
                      <ul className="mt-3 grid gap-1 text-sm text-slate-300">
                        {commit.threadUpdates.map((update) => (
                          <li key={update.threadId}>
                            ·{" "}
                            {project.narrativeThreads.find(
                              (thread) => thread.id === update.threadId,
                            )?.title || update.threadId}
                            ：
                            {update.kind === "resolve"
                              ? "建议收束"
                              : "建议推进"}{" "}
                            — {update.evidence}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {commit.readerKnowledgeUpdates.length ? (
                      <ul className="mt-3 grid gap-1 text-sm text-sky-100">
                        {commit.readerKnowledgeUpdates.map((update, index) => (
                          <li key={`${update.subject}-${index}`}>
                            · 读者认知：
                            {readerKnowledgeStateLabels[update.readerState]} ·{" "}
                            {update.subject}
                            {" — "}
                            {update.evidence}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <ul className="mt-3 grid gap-1 text-xs text-amber-100">
                      {commit.review.checks.map((check) => (
                        <li key={check.code}>· {check.message}</li>
                      ))}
                    </ul>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <form action={acceptStoryFactCommitAction}>
                        <input
                          type="hidden"
                          name="projectId"
                          value={project.id}
                        />
                        <input
                          type="hidden"
                          name="commitId"
                          value={commit.id}
                        />
                        <button
                          className={primaryButtonClassName}
                          disabled={commit.review.status === "blocked"}
                          type="submit"
                        >
                          接受并同步
                        </button>
                      </form>
                      <form action={rejectStoryFactCommitAction}>
                        <input
                          type="hidden"
                          name="projectId"
                          value={project.id}
                        />
                        <input
                          type="hidden"
                          name="commitId"
                          value={commit.id}
                        />
                        <button
                          className={secondaryButtonClassName}
                          type="submit"
                        >
                          暂不采用
                        </button>
                      </form>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-300">
                尚无待确认事实。通过剧情树生成并保存正文后，这里会出现自动审查过的同步提案。
              </p>
            )}
            {recentReaderKnowledge.length ? (
              <section className="mt-5 border-t border-slate-700/60 pt-4">
                <h3 className="text-sm font-semibold text-slate-100">
                  已确认的读者认知
                </h3>
                <p className="mt-1 text-xs leading-5 text-slate-400">
                  仅由已接受的正文事实派生，用于后续生成控制揭露节奏，不代表世界真相。
                </p>
                <ul className="mt-3 grid gap-2">
                  {recentReaderKnowledge.map((entry) => (
                    <li
                      className="rounded-[10px] border border-slate-700/60 bg-slate-950/20 px-3 py-2 text-sm text-sky-100"
                      key={entry.id}
                    >
                      <span className="font-medium">
                        {readerKnowledgeStateLabels[entry.readerState]}
                      </span>
                      {" · "}
                      {entry.subject}
                      <span className="ml-2 text-xs text-slate-400">
                        {entry.evidence}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </ContinuitySection>
        </GlassPanel>
        <section className="grid gap-5 lg:grid-cols-2">
          <GlassPanel className="p-5">
            <ContinuitySection
              title={
                <>
                  <SectionLabel>Narrative Threads</SectionLabel>
                  <h2 className="mt-2 text-xl font-semibold text-slate-50">
                    叙事线
                  </h2>
                </>
              }
            >
              <div className="mt-4 grid gap-2">
                {project.narrativeThreads.slice(0, 40).map((thread) => (
                  <details
                    key={thread.id}
                    className="rounded-[12px] border border-slate-700/70 bg-slate-950/30 p-3"
                  >
                    <summary className="cursor-pointer text-sm font-semibold text-slate-100">
                      {thread.title || "未命名叙事线"}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        {threadKindLabels[thread.kind]} ·{" "}
                        {threadStatusLabels[thread.status]}
                      </span>
                    </summary>
                    <form
                      action={saveNarrativeThreadAction}
                      className="mt-3 grid gap-2"
                    >
                      <input
                        type="hidden"
                        name="projectId"
                        value={project.id}
                      />
                      <input type="hidden" name="threadId" value={thread.id} />
                      <ThreadFields thread={thread} />
                      <button
                        className={secondaryButtonClassName}
                        type="submit"
                      >
                        保存叙事线
                      </button>
                    </form>
                  </details>
                ))}
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-amber-200">
                  + 新增叙事线
                </summary>
                <form
                  action={saveNarrativeThreadAction}
                  className="mt-3 grid gap-2"
                >
                  <input type="hidden" name="projectId" value={project.id} />
                  <ThreadFields />
                  <button className={primaryButtonClassName} type="submit">
                    保存
                  </button>
                </form>
              </details>
            </ContinuitySection>
          </GlassPanel>
          <GlassPanel className="p-5">
            <ContinuitySection
              title={
                <>
                  <SectionLabel>Current State</SectionLabel>
                  <h2 className="mt-2 text-xl font-semibold text-slate-50">
                    当前状态
                  </h2>
                </>
              }
            >
              <div className="mt-4 grid gap-2">
                {currentStateEntries.slice(0, 40).map((entry) => (
                  <details
                    key={entry.id}
                    className="rounded-[12px] border border-slate-700/70 bg-slate-950/30 p-3"
                  >
                    <summary className="cursor-pointer text-sm font-semibold text-slate-100">
                      {entry.subject || "未命名对象"}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        {stateKindLabels[entry.kind]}
                      </span>
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {currentStateSourceLabel(
                          project,
                          entry.sourceChapterId,
                        )}
                      </span>
                    </summary>
                    <form
                      action={saveCurrentStateAction}
                      className="mt-3 grid gap-2"
                    >
                      <input
                        type="hidden"
                        name="projectId"
                        value={project.id}
                      />
                      <input type="hidden" name="stateId" value={entry.id} />
                      <StateFields entry={entry} chapters={project.chapters} />
                      <button
                        className={secondaryButtonClassName}
                        type="submit"
                      >
                        保存状态
                      </button>
                    </form>
                  </details>
                ))}
                {!currentStateEntries.length ? (
                  <p className="text-sm text-slate-400">
                    当前定位章节尚无状态记录。
                  </p>
                ) : null}
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-amber-200">
                  + 新增当前状态
                </summary>
                <form
                  action={saveCurrentStateAction}
                  className="mt-3 grid gap-2"
                >
                  <input type="hidden" name="projectId" value={project.id} />
                  <StateFields chapters={project.chapters} />
                  <button className={primaryButtonClassName} type="submit">
                    保存
                  </button>
                </form>
              </details>
            </ContinuitySection>
          </GlassPanel>
        </section>
      </div>
    </WorkbenchShell>
  );
}
