import { createId } from "@kaminoval/common";
import {
  NARRATIVE_ORDER_OPTIONS,
  SCENE_DENSITY_OPTIONS,
  TURN_DENSITY_OPTIONS,
  WRITING_PACING_OPTIONS,
  WRITING_TECHNIQUE_OPTIONS,
  normalizeWritingGuidance,
  type WritingGuidance,
} from "@kaminoval/domain";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { parseWritingGuidanceFormData } from "../../../../lib/writing-guidance-form";
import { Button } from "../../../../components/ui/button";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { StrategyCreateDialog } from "./strategy-create-dialog";
import { WritingGuidanceControls, type GuidanceOption } from "./writing-guidance-controls";

interface WritingStrategyPageProps {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ strategyId?: string; new?: string }>;
}

const DEFAULT_STRATEGY_ID = "project-default-strategy";
const DEFAULT_STRATEGY_NAME = "默认写作策略";
const fieldClass =
  "w-full rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

const pacingOptions: GuidanceOption[] = WRITING_PACING_OPTIONS.map((value) => ({
  value,
  label: value,
  description: value === "慢燃" ? "延长铺垫与情绪累积" : value === "紧凑" ? "缩短过渡、集中推进冲突" : "在铺垫与推进之间保持稳定呼吸",
}));

const narrativeOrderOptions: GuidanceOption[] = NARRATIVE_ORDER_OPTIONS.map((value) => ({
  value,
  label: value,
  description: value === "顺叙" ? "按事件发生顺序推进" : value === "倒叙" ? "从结果回望原因" : value === "插叙" ? "在主线中补足关键往事" : value === "双线并行" ? "两条线索交替推进" : "以不同时间或视角交错揭示信息",
}));

const sceneExpansionOptions: GuidanceOption[] = [
  { value: "场景为主", label: "充分展开（场景为主）", description: "重点段落以可见行动、环境与互动呈现。" },
  { value: "场景与概述均衡", label: "均衡推进（场景与概述并用）", description: "关键节点展开，其余过程用概述衔接。" },
  { value: "概述为主", label: "压缩推进（概述为主）", description: "快速跨越重复或低张力过程，聚焦结果。" },
];

const sceneDensityOptions: GuidanceOption[] = SCENE_DENSITY_OPTIONS.map((value) => ({
  value,
  label: value,
  description: value === "舒展" ? "少场景、长停留，突出氛围与心理" : value === "密集" ? "多场景、快切换，突出事件链推进" : "每章以有限场景承载主要冲突与变化",
}));

const turnDensityOptions: GuidanceOption[] = TURN_DENSITY_OPTIONS.map((value) => ({
  value,
  label: value,
  description: value === "留白" ? "减少显性反转，为情绪与余韵留出空间" : value === "高密度" ? "增加选择、阻碍、揭示与反转" : "在章中保留一个主要变化点与必要转折",
}));

const techniqueDescriptions: Record<string, string> = {
  "展示而非讲述": "优先用动作、细节与反应呈现事实。",
  "对话推进": "让关系、冲突与信息在对白中前进。",
  "感官细节": "以声音、触感、气味和视觉强化临场感。",
  "伏笔回收": "让前文线索在关键处回应或产生意义。",
  "悬念留白": "在段尾或章末留下未完成的信息与问题。",
  "内心独白": "适度呈现人物正在发生的判断与摇摆。",
  "动作承载情绪": "用行为变化代替直接说明情绪。",
};

const techniqueOptions: GuidanceOption[] = WRITING_TECHNIQUE_OPTIONS.map((value) => ({
  value,
  label: value,
  description: techniqueDescriptions[value],
}));

function strategyHref(projectId: string, strategyId?: string) {
  return `/projects/${projectId}/strategies${strategyId ? `?strategyId=${encodeURIComponent(strategyId)}` : ""}`;
}

function createStrategyHref(projectId: string) {
  return `${strategyHref(projectId)}?new=1`;
}

async function createStrategyAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const now = new Date().toISOString();
  const strategy = {
    ...normalizeWritingGuidance(project.writingGuidance),
    createdAt: now,
    description: String(formData.get("description") ?? "").trim(),
    id: createId("writing_strategy"),
    modifiedAt: now,
    name: String(formData.get("name") ?? "").trim() || "新写作策略",
  };
  project.writingStrategies.unshift(strategy);
  project.modifiedAt = now;
  await storage.saveProject(project);
  redirect(strategyHref(projectId, strategy.id));
}

async function selectStrategyAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "").trim();
  const strategyId = String(formData.get("strategyId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();
  if (strategyId !== DEFAULT_STRATEGY_ID && !project.writingStrategies.some((item) => item.id === strategyId)) notFound();

  project.activeWritingStrategyId = strategyId === DEFAULT_STRATEGY_ID ? undefined : strategyId;
  project.modifiedAt = new Date().toISOString();
  await storage.saveProject(project);
  redirect(strategyHref(projectId, strategyId));
}

async function saveGuidanceAction(formData: FormData) {
  "use server";
  const projectId = String(formData.get("projectId") ?? "").trim();
  const strategyId = String(formData.get("strategyId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);
  if (!project) notFound();

  const guidance = parseWritingGuidanceFormData(formData);
  const now = new Date().toISOString();
  if (strategyId === DEFAULT_STRATEGY_ID) {
    project.writingGuidance = guidance;
  } else {
    const strategy = project.writingStrategies.find((item) => item.id === strategyId);
    if (!strategy) notFound();
    Object.assign(strategy, guidance, {
      description: String(formData.get("description") ?? "").trim(),
      modifiedAt: now,
      name: String(formData.get("name") ?? "").trim() || strategy.name,
    });
  }
  project.modifiedAt = now;
  await storage.saveProject(project);
  redirect(strategyHref(projectId, strategyId));
}

function GuidanceForm({
  guidance,
  projectId,
  strategy,
}: {
  guidance: WritingGuidance;
  projectId: string;
  strategy: { id: string; name: string; description: string };
}) {
  const isDefault = strategy.id === DEFAULT_STRATEGY_ID;

  return (
    <form action={saveGuidanceAction} className="mt-5 grid gap-4 md:grid-cols-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="strategyId" value={strategy.id} />
      <label className="md:col-span-3">
        <span className="mb-1 block text-sm font-medium text-slate-700">策略名称</span>
        <input className={fieldClass} name="name" defaultValue={strategy.name} disabled={isDefault} />
      </label>
      <label className="md:col-span-3">
        <span className="mb-1 block text-sm font-medium text-slate-700">策略说明与适用场景</span>
        <textarea
          className={fieldClass}
          name="description"
          rows={3}
          defaultValue={strategy.description}
          disabled={isDefault}
          placeholder="例如：用于追逐、揭露或高压转折章节；采用高信息密度与短句推进。"
        />
      </label>
      <WritingGuidanceControls
        defaults={guidance}
        pacingOptions={pacingOptions}
        narrativeOrderOptions={narrativeOrderOptions}
        sceneExpansionOptions={sceneExpansionOptions}
        sceneDensityOptions={sceneDensityOptions}
        turnDensityOptions={turnDensityOptions}
        techniqueOptions={techniqueOptions}
      />
      <label className="md:col-span-3">
        <span className="mb-1 block text-sm font-medium text-slate-700">章末落点与额外约束</span>
        <textarea
          className={fieldClass}
          name="guidanceCustomDirective"
          rows={4}
          defaultValue={guidance.customDirective}
          placeholder="例如：章末留下未解问题；冲突段用短句推进；不要解释角色的全部动机。"
        />
      </label>
      <div className="md:col-span-3"><Button type="submit">保存写作策略</Button></div>
    </form>
  );
}

export default async function WritingStrategyPage({ params, searchParams }: WritingStrategyPageProps) {
  const { projectId } = await params;
  const { new: isCreating, strategyId } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);
  if (!project) notFound();

  const defaultStrategy = {
    ...normalizeWritingGuidance(project.writingGuidance),
    description: "项目未指定章节策略时使用的默认写作策略。",
    id: DEFAULT_STRATEGY_ID,
    name: DEFAULT_STRATEGY_NAME,
  };
  const selected = strategyId === DEFAULT_STRATEGY_ID
    ? defaultStrategy
    : strategyId
      ? project.writingStrategies.find((item) => item.id === strategyId) ?? null
      : null;
  if (strategyId && !selected) notFound();
  const activeStrategy = project.writingStrategies.find((item) => item.id === project.activeWritingStrategyId) ?? defaultStrategy;
  const isActive = selected?.id === activeStrategy.id;

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="写作策略档案"
      leftRail={<KunProjectSidebar activeArea="strategies" activeWritingStrategyId={selected?.id} project={project} />}
      tabTitle={selected?.name || "写作策略"}
      title={`${project.name} · 写作策略`}
      variant="detail"
    >
      <div className="kv-entity-page space-y-5">
        {selected ? (
          <GlassPanel className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <SectionLabel>写作策略详情</SectionLabel>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900">{selected.name}</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{selected.description || "为指定章节准备独立的叙事推进方式、篇幅分配和技法组合。"}</p>
              </div>
              <form action={selectStrategyAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="strategyId" value={selected.id} />
                <Button type="submit" variant={isActive ? "outline" : "default"}>{isActive ? "当前使用" : "设为当前策略"}</Button>
              </form>
            </div>
            <GuidanceForm guidance={normalizeWritingGuidance(selected)} projectId={project.id} strategy={selected} />
          </GlassPanel>
        ) : (
          <GlassPanel className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <SectionLabel>策略库</SectionLabel>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900">写作策略</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">每条策略都是可复用的章节生成设定。选择策略后，雪花生成会按它的节奏、场景比例、转折密度与技法组合执行。</p>
              </div>
              <Button asChild><Link href={createStrategyHref(project.id)}>新增策略</Link></Button>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {[defaultStrategy, ...project.writingStrategies].map((item) => {
                const using = item.id === activeStrategy.id;
                return (
                  <Link key={item.id} href={strategyHref(project.id, item.id)} className={`rounded-[16px] border p-4 transition ${using ? "border-sky-400 bg-sky-50 shadow-sm shadow-sky-100" : "border-slate-200 bg-white hover:bg-amber-50"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <strong className="text-slate-900">{item.name}</strong>
                        <p className="mt-1 text-sm text-slate-600">{item.description || "尚未填写策略说明。"}</p>
                        <p className="mt-2 text-sm text-slate-500">{item.pacing} · {item.turnDensity} · {item.techniques.join("、") || "未指定技法"}</p>
                      </div>
                      {using ? <span className="shrink-0 rounded-full bg-sky-500 px-2 py-1 text-xs font-semibold text-white">当前使用</span> : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          </GlassPanel>
        )}
      </div>
      {isCreating === "1" ? (
        <StrategyCreateDialog
          closeHref={strategyHref(project.id)}
          createAction={createStrategyAction}
          projectId={project.id}
        />
      ) : null}
    </WorkbenchShell>
  );
}
