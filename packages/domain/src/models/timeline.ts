export interface StoryCalendarMonth {
  id: string;
  name: string;
  days: number;
}

export interface StoryCalendar {
  id: string;
  name: string;
  monthsPerYear: number;
  daysPerMonth: number;
  hoursPerDay?: number;
  months?: StoryCalendarMonth[];
}

export interface StoryDate {
  calendarId: string;
  year: number;
  month?: number;
  day?: number;
}

export interface TimelineEvent {
  id: string;
  title: string;
  start: StoryDate;
  end?: StoryDate;
  description: string;
  color?: string;
  linkedEntityIds: string[];
}

export interface TimelineEra {
  id: string;
  title: string;
  start: StoryDate;
  end: StoryDate;
  color: string;
  description: string;
}

export interface TimelineCamera {
  centerYear: number;
  pixelsPerYear: number;
}

export type TimelinePrecision = "year" | "month" | "day" | "time";

export interface TimelineViewSettings {
  afterYearLabel: string;
  beforeYearLabel: string;
  calendarMode: "earth" | "custom";
  precision: TimelinePrecision;
  rangeEndYear: number;
  rangeStartYear: number;
  yearOrigin: "open-past" | "year-zero";
}

export interface TimelineDocument {
  id: string;
  calendars: StoryCalendar[];
  activeCalendarId: string;
  events: TimelineEvent[];
  eras: TimelineEra[];
  camera: TimelineCamera;
  view?: TimelineViewSettings;
  modifiedAt: string;
}
