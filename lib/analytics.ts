import { addDays, daysInMonth, parseDate, startOfWeek, todayStr } from './dates';
import { nextStudyDay, isSkipped } from './timetable';
import type { Lesson, SessionLog, SkipRange } from './types';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

function bySubject(sessions: SessionLog[]) {
  const map = new Map<string, number>();
  for (const s of sessions) map.set(s.subject, (map.get(s.subject) ?? 0) + s.actualMin);
  return [...map.entries()].map(([subject, min]) => ({ subject, min })).sort((a, b) => b.min - a.min);
}

const WINDOWS = [
  { label: 'Morning (5-12)', test: (h: number) => h >= 5 && h < 12 },
  { label: 'Afternoon (12-17)', test: (h: number) => h >= 12 && h < 17 },
  { label: 'Evening (17-22)', test: (h: number) => h >= 17 && h < 22 },
  { label: 'Night (22-5)', test: (h: number) => h >= 22 || h < 5 },
];

export function peakWindows(sessions: SessionLog[]) {
  const rows = WINDOWS.map((w) => {
    const inWin = sessions.filter((s) => w.test(new Date(s.startedAt).getHours()));
    const completed = inWin.filter((s) => s.completed).length;
    return {
      label: w.label,
      sessions: inWin.length,
      rate: inWin.length ? Math.round((completed / inWin.length) * 100) : 0,
    };
  });
  const ranked = rows.filter((r) => r.sessions > 0).sort((a, b) => b.rate - a.rate || b.sessions - a.sessions);
  return { rows, peak: ranked[0] ?? null };
}

export function weeklyReport(lessons: Lesson[], sessions: SessionLog[], weekStart: string) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const set = new Set(dates);
  const wl = lessons.filter((l) => set.has(l.date));
  const ws = sessions.filter((s) => set.has(s.date));
  const today = todayStr();
  const days = dates.map((date) => ({
    date,
    label: parseDate(date).toLocaleDateString(undefined, { weekday: 'short' }),
    planned: round1(sum(wl.filter((l) => l.date === date).map((l) => l.plannedMin)) / 60),
    actual: round1(sum(ws.filter((s) => s.date === date).map((s) => s.actualMin)) / 60),
  }));
  return {
    days,
    plannedHours: round1(sum(days.map((d) => d.planned))),
    actualHours: round1(sum(days.map((d) => d.actual))),
    subjects: bySubject(ws),
    lessonsPlanned: wl.length,
    lessonsDone: wl.filter((l) => l.status === 'done').length,
    carryOver: wl.filter((l) => l.status !== 'done' && l.date < today).length,
    ...peakWindows(ws),
  };
}

export function monthlyReport(lessons: Lesson[], sessions: SessionLog[], y: number, m0: number) {
  const prefix = `${y}-${String(m0 + 1).padStart(2, '0')}`;
  const ml = lessons.filter((l) => l.date.startsWith(prefix));
  const ms = sessions.filter((s) => s.date.startsWith(prefix));
  const n = daysInMonth(y, m0);
  const days = Array.from({ length: n }, (_, i) => {
    const date = `${prefix}-${String(i + 1).padStart(2, '0')}`;
    return { date, min: Math.round(sum(ms.filter((s) => s.date === date).map((s) => s.actualMin))) };
  });
  const subjects = [...new Set(ms.filter((s) => s.completed).map((s) => s.subject))];
  const accuracy = subjects
    .map((subject) => {
      const rows = ms.filter((s) => s.completed && s.subject === subject);
      const planned = sum(rows.map((r) => r.plannedMin)) / rows.length;
      const actual = sum(rows.map((r) => r.actualMin)) / rows.length;
      return { subject, planned: round1(planned), actual: round1(actual), n: rows.length };
    })
    .sort((a, b) => b.n - a.n);
  const done = ml.filter((l) => l.status === 'done').length;
  return {
    days,
    maxMin: Math.max(0, ...days.map((d) => d.min)),
    totalMin: sum(days.map((d) => d.min)),
    accuracy,
    lessonsTotal: ml.length,
    lessonsDone: done,
    planPct: ml.length ? Math.round((done / ml.length) * 100) : 0,
  };
}

export function overallReport(lessons: Lesson[], sessions: SessionLog[], skips: SkipRange[] = []) {
  const dates = [...new Set(sessions.filter((s) => s.actualMin > 0).map((s) => s.date))].sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const d of dates) {
    // Days off never break a streak.
    run = prev && nextStudyDay(prev, skips) <= d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  // Current streak counts back from today (or yesterday, if today has no session yet).
  let current = 0;
  const have = new Set(dates);
  const prevStudyDay = (from: string) => {
    let c = addDays(from, -1);
    while (isSkipped(c, skips)) c = addDays(c, -1);
    return c;
  };
  let cursor = have.has(todayStr()) ? todayStr() : prevStudyDay(todayStr());
  while (have.has(cursor)) {
    current++;
    cursor = prevStudyDay(cursor);
  }
  const online = sum(sessions.filter((s) => s.mode === 'url').map((s) => s.actualMin));
  const offline = sum(sessions.filter((s) => s.mode === 'offline').map((s) => s.actualMin));
  return {
    totalHours: round1(sum(sessions.map((s) => s.actualMin)) / 60),
    subjects: bySubject(sessions).map((s) => ({ subject: s.subject, hours: round1(s.min / 60) })),
    activeDays: dates.length,
    longestStreak: longest,
    currentStreak: current,
    online,
    offline,
    weak: lessons
      .filter((l) => l.confidence === 'needs_revision')
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export function weeklySummaryRows(sessions: SessionLog[], lessons: Lesson[]) {
  const starts = new Set<string>();
  for (const s of sessions) starts.add(startOfWeek(s.date));
  for (const l of lessons) starts.add(startOfWeek(l.date));
  return [...starts].sort().map((ws) => {
    const r = weeklyReport(lessons, sessions, ws);
    return {
      'Week starting': ws,
      'Planned hours': r.plannedHours,
      'Actual hours': r.actualHours,
      'Lessons planned': r.lessonsPlanned,
      'Lessons done': r.lessonsDone,
      'Carry-over': r.carryOver,
    };
  });
}

export const monthStartOf = (d = new Date()) => ({ y: d.getFullYear(), m0: d.getMonth() });