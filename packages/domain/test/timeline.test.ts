import { describe, expect, it } from "vitest";

import {
  createDefaultTimelineDocument,
  createEmptyProject,
  projectDataSchema,
  timelineDocumentSchema,
} from "../src";

describe("project timeline document", () => {
  it("migrates legacy projects with a story calendar", () => {
    const { timelineDocument: _timeline, ...legacy } = createEmptyProject();
    const parsed = projectDataSchema.parse(legacy);
    expect(parsed.timelineDocument.activeCalendarId).toBe("story-calendar");
    expect(parsed.timelineDocument.camera).toEqual({
      centerYear: 0,
      pixelsPerYear: 42,
    });
  });

  it("supports negative years, events, eras and custom calendars", () => {
    const document = createDefaultTimelineDocument("2026-07-28T10:00:00.000Z");
    document.calendars.push({
      id: "tide-calendar",
      name: "潮汐历",
      monthsPerYear: 8,
      daysPerMonth: 45,
    });
    document.activeCalendarId = "tide-calendar";
    document.events.push({
      id: "event",
      title: "第一次退潮",
      start: { calendarId: "tide-calendar", year: -12, month: 2, day: 3 },
      description: "",
      linkedEntityIds: ["character_keeper"],
    });
    document.eras.push({
      id: "era",
      title: "旧钟时代",
      start: { calendarId: "tide-calendar", year: -20 },
      end: { calendarId: "tide-calendar", year: 4 },
      color: "#8b5cf6",
      description: "潮汐纪元之前的城市历史。",
    });

    expect(timelineDocumentSchema.parse(document).events[0]?.start.year).toBe(
      -12,
    );
    expect(timelineDocumentSchema.parse(document).view?.precision).toBe("day");
    expect(timelineDocumentSchema.parse(document).eras[0]?.description).toBe(
      "潮汐纪元之前的城市历史。",
    );
  });

  it("persists custom timeline range and calendar month definitions", () => {
    const document = createDefaultTimelineDocument();
    document.view = {
      ...document.view!,
      rangeStartYear: 1500,
      rangeEndYear: 1900,
    };
    document.calendars[0]!.months = [
      { id: "frost", name: "霜月", days: 31 },
      { id: "tide", name: "潮月", days: 29 },
    ];
    document.calendars[0]!.monthsPerYear = 2;

    const parsed = timelineDocumentSchema.parse(document);
    expect(parsed.view?.rangeStartYear).toBe(1500);
    expect(parsed.calendars[0]?.months?.[1]?.name).toBe("潮月");
  });

  it("persists the full interactive zoom range", () => {
    const document = createDefaultTimelineDocument();
    document.camera.pixelsPerYear = 2;
    expect(timelineDocumentSchema.parse(document).camera.pixelsPerYear).toBe(2);

    document.camera.pixelsPerYear = 128;
    expect(timelineDocumentSchema.parse(document).camera.pixelsPerYear).toBe(
      128,
    );
  });

  it("rejects eras whose end precedes their start", () => {
    const document = createDefaultTimelineDocument();
    document.eras.push({
      id: "bad",
      title: "倒置时代",
      start: { calendarId: "story-calendar", year: 10 },
      end: { calendarId: "story-calendar", year: 2 },
      color: "#000000",
      description: "",
    });
    expect(() => timelineDocumentSchema.parse(document)).toThrow();
  });

  it("supports duration events and rejects an inverted duration", () => {
    const document = createDefaultTimelineDocument();
    document.events.push({
      id: "duration-event",
      title: "远征",
      start: { calendarId: "story-calendar", year: 12 },
      end: { calendarId: "story-calendar", year: 18 },
      description: "",
      linkedEntityIds: [],
    });
    expect(timelineDocumentSchema.parse(document).events[0]?.end?.year).toBe(
      18,
    );

    document.events[0]!.end = {
      calendarId: "story-calendar",
      year: 8,
    };
    expect(() => timelineDocumentSchema.parse(document)).toThrow();
  });
});
