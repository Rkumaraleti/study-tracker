export type Mode = 'url' | 'offline';
export type Status = 'pending' | 'in_progress' | 'done';
export type Confidence = 'solid' | 'okay' | 'needs_revision';

export interface Lesson {
  id: string;
  date: string; // YYYY-MM-DD
  subject: string;
  title: string;
  plannedMin: number;
  mode: Mode;
  url?: string;
  status: Status;
  leftOffAt?: string;
  confidence?: Confidence;
  time?: string; // optional HH:MM start time
  slotId?: string; // set when filled in from the timetable
  studiedMin?: number; // minutes already studied in stopped sessions of this lesson
  custom?: boolean; // edited for this day only; the timetable no longer overwrites it
}

export interface SessionLog {
  id: string;
  lessonId: string;
  date: string;
  subject: string;
  lessonTitle: string;
  mode: Mode;
  plannedMin: number;
  actualMin: number;
  completed: boolean;
  confidence?: Confidence;
  startedAt: number;
  endedAt: number;
}

export interface ActiveTimer {
  lessonId: string;
  tabId?: number;
  windowId?: number; // the popup we opened for a URL lesson
  note?: string; // 'left off at' note carried into a continued session
  mode: Mode;
  subject: string;
  lessonTitle: string;
  plannedMs: number;
  startedAt: number;
  accumulatedMs: number;
  isPaused: boolean;
  isOvertime: boolean;
  isBreak?: boolean;
  // Internal bookkeeping
  sessionStartedAt?: number;
  pausedBy?: 'idle' | 'tab';
  resume?: { plannedMs: number; accumulatedMs: number };
}

export interface TimetableSlot {
  id: string;
  weekday: number; // 0 = Monday ... 6 = Sunday
  subject: string;
  title: string;
  plannedMin: number;
  time?: string;
  url?: string;
  exceptions?: string[]; // dates deleted for that day only
  from?: string; // first date the slot applies (default: today)
  until?: string; // last date it applies (default: rolling 4 weeks)
}

export interface SkipRange {
  id: string;
  from: string;
  to: string;
  reason?: string;
}

export interface LastResult {
  id: string;
  lessonId: string;
  kind: 'done' | 'stopped';
  subject: string;
  lessonTitle: string;
  actualMin: number;
  mode: Mode;
  tabId?: number;
  at: number;
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  solid: 'Solid',
  okay: 'Okay',
  needs_revision: 'Needs Revision',
};
