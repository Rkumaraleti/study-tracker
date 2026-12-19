import { activeTimerItem, lastResultItem, lessonsItem, sessionsItem, uid } from './storage';
import { elapsedMs, lessonElapsedMs } from './timer';
import { toDateStr } from './dates';
import type { ActiveTimer, Confidence, Lesson } from './types';
import type { Reply } from './messages';

export const ALARM = 'study-timer-end';
const FIVE_MIN = 5 * 60_000;
export const IDLE_SECONDS = 120;

const ok = (extra: Partial<Reply> = {}): Reply => ({ ok: true, ...extra });
const fail = (error: string): Reply => ({ ok: false, error });

/** (Re)schedule the single end-of-timer alarm from persisted state. Idempotent. */
export async function syncAlarm(t: ActiveTimer | null) {
  await browser.alarms.clear(ALARM);
  if (!t || t.isPaused || t.isOvertime) return;
  const when = Date.now() + (t.plannedMs - elapsedMs(t));
  if (when <= Date.now() + 50) {
    await markOvertime();
    return;
  }
  await browser.alarms.create(ALARM, { when });
}

async function save(t: ActiveTimer | null) {
  await activeTimerItem.setValue(t);
  await syncAlarm(t);
}

function normalizeUrl(u: string) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `https://${u}`;
}

/** Open the lesson page in a popup and find its tab id even if Chrome omits it from the result. */
async function openStudyWindow(rawUrl: string): Promise<{ tabId?: number; windowId?: number }> {
  const url = normalizeUrl(rawUrl);
  let win: Browser.windows.Window | undefined;
  try {
    win = await browser.windows.create({ url, type: 'popup', width: 1200, height: 840, focused: true });
  } catch {
    win = undefined;
  }
  if (!win) {
    // Popup creation failed; fall back to a normal tab so the lesson can still be studied.
    const tab = await browser.tabs.create({ url, active: true });
    return { tabId: tab.id, windowId: tab.windowId };
  }
  let tabId = win.tabs?.[0]?.id;
  if (tabId === undefined && win.id !== undefined) {
    tabId = (await browser.tabs.query({ windowId: win.id }))[0]?.id;
  }
  return { tabId, windowId: win.id };
}

export async function startLesson(lessonId: string, restart = false): Promise<Reply> {
  if (await activeTimerItem.getValue()) return fail('A timer is already running.');
  const lessons = await lessonsItem.getValue();
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) return fail('Lesson not found.');

  await lastResultItem.setValue(null);
  let tabId: number | undefined;
  let windowId: number | undefined;
  if (lesson.mode === 'url' && lesson.url) {
    ({ tabId, windowId } = await openStudyWindow(lesson.url));
  }

  const now = Date.now();
  // Continue picks up the remaining time; restart begins again with the full time.
  const studied = restart ? 0 : lesson.studiedMin ?? 0;
  const plannedMin = studied > 0 ? Math.max(5, Math.round(lesson.plannedMin - studied)) : Math.max(1, lesson.plannedMin);
  const note = restart ? undefined : lesson.leftOffAt;
  const timer: ActiveTimer = {
    lessonId,
    tabId,
    windowId,
    mode: lesson.mode,
    subject: lesson.subject,
    lessonTitle: lesson.title,
    plannedMs: plannedMin * 60_000,
    note,
    startedAt: now,
    accumulatedMs: 0,
    isPaused: false,
    isOvertime: false,
    sessionStartedAt: now,
  };
  await lessonsItem.setValue(
    lessons.map((l) =>
      l.id === lessonId
        ? { ...l, status: 'in_progress' as const, ...(restart ? { studiedMin: 0, leftOffAt: undefined } : {}) }
        : l,
    ),
  );
  await save(timer);
  return ok({ tabId });
}

export async function pauseTimer(opts: { by?: 'idle' | 'tab'; backdateMs?: number } = {}): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t || t.isPaused) return fail('Nothing to pause.');
  const now = Date.now();
  const end = Math.max(t.startedAt, now - (opts.backdateMs ?? 0));
  await save({
    ...t,
    accumulatedMs: t.accumulatedMs + (end - t.startedAt),
    isPaused: true,
    pausedBy: opts.by,
  });
  return ok();
}

export async function resumeTimer(): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t || !t.isPaused) return fail('Nothing to resume.');
  // A URL lesson whose study window was closed gets its page back when resumed.
  if (t.mode === 'url' && t.tabId !== undefined && !(await browser.tabs.get(t.tabId).catch(() => undefined))) {
    return focusStudyWindow(true);
  }
  await save({ ...t, isPaused: false, startedAt: Date.now(), pausedBy: undefined });
  return ok();
}

export async function markOvertime(): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t || t.isOvertime || t.isPaused) return ok();
  if (elapsedMs(t) < t.plannedMs - 500) return ok();
  await activeTimerItem.setValue({ ...t, isOvertime: true });
  await browser.alarms.clear(ALARM);
  return ok();
}

/** Add five minutes from now, un-overtiming the timer. */
export async function extendTimer(): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t) return fail('No timer.');
  if (t.isBreak) return fail('On a break.');
  await save({ ...t, plannedMs: elapsedMs(t) + FIVE_MIN, isOvertime: false });
  return ok();
}

export async function startBreak(): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t || t.isBreak) return fail('Cannot start a break.');
  const elapsed = elapsedMs(t);
  await save({
    ...t,
    isBreak: true,
    isPaused: false,
    isOvertime: false,
    plannedMs: FIVE_MIN,
    accumulatedMs: 0,
    startedAt: Date.now(),
    pausedBy: undefined,
    resume: { plannedMs: t.plannedMs, accumulatedMs: elapsed },
  });
  return ok();
}

/** Leave the break and return to the lesson, giving it five more minutes. */
export async function endBreak(): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t?.isBreak || !t.resume) return fail('Not on a break.');
  await save({
    ...t,
    isBreak: false,
    isPaused: false,
    isOvertime: false,
    startedAt: Date.now(),
    accumulatedMs: t.resume.accumulatedMs,
    plannedMs: t.resume.accumulatedMs + FIVE_MIN,
    resume: undefined,
  });
  return ok();
}

/** Close the popup we opened for a URL lesson and bring the dashboard forward. */
async function closeStudyWindow(t: ActiveTimer) {
  try {
    const dash = await browser.tabs.query({ url: browser.runtime.getURL('/dashboard.html') });
    if (dash[0]?.id !== undefined) {
      await browser.tabs.update(dash[0].id, { active: true });
      if (dash[0].windowId !== undefined) await browser.windows.update(dash[0].windowId, { focused: true });
    }
    if (t.windowId !== undefined) await browser.windows.remove(t.windowId);
  } catch {
    // Window already closed by the user.
  }
}

async function finish(
  t: ActiveTimer,
  completed: boolean,
  patch: Partial<Lesson>,
  confidence?: Confidence,
) {
  const now = Date.now();
  const ms = lessonElapsedMs(t, now);
  const lessons = await lessonsItem.getValue();
  const lesson = lessons.find((l) => l.id === t.lessonId);
  const plannedMin = lesson?.plannedMin ?? Math.round((t.resume?.plannedMs ?? t.plannedMs) / 60_000);

  // Ignore accidental sub-3-second stops.
  if (completed || ms >= 3000) {
    const startedAt = t.sessionStartedAt ?? now - ms;
    const sessions = await sessionsItem.getValue();
    sessions.push({
      id: uid(),
      lessonId: t.lessonId,
      date: toDateStr(new Date(startedAt)),
      subject: t.subject,
      lessonTitle: t.lessonTitle,
      mode: t.mode,
      plannedMin,
      actualMin: Math.round(ms / 6000) / 10,
      completed,
      confidence,
      startedAt,
      endedAt: now,
    });
    await sessionsItem.setValue(sessions);
  }
  const studiedMin = completed
    ? undefined
    : Math.round(((lesson?.studiedMin ?? 0) + ms / 60_000) * 10) / 10;
  await lessonsItem.setValue(
    lessons.map((l) => (l.id === t.lessonId ? { ...l, ...patch, studiedMin } : l)),
  );
  await lastResultItem.setValue({
    id: uid(),
    lessonId: t.lessonId,
    kind: completed ? 'done' : 'stopped',
    subject: t.subject,
    lessonTitle: t.lessonTitle,
    actualMin: Math.round(ms / 6000) / 10,
    mode: t.mode,
    tabId: t.tabId,
    at: now,
  });
  await save(null);
  await closeStudyWindow(t);
}

export async function stopTimer(leftOffAt?: string): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t) return fail('No timer.');
  const note = leftOffAt?.trim();
  await finish(t, false, { status: 'pending', leftOffAt: note || undefined });
  return ok();
}

export async function doneTimer(confidence?: Confidence): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t) return fail('No timer.');
  await finish(t, true, { status: 'done', leftOffAt: undefined, confidence }, confidence);
  return ok();
}

/** Bring the study window forward; if it was closed, reopen the lesson page and carry on. */
export async function focusStudyWindow(resume = false): Promise<Reply> {
  const t = await activeTimerItem.getValue();
  if (!t) return fail('No timer is running.');
  if (t.tabId !== undefined) {
    const tab = await browser.tabs.get(t.tabId).catch(() => undefined);
    if (tab) {
      await browser.tabs.update(t.tabId, { active: true });
      await browser.windows.update(tab.windowId, { focused: true });
      return ok();
    }
  }
  const lesson = (await lessonsItem.getValue()).find((l) => l.id === t.lessonId);
  if (!lesson?.url) return fail('This lesson has no study page to open.');
  const opened = await openStudyWindow(lesson.url);
  const reopened: ActiveTimer = {
    ...t,
    tabId: opened.tabId,
    windowId: opened.windowId,
    ...(t.isPaused && (resume || t.pausedBy === 'tab') ? { isPaused: false, startedAt: Date.now(), pausedBy: undefined } : {}),
  };
  await save(reopened);
  return ok();
}

export async function reconcile() {
  await syncAlarm(await activeTimerItem.getValue());
}
