"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, WheelEvent } from "react";

import type { Period } from "@kaminoval/domain";

interface CharacterTimelineEditorProps {
  baseProfile: {
    appearance: string;
    backstory: string;
    motivation: string;
    name: string;
    personality: string;
  };
  initialPeriods: Period[];
}

interface EditablePeriod extends Period {
  draftId: string;
}

type TimelineEntry =
  | {
      id: "base";
      index: number;
      kind: "base";
      title: string;
      summary: string;
    }
  | {
      id: string;
      index: number;
      kind: "period";
      period: EditablePeriod;
      title: string;
      summary: string;
    };

function hasTimelineMetaNarration(value: string) {
  return /回答时|回复时|用户|AI|模型|提示词|prompt|Prompt/u.test(value);
}

function toEditablePeriod(period: Period, index: number): EditablePeriod {
  return {
    ...period,
    draftId: `${period.name || "period"}-${index}`,
  };
}

function toPeriod(period: EditablePeriod): Period {
  return {
    keyEvents: period.keyEvents,
    name: period.name,
    personalityShift: period.personalityShift,
    promptModifier: period.promptModifier,
    skillChanges: period.skillChanges,
    triggerAuto: period.triggerAuto,
    triggerCondition: period.triggerCondition,
  };
}

function joinPeriodSummary(period: EditablePeriod) {
  const events = period.keyEvents
    .map((event) => event.trim())
    .filter(Boolean)
    .join("；");
  const parts = [events, period.personalityShift.trim(), period.triggerCondition.trim()]
    .filter(Boolean)
    .filter((part) => !hasTimelineMetaNarration(part));

  return parts.join(" ") || "记录这个时期的人物经历、性格转变、关系牵连与叙事作用。";
}

function periodTriggerLabel(period: EditablePeriod) {
  const triggerCondition = period.triggerCondition.trim();

  if (triggerCondition && !hasTimelineMetaNarration(triggerCondition)) {
    return triggerCondition;
  }

  return period.triggerAuto ? "剧情阶段" : "手动标记";
}

function buildBaseSummary(baseProfile: CharacterTimelineEditorProps["baseProfile"]) {
  return (
    baseProfile.appearance.trim() ||
    baseProfile.personality.trim() ||
    baseProfile.motivation.trim() ||
    baseProfile.backstory.trim() ||
    "补充角色的外观、气质与初始状态。"
  );
}

function entryDistanceClass(entryIndex: number, activeIndex: number) {
  const distance = Math.abs(entryIndex - activeIndex);

  if (distance === 0) return "kv-character-timeline__entry--active";
  if (distance === 1) return "kv-character-timeline__entry--nearby";
  return "kv-character-timeline__entry--far";
}

export function CharacterTimelineEditor({
  baseProfile,
  initialPeriods,
}: CharacterTimelineEditorProps) {
  const [periods, setPeriods] = useState<EditablePeriod[]>(() =>
    initialPeriods.map(toEditablePeriod),
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const entryRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    setPeriods(initialPeriods.map(toEditablePeriod));
    setActiveIndex(0);
  }, [initialPeriods]);

  const serializedPeriods = JSON.stringify(periods.map(toPeriod));
  const entries = useMemo<TimelineEntry[]>(() => {
    const baseEntry: TimelineEntry = {
      id: "base",
      index: 0,
      kind: "base",
      title: baseProfile.name.trim() || "当前档案",
      summary: buildBaseSummary(baseProfile),
    };

    return [
      baseEntry,
      ...periods.map((period, index): TimelineEntry => ({
        id: period.draftId,
        index: index + 1,
        kind: "period",
        period,
        title: period.name.trim() || `时期 ${index + 1}`,
        summary: joinPeriodSummary(period),
      })),
    ];
  }, [baseProfile, periods]);

  function selectEntry(index: number) {
    const nextIndex = Math.max(0, Math.min(entries.length - 1, index));
    setActiveIndex(nextIndex);
    entryRefs.current[nextIndex]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaY) < 8) {
      return;
    }

    event.preventDefault();
    selectEntry(activeIndex + (event.deltaY > 0 ? 1 : -1));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowDown" || event.key === "PageDown") {
      event.preventDefault();
      selectEntry(activeIndex + 1);
    }

    if (event.key === "ArrowUp" || event.key === "PageUp") {
      event.preventDefault();
      selectEntry(activeIndex - 1);
    }
  }

  return (
    <section className="kv-character-timeline-panel" tabIndex={0} onKeyDown={handleKeyDown}>
      <input type="hidden" name="periodsJson" value={serializedPeriods} />
      <div className="kv-character-timeline" onWheel={handleWheel}>
        <div className="kv-character-timeline__spine" aria-hidden="true" />
        <div className="kv-character-timeline__entries" role="tablist" aria-label="角色时期">
          {entries.map((entry) => (
            <div
              key={entry.id}
              ref={(node) => {
                entryRefs.current[entry.index] = node;
              }}
              className={`kv-character-timeline__entry ${entryDistanceClass(entry.index, activeIndex)}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeIndex === entry.index}
                className="kv-character-timeline__title"
                onClick={() => selectEntry(entry.index)}
              >
                <span>{entry.index === 0 ? "当前" : String(entry.index).padStart(2, "0")}</span>
                <strong>{entry.title}</strong>
                <em>
                  {entry.kind === "base"
                    ? "主档案"
                    : periodTriggerLabel(entry.period)}
                </em>
              </button>
              <div className="kv-character-timeline__body">
                <button
                  type="button"
                  className="kv-character-timeline__summary"
                  onClick={() => selectEntry(entry.index)}
                >
                  <p>{entry.summary}</p>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
