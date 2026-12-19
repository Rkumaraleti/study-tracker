import { addDays, parseDate, todayStr } from './dates';
import { lessonsItem, skipsItem, timetableItem, uid } from './storage';
import type { Lesson, SkipRange, TimetableSlot } from './types';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const isSkipped = (date: string, skips: SkipRange[]) =>
  skips.find((s) => s.from <= date && date <= s.to);

export function nextStudyDay(after: string, skips: SkipRange[]) {
  let d = addDays(after, 1);
  while (isSkipped(d, skips)) d = addDays(d, 1);
  return d;
}

/** Mark days off; optionally push unfinished lessons in that range to the next study day. */
export async function addSkipRange(from: string, to: string, reason: string, movePending: boolean) {
  const range: SkipRange = { id: uid(), from, to, reason: reason.trim() || undefined };
  const skips = [...(await skipsItem.getValue()), range];
  await skipsItem.setValue(skips);
  if (!movePending) return 0;
  const target = nextStudyDay(to, skips);
  let moved = 0;
  const lessons = await lessonsItem.getValue();
  await lessonsItem.setValue(
    lessons.map((l) => {
      if (l.status !== 'done' && !(l.slotId && !l.custom) && l.date >= from && l.date <= to) {
        moved++;
        return { ...l, date: target };
      }
      return l;
    }),
  );
  return moved;
}

export async function removeSkip(id: string) {
  await skipsItem.setValue((await skipsItem.getValue()).filter((s) => s.id !== id));
}

export const HORIZON_DAYS = 28;
const MAX_DAYS = 366;

const fromSlot = (s: TimetableSlot, id: string, date: string): Lesson => ({
  id,
  date,
  subject: s.subject,
  title: s.title,
  plannedMin: s.plannedMin,
  mode: s.url ? 'url' : 'offline',
  url: s.url,
  time: s.time,
  slotId: s.id,
  status: 'pending',
});

const same = (a: Lesson, b: Lesson) =>
  a.subject === b.subject && a.title === b.title && a.plannedMin === b.plannedMin &&
  a.time === b.time && a.url === b.url && a.mode === b.mode;

/**
 * Keeps upcoming lessons in step with the weekly template: fills the next few weeks,
 * applies slot edits, and drops untouched lessons whose slot or day no longer applies.
 * Lessons that were started, annotated or edited for one day are never overwritten.
 */
export async function syncTimetable() {
  const [slots, skips, lessons] = await Promise.all([
    timetableItem.getValue(),
    skipsItem.getValue(),
    lessonsItem.getValue(),
  ]);
  const today = todayStr();
  const desired = new Map<string, { slot: TimetableSlot; date: string }>();
  for (const slot of slots) {
    // With an end date, fill all the way to it (capped at a year); otherwise a rolling window.
    const first = slot.from && slot.from > today ? slot.from : today;
    const cap = addDays(today, slot.until ? MAX_DAYS : HORIZON_DAYS);
    const last = slot.until && slot.until < cap ? slot.until : cap;
    for (let d = first; d <= last; d = addDays(d, 1)) {
      const weekday = (parseDate(d).getDay() + 6) % 7;
      if (slot.weekday !== weekday || isSkipped(d, skips) || slot.exceptions?.includes(d)) continue;
      desired.set(`${slot.id}|${d}`, { slot, date: d });
    }
  }

  let changed = false;
  const seen = new Set<string>();
  const next: Lesson[] = [];
  for (const l of lessons) {
    if (!l.slotId || l.date < today) {
      next.push(l);
      continue;
    }
    const key = `${l.slotId}|${l.date}`;
    const want = desired.get(key);
    const untouched = l.status === 'pending' && !l.leftOffAt && !l.custom;
    if (!want) {
      if (untouched) changed = true;
      else next.push(l);
      continue;
    }
    if (seen.has(key)) {
      changed = true; // duplicate
      continue;
    }
    seen.add(key);
    if (untouched) {
      const updated = { ...fromSlot(want.slot, l.id, want.date) };
      if (!same(l, updated)) changed = true;
      next.push(updated);
    } else next.push(l);
  }
  for (const [key, { slot, date }] of desired) {
    if (!seen.has(key)) {
      next.push(fromSlot(slot, uid(), date));
      changed = true;
    }
  }
  if (changed) await lessonsItem.setValue(next);
}

/** Delete a lesson; for a timetable lesson, only for that day. */
export async function deleteLesson(l: Lesson) {
  if (l.slotId) {
    const slots = await timetableItem.getValue();
    await timetableItem.setValue(
      slots.map((s) => (s.id === l.slotId ? { ...s, exceptions: [...(s.exceptions ?? []), l.date] } : s)),
    );
  }
  await lessonsItem.setValue((await lessonsItem.getValue()).filter((x) => x.id !== l.id));
}

interface Timed {
  id: string;
  time?: string;
  plannedMin: number;
  subject: string;
  title: string;
}

const toMin = (t: string) => {
  const [h = 0, m = 0] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Returns the first item whose [time, time + plannedMin) window overlaps the candidate's. */
export function findConflict(candidate: Omit<Timed, 'id'> & { id?: string }, others: Timed[]) {
  if (!candidate.time) return undefined;
  const s = toMin(candidate.time);
  const e = s + candidate.plannedMin;
  return others.find((o) => {
    if (o.id === candidate.id || !o.time) return false;
    const os = toMin(o.time);
    return s < os + o.plannedMin && os < e;
  });
}

export const describeSlot = (o: Timed) => {
  const s = toMin(o.time ?? '0:0');
  const end = s + o.plannedMin;
  const f = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return `${o.subject} - ${o.title} (${f(s)}-${f(end)})`;
};
