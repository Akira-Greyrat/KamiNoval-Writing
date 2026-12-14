"use client";

import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import { Checkbox, Select } from "radix-ui";
import { useEffect, useState } from "react";

export interface GuidanceOption {
  description?: string;
  label: string;
  value: string;
}

const triggerClassName =
  "flex h-11 w-full items-center justify-between rounded-[10px] border border-slate-200 bg-white px-3 text-left text-sm text-slate-800 outline-none transition focus-visible:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-200 data-[state=open]:border-sky-400";

function GuidanceSelect({
  defaultValue,
  description,
  label,
  name,
  options,
}: {
  defaultValue: string;
  description: string;
  label: string;
  name: string;
  options: GuidanceOption[];
}) {
  const [value, setValue] = useState(defaultValue);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => setValue(defaultValue), [defaultValue]);

  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-semibold text-slate-800">{label}</span>
      <span className="min-h-9 text-xs leading-5 text-slate-500">{description}</span>
      <Select.Root name={name} value={value} onValueChange={setValue}>
        <Select.Trigger className={triggerClassName} aria-label={label}>
          <Select.Value>{selected?.label}</Select.Value>
          <Select.Icon className="text-slate-500"><ChevronDownIcon /></Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            className="z-[100] overflow-hidden rounded-[12px] border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/15"
            position="popper"
            sideOffset={6}
          >
            <Select.Viewport className="min-w-[var(--radix-select-trigger-width)]">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="relative flex cursor-pointer select-none items-center rounded-[8px] py-2 pl-8 pr-3 text-sm text-slate-700 outline-none data-[highlighted]:bg-amber-50 data-[state=checked]:bg-sky-50 data-[state=checked]:text-slate-900"
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="absolute left-2 inline-flex items-center text-sky-600">
                    <CheckIcon />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </label>
  );
}

export function WritingGuidanceControls({
  defaults,
  narrativeOrderOptions,
  pacingOptions,
  sceneDensityOptions,
  sceneExpansionOptions,
  techniqueOptions,
  turnDensityOptions,
}: {
  defaults: {
    narrativeOrder: string;
    pacing: string;
    sceneDensity: string;
    sceneSummaryBalance: string;
    techniques: string[];
    turnDensity: string;
  };
  narrativeOrderOptions: GuidanceOption[];
  pacingOptions: GuidanceOption[];
  sceneDensityOptions: GuidanceOption[];
  sceneExpansionOptions: GuidanceOption[];
  techniqueOptions: GuidanceOption[];
  turnDensityOptions: GuidanceOption[];
}) {
  const [techniques, setTechniques] = useState(defaults.techniques);

  useEffect(() => setTechniques(defaults.techniques), [defaults.techniques]);

  return (
    <>
      <section className="md:col-span-3 rounded-[14px] border border-slate-100 bg-slate-50/70 p-4">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-900">叙事推进</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">决定故事以什么速度、什么顺序把事件交给读者。</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <GuidanceSelect
            label="叙事节奏"
            description="控制句段呼吸与事件推进速度。"
            name="guidancePacing"
            defaultValue={defaults.pacing}
            options={pacingOptions}
          />
          <GuidanceSelect
            label="叙事顺序"
            description="决定按时间线、回忆或多线方式揭示信息。"
            name="guidanceNarrativeOrder"
            defaultValue={defaults.narrativeOrder}
            options={narrativeOrderOptions}
          />
          <GuidanceSelect
            label="转折密度"
            description="控制每章关键选择、反转或信息揭露的频率。"
            name="guidanceTurnDensity"
            defaultValue={defaults.turnDensity}
            options={turnDensityOptions}
          />
        </div>
      </section>

      <section className="md:col-span-3 rounded-[14px] border border-slate-100 bg-slate-50/70 p-4">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-900">场景调度与信息投放</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">控制正文把镜头留在场景中的时间，以及概述推进信息的比例。</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <GuidanceSelect
            label="场景展开程度"
            description="“充分展开”会多写行动、环境与互动；“压缩推进”会用概述跨越非关键过程。"
            name="guidanceSceneSummaryBalance"
            defaultValue={defaults.sceneSummaryBalance}
            options={sceneExpansionOptions}
          />
          <GuidanceSelect
            label="场景密度"
            description="控制每章安排的独立场景数量与单个场景承载的信息量。"
            name="guidanceSceneDensity"
            defaultValue={defaults.sceneDensity}
            options={sceneDensityOptions}
          />
        </div>
      </section>

      <fieldset className="md:col-span-3 rounded-[14px] border border-slate-100 bg-slate-50/70 p-4">
        <legend className="px-1 text-base font-semibold text-slate-900">写作技法</legend>
        <p className="mb-4 text-sm leading-6 text-slate-500">勾选本策略优先使用的表达手段；可多选，未勾选的技法不会被强制要求。</p>
        <div className="flex flex-wrap gap-2.5">
          {techniqueOptions.map((option) => {
            const checked = techniques.includes(option.value);
            return (
              <label
                key={option.value}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 text-sm transition ${checked ? "border-sky-300 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
                title={option.description}
              >
                <Checkbox.Root
                  checked={checked}
                  className="flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-slate-300 bg-white text-white outline-none focus-visible:ring-2 focus-visible:ring-sky-300 data-[state=checked]:border-sky-600 data-[state=checked]:bg-sky-600"
                  name="guidanceTechnique"
                  value={option.value}
                  onCheckedChange={(next) => {
                    setTechniques((current) =>
                      next ? [...current, option.value] : current.filter((item) => item !== option.value),
                    );
                  }}
                >
                  <Checkbox.Indicator><CheckIcon /></Checkbox.Indicator>
                </Checkbox.Root>
                {option.label}
              </label>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}
