import { addDays, todayStr } from './dates';
import { activeTimerItem, demoBackupItem, lastResultItem, lessonsItem, sessionsItem, skipsItem, timetableItem } from './storage';
import { isSkipped } from './timetable';
import type { Confidence, Lesson, SessionLog, SkipRange, TimetableSlot } from './types';

const CATALOG: Record<string, string[]> = {
  Mathematics: ['Limits and continuity', 'Derivatives: chain rule', 'Integration by parts', 'Series and convergence', 'Matrix operations'],
  Physics: ['Newton laws of motion', 'Work and energy', 'Electric fields', 'Wave optics', 'Thermodynamics basics'],
  Chemistry: ['Atomic structure', 'Chemical bonding', 'Organic reactions', 'Equilibrium', 'Redox reactions'],
  History: ['Industrial revolution', 'World War I causes', 'Cold War overview', 'Colonial trade routes'],
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

function buildDemo() {
  const today = todayStr();
  const subjects = Object.keys(CATALOG);
  const lessons: Lesson[] = [];
  const sessions: SessionLog[] = [];
  const skips: SkipRange[] = [
    { id: 'demo-skip1', from: addDays(today, -12), to: addDays(today, -12), reason: 'Public holiday' },
    { id: 'demo-skip2', from: addDays(today, 5), to: addDays(today, 6), reason: 'Family trip' },
  ];
  const timetable: TimetableSlot[] = [
    { id: 'demo-t1', weekday: 0, subject: 'Mathematics', title: 'Problem set', plannedMin: 60, time: '09:00' },
    { id: 'demo-t2', weekday: 0, subject: 'Physics', title: 'Lecture notes', plannedMin: 45, time: '18:30', url: 'https://www.khanacademy.org/science/physics' },
    { id: 'demo-t3', weekday: 2, subject: 'Chemistry', title: 'Chapter review', plannedMin: 45, time: '09:00' },
    { id: 'demo-t4', weekday: 3, subject: 'Mathematics', title: 'Past paper', plannedMin: 90, time: '18:00' },
    { id: 'demo-t5', weekday: 4, subject: 'History', title: 'Reading', plannedMin: 30, time: '19:00' },
    { id: 'demo-t6', weekday: 5, subject: 'Physics', title: 'Weekly revision', plannedMin: 60, time: '10:00' },
  ];
  let n = 0;

  for (let back = 45; back >= -3; back--) {
    const date = addDays(today, -back);
    if (isSkipped(date, skips)) continue;
    const isPast = back > 0;
    if (isPast && Math.random() < 0.18) continue;
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const subject = pick(subjects);
      const url = Math.random() < 0.55;
      const plannedMin = pick([25, 30, 45, 60, 90]);
      const lesson: Lesson = {
        id: `demo-l${n++}`,
        date,
        subject,
        title: pick(CATALOG[subject]!),
        plannedMin,
        mode: url ? 'url' : 'offline',
        url: url ? 'https://www.khanacademy.org/' : undefined,
        status: 'pending',
      };
      if (isPast && Math.random() < 0.92) {
        const completed = Math.random() < 0.89;
        const hour = pick([7, 8, 9, 10, 18, 19, 20, 21, 14, 15, 23]);
        const startedAt = new Date(`${date}T${String(hour).padStart(2, '0')}:${String(Math.floor(rnd(0, 59))).padStart(2, '0')}:00`).getTime();
        const actualMin = Math.round((completed ? plannedMin * rnd(0.8, 1.35) : plannedMin * rnd(0.2, 0.7)) * 10) / 10;
        let confidence: Confidence | undefined;
        if (completed) {
          const r = Math.random();
          confidence = r < 0.5 ? 'solid' : r < 0.82 ? 'okay' : 'needs_revision';
          lesson.status = 'done';
          lesson.confidence = confidence;
        } else {
          lesson.leftOffAt = pick(['Stopped at the worked examples', 'Need to redo question 4', 'Ran out of time before the summary']);
        }
        sessions.push({
          id: `demo-s${n}`,
          lessonId: lesson.id,
          date,
          subject,
          lessonTitle: lesson.title,
          mode: lesson.mode,
          plannedMin,
          actualMin,
          completed,
          confidence,
          startedAt,
          endedAt: startedAt + actualMin * 60_000,
        });
      }
      lessons.push(lesson);
    }
  }
  return { lessons, sessions, skips, timetable };
}

/** Swap in sample data. The user's real data is stashed and restored on exit. */
export async function enterDemo(): Promise<string | null> {
  if (await activeTimerItem.getValue()) return 'Finish or stop the running timer first.';
  if (!(await demoBackupItem.getValue())) {
    await demoBackupItem.setValue({
      lessons: await lessonsItem.getValue(),
      sessions: await sessionsItem.getValue(),
      timetable: await timetableItem.getValue(),
      skips: await skipsItem.getValue(),
    });
  }
  const d = buildDemo();
  await Promise.all([
    lessonsItem.setValue(d.lessons),
    sessionsItem.setValue(d.sessions),
    timetableItem.setValue(d.timetable),
    skipsItem.setValue(d.skips),
    lastResultItem.setValue(null),
  ]);
  return null;
}

export async function exitDemo() {
  const b = await demoBackupItem.getValue();
  if (!b) return;
  await activeTimerItem.setValue(null);
  await browser.alarms.clear('study-timer-end');
  await Promise.all([
    lessonsItem.setValue(b.lessons),
    sessionsItem.setValue(b.sessions),
    timetableItem.setValue(b.timetable),
    skipsItem.setValue(b.skips),
    lastResultItem.setValue(null),
  ]);
  await demoBackupItem.setValue(null);
}
