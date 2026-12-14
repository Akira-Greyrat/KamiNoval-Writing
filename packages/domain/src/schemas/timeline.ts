import { z } from "zod";

import type { TimelineDocument } from "../models/timeline";

export const storyCalendarSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  monthsPerYear: z.number().int().min(1).max(100).default(12),
  daysPerMonth: z.number().int().min(1).max(1000).default(30),
  hoursPerDay: z.number().int().min(1).max(100).optional(),
  months: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        days: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
});

export const storyDateSchema = z.object({
  calendarId: z.string().min(1),
  year: z.number().int().min(-1_000_000).max(1_000_000),
  month: z.number().int().min(1).max(100).optional(),
  day: z.number().int().min(1).max(1000).optional(),
});

export const timelineEventSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(160),
    start: storyDateSchema,
    end: storyDateSchema.optional(),
    description: z.string().max(20_000).default(""),
    color: z.string().trim().optional(),
    linkedEntityIds: z.array(z.string().min(1)).default([]),
  })
  .refine((event) => !event.end || event.end.year >= event.start.year, {
    message: "Timeline event end must not precede its start.",
    path: ["end", "year"],
  });

export const timelineEraSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(160),
    start: storyDateSchema,
    end: storyDateSchema,
    color: z.string().trim().default("#8b5cf6"),
    description: z.string().max(20_000).default(""),
  })
  .refine((era) => era.end.year >= era.start.year, {
    message: "Timeline era end must not precede its start.",
    path: ["end", "year"],
  });

export function createDefaultTimelineDocument(
  modifiedAt = new Date().toISOString(),
): TimelineDocument {
  return {
    id: "project-timeline",
    calendars: [
      {
        id: "story-calendar",
        name: "故事历",
        monthsPerYear: 12,
        daysPerMonth: 30,
        hoursPerDay: 24,
        months: Array.from({ length: 12 }, (_, index) => ({
          id: `story-month-${index + 1}`,
          name: `第 ${index + 1} 月`,
          days: 30,
        })),
      },
    ],
    activeCalendarId: "story-calendar",
    events: [],
    eras: [],
    camera: {
      centerYear: 0,
      pixelsPerYear: 42,
    },
    view: {
      afterYearLabel: "ABY",
      beforeYearLabel: "BBY",
      calendarMode: "custom",
      precision: "day",
      rangeEndYear: 100,
      rangeStartYear: -100,
      yearOrigin: "open-past",
    },
    modifiedAt,
  };
}

export const timelineDocumentSchema = z
  .object({
    id: z.string().min(1).default("project-timeline"),
    calendars: z.array(storyCalendarSchema).min(1),
    activeCalendarId: z.string().min(1),
    events: z.array(timelineEventSchema).default([]),
    eras: z.array(timelineEraSchema).default([]),
    camera: z
      .object({
        centerYear: z.number().finite().min(-1_000_000).max(1_000_000),
        pixelsPerYear: z.number().finite().min(2).max(128),
      })
      .default({
        centerYear: 0,
        pixelsPerYear: 42,
      }),
    view: z
      .object({
        afterYearLabel: z.string().trim().max(24).default("ABY"),
        beforeYearLabel: z.string().trim().max(24).default("BBY"),
        calendarMode: z.enum(["earth", "custom"]).default("custom"),
        precision: z.enum(["year", "month", "day", "time"]).default("day"),
        rangeEndYear: z.number().int().min(-1_000_000).max(1_000_000),
        rangeStartYear: z.number().int().min(-1_000_000).max(1_000_000),
        yearOrigin: z.enum(["open-past", "year-zero"]).default("open-past"),
      })
      .refine((view) => view.rangeEndYear > view.rangeStartYear, {
        message: "Timeline range end must be after its start.",
        path: ["rangeEndYear"],
      })
      .optional(),
    modifiedAt: z
      .string()
      .datetime()
      .default(() => new Date().toISOString()),
  })
  .superRefine((document, context) => {
    const calendarIds = new Set(
      document.calendars.map((calendar) => calendar.id),
    );
    if (!calendarIds.has(document.activeCalendarId)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Active calendar must exist.",
        path: ["activeCalendarId"],
      });
    }

    for (const [index, event] of document.events.entries()) {
      if (!calendarIds.has(event.start.calendarId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Event calendar must exist.",
          path: ["events", index, "start", "calendarId"],
        });
      }
      if (event.end && !calendarIds.has(event.end.calendarId)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Event end calendar must exist.",
          path: ["events", index, "end", "calendarId"],
        });
      }
    }
    for (const [index, era] of document.eras.entries()) {
      if (
        !calendarIds.has(era.start.calendarId) ||
        !calendarIds.has(era.end.calendarId)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Era calendars must exist.",
          path: ["eras", index],
        });
      }
    }
  });
