import { storage } from 'wxt/utils/storage';
import type { ActiveTimer, LastResult, Lesson, SessionLog, SkipRange, TimetableSlot } from './types';

export const lessonsItem = storage.defineItem<Lesson[]>('local:lessons', { fallback: [] });
export const sessionsItem = storage.defineItem<SessionLog[]>('local:sessions', { fallback: [] });
export const activeTimerItem = storage.defineItem<ActiveTimer | null>('local:activeTimer', {
  fallback: null,
});

export const timetableItem = storage.defineItem<TimetableSlot[]>('local:timetable', { fallback: [] });
export const skipsItem = storage.defineItem<SkipRange[]>('local:skips', { fallback: [] });
export const lastResultItem = storage.defineItem<LastResult | null>('local:lastResult', { fallback: null });

export interface DemoBackup {
  lessons: Lesson[];
  sessions: SessionLog[];
  timetable: TimetableSlot[];
  skips: SkipRange[];
}
/** Present only while demo mode is on; holds the user's real data until they exit. */
export const demoBackupItem = storage.defineItem<DemoBackup | null>('local:demoBackup', { fallback: null });

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function upsertLesson(lesson: Lesson) {
  const all = await lessonsItem.getValue();
  const i = all.findIndex((l) => l.id === lesson.id);
  if (i >= 0) all[i] = lesson;
  else all.push(lesson);
  await lessonsItem.setValue(all);
}

export async function removeLesson(id: string) {
  const all = await lessonsItem.getValue();
  await lessonsItem.setValue(all.filter((l) => l.id !== id));
}

export async function patchLesson(id: string, patch: Partial<Lesson>) {
  const all = await lessonsItem.getValue();
  await lessonsItem.setValue(all.map((l) => (l.id === id ? { ...l, ...patch } : l)));
}

/** Undo a mistaken Done. Logged sessions stay as history. */
export async function reopenLesson(id: string) {
  await patchLesson(id, { status: 'pending', confidence: undefined });
}

/** Change the confidence tag on a done lesson and on its latest completed session. */
export async function setConfidence(id: string, confidence: Lesson['confidence']) {
  await patchLesson(id, { confidence });
  const sessions = await sessionsItem.getValue();
  let idx = -1;
  sessions.forEach((s, i) => {
    if (s.lessonId === id && s.completed && (idx < 0 || s.endedAt >= sessions[idx]!.endedAt)) idx = i;
  });
  if (idx >= 0) await sessionsItem.setValue(sessions.map((s, i) => (i === idx ? { ...s, confidence } : s)));
}
