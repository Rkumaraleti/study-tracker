import type { ActiveTimer } from './types';

export const elapsedMs = (t: ActiveTimer, now = Date.now()) =>
  t.accumulatedMs + (t.isPaused ? 0 : Math.max(0, now - t.startedAt));

/** Elapsed study time for the lesson, even while on a break. */
export const lessonElapsedMs = (t: ActiveTimer, now = Date.now()) =>
  t.isBreak && t.resume ? t.resume.accumulatedMs : elapsedMs(t, now);

/** Positive while counting down; negative once past the planned end. */
export const remainingMs = (t: ActiveTimer, now = Date.now()) => t.plannedMs - elapsedMs(t, now);
