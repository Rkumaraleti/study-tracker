import { useState } from 'react';
import { ArrowRightToLine, CalendarOff, Check, ExternalLink, FlaskConical, Maximize2, Pause, Pencil, Play, RotateCcw, Square, X } from 'lucide-react';
import { lessonsItem, activeTimerItem, skipsItem, patchLesson, reopenLesson, setConfidence } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { fmtLong, fmtMin, todayStr } from '@/lib/dates';
import { send } from '@/lib/messages';
import { CONFIDENCE_LABEL, type Confidence, type Lesson } from '@/lib/types';
import { isSkipped } from '@/lib/timetable';
import LessonEditor from './LessonEditor';
import { useTimer } from '@/lib/useTimer';
import { remainingMs } from '@/lib/timer';
import { fmtClock } from '@/lib/dates';
import { Glow } from '@/components/Glow';
import { DoneForm, OvertimeBar, StopForm } from '@/components/TimerParts';

/** The running lesson's row: clock, controls and the way back to its study page. */
function LiveLesson({ lesson, onOpenFocus }: { lesson: Lesson; onOpenFocus: () => void }) {
  const { timer, now } = useTimer((t) => t.lessonId === lesson.id, { chime: (t) => t.mode === 'offline' });
  const [panel, setPanel] = useState<'none' | 'stop' | 'done'>('none');
  const [err, setErr] = useState('');
  if (!timer) return null;
  const offline = timer.mode === 'offline';
  const b = 'flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm hover:border-accent hover:text-accent';

  return (
    <div className="w-full">
      {timer.isOvertime && <Glow />}
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium uppercase tracking-wide text-muted">
            {timer.isBreak ? 'Break' : lesson.subject}
            {timer.isPaused ? ' · paused' : ''}
          </div>
          <div className="mt-0.5 truncate text-[15px]">{lesson.title}</div>
          {timer.note && !timer.isBreak && <div className="mt-1 text-xs text-muted">Left off at: {timer.note}</div>}
        </div>
        <div className={`num text-3xl font-semibold ${timer.isOvertime ? 'text-accent' : ''}`}>
          {fmtClock(remainingMs(timer, now))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {timer.isBreak ? (
          <button className={b} onClick={() => send({ type: 'endBreak' })}>Back to lesson</button>
        ) : (
          <button className={b} onClick={() => send({ type: timer.isPaused ? 'resume' : 'pause' })}>
            {timer.isPaused ? <Play size={13} /> : <Pause size={13} />}
            {timer.isPaused ? 'Resume' : 'Pause'}
          </button>
        )}
        <button className={b} onClick={() => setPanel(panel === 'stop' ? 'none' : 'stop')}>
          <Square size={13} /> Stop
        </button>
        <button
          className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white"
          onClick={() => setPanel(panel === 'done' ? 'none' : 'done')}
        >
          <Check size={13} /> Done
        </button>
        <button
          className={`${b} ml-auto`}
          onClick={async () => {
            if (offline) return onOpenFocus();
            const r = await send({ type: 'focusTimer' });
            setErr(r.ok ? '' : r.error ?? 'Could not open the study window.');
          }}
        >
          <Maximize2 size={13} /> {offline ? 'Focus view' : 'Open study window'}
        </button>
      </div>
      {err && <div className="mt-2 text-xs text-red-600">{err}</div>}
      {panel === 'stop' && <StopForm onClose={() => setPanel('none')} />}
      {panel === 'done' && <DoneForm onClose={() => setPanel('none')} />}
      {panel === 'none' && timer.isOvertime && <OvertimeBar isBreak={!!timer.isBreak} onDone={() => setPanel('done')} />}
    </div>
  );
}

function Note({ lesson }: { lesson: Lesson }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(lesson.leftOffAt ?? '');
  const save = async () => {
    await patchLesson(lesson.id, { leftOffAt: v.trim() || undefined });
    setEditing(false);
  };
  if (editing) {
    return (
      <div className="mt-1.5 flex items-center gap-1.5">
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
            if (e.key === 'Escape') setEditing(false);
          }}
          placeholder="Left off at..."
          className="w-full max-w-sm rounded-md border border-line bg-paper px-2 py-1 text-xs outline-none focus:border-accent"
        />
        <button aria-label="Save note" onClick={save} className="text-accent"><Check size={14} /></button>
        <button aria-label="Cancel" onClick={() => { setV(lesson.leftOffAt ?? ''); setEditing(false); }} className="text-muted"><X size={14} /></button>
      </div>
    );
  }
  return (
    <button
      onClick={() => { setV(lesson.leftOffAt ?? ''); setEditing(true); }}
      className="mt-1 flex items-center gap-1.5 text-left text-xs text-muted hover:text-ink"
    >
      {lesson.leftOffAt ? <>Left off at: {lesson.leftOffAt}</> : <>Add note</>}
      <Pencil size={11} />
    </button>
  );
}

export default function TodayView({ onTry, onOpenFocus }: { onTry: () => void; onOpenFocus: () => void }) {
  const skips = useStorageItem(skipsItem, []);
  const lessons = useStorageItem(lessonsItem, []);
  const timer = useStorageItem(activeTimerItem, null);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = lessons.find((l) => l.id === editingId);
  const today = todayStr();

  const off = isSkipped(today, skips);
  const todays = lessons
    .filter((l) => l.date === today)
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const overdue = lessons.filter((l) => l.date < today && l.status !== 'done');
  const plannedMin = todays.reduce((s, l) => s + l.plannedMin, 0);
  const doneMin = todays.filter((l) => l.status === 'done').reduce((s, l) => s + l.plannedMin, 0);
  const doneCount = todays.filter((l) => l.status === 'done').length;
  const pct = plannedMin ? Math.round((doneMin / plannedMin) * 100) : 0;

  const moveToToday = async () => {
    const ids = new Set(overdue.map((l) => l.id));
    await lessonsItem.setValue(lessons.map((l) => (ids.has(l.id) ? { ...l, date: today } : l)));
  };

  const start = async (id: string, restart = false) => {
    setError('');
    const r = await send({ type: 'start', lessonId: id, restart });
    if (!r.ok) setError(r.error ?? 'Could not start.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{fmtLong(today)}</h2>
        <div className="mt-4">
          <div className="mb-2 flex justify-between text-sm text-muted">
            <span className="num">
              {doneCount} of {todays.length} lessons done
            </span>
            <span className="num">
              {fmtMin(doneMin)} / {fmtMin(plannedMin)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct}>
            <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {overdue.length > 0 && (
        <button
          onClick={moveToToday}
          className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm hover:border-accent hover:text-accent"
        >
          <ArrowRightToLine size={15} />
          Move unfinished to today
          <span className="num text-muted">({overdue.length})</span>
        </button>
      )}

      {off && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-card px-4 py-3 text-sm text-muted">
          <CalendarOff size={15} />
          Day off{off.reason ? `: ${off.reason}` : ''}. You can still study if you want to.
        </div>
      )}
      {error && <div className="text-sm text-red-600">{error}</div>}

      {todays.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line py-16 text-center text-sm text-muted">
          <p>Nothing planned for today. Build a Timetable, add lessons from the Calendar, or import a spreadsheet.</p>
          <button
            onClick={onTry}
            className="mx-auto mt-4 flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-ink hover:border-accent hover:text-accent"
          >
            <FlaskConical size={14} /> Explore with demo data
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {todays.map((l) =>
            timer?.lessonId === l.id ? (
              <li key={l.id} className="bg-paper/60 px-5 py-4">
                <LiveLesson lesson={l} onOpenFocus={onOpenFocus} />
              </li>
            ) : (
            <li
              key={l.id}
              className="flex cursor-pointer items-center gap-4 px-5 py-4 hover:bg-paper/70"
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest('button,input,a')) setEditingId(l.id);
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="font-medium uppercase tracking-wide">{l.subject}</span>
                  {l.mode === 'url' && <ExternalLink size={12} />}
                  <span className="num">{fmtMin(l.plannedMin)}</span>
                  {l.time && <span className="num">{l.time}</span>}
                  {l.slotId && !l.custom && <span className="rounded border border-line px-1.5 text-[10px] normal-case">Timetable</span>}
                </div>
                <div className={`mt-0.5 truncate text-[15px] ${l.status === 'done' ? 'text-muted line-through' : ''}`}>
                  {l.title}
                </div>
                <Note lesson={l} />
                {l.status === 'done' && (
                  <div className="mt-1.5 flex gap-1.5">
                    {(Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((c) => (
                      <button
                        key={c}
                        onClick={() => setConfidence(l.id, l.confidence === c ? undefined : c)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] ${
                          l.confidence === c ? 'border-accent bg-accent text-white' : 'border-line text-muted hover:text-ink'
                        }`}
                      >
                        {CONFIDENCE_LABEL[c]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {l.status === 'done' ? (
                <span className="flex items-center gap-3 text-xs text-muted">
                  Done
                  <button className="underline hover:text-ink" onClick={() => reopenLesson(l.id)}>
                    Reopen
                  </button>
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  {(l.studiedMin ?? 0) > 0 && (
                    <>
                      <span className="num mr-1 text-xs text-muted">
                        {fmtMin(l.studiedMin ?? 0)} of {fmtMin(l.plannedMin)} studied
                      </span>
                      <button
                        onClick={() => start(l.id, true)}
                        disabled={!!timer}
                        className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent hover:text-accent"
                      >
                        <RotateCcw size={13} /> Restart
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => start(l.id)}
                    disabled={!!timer}
                    className="flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white hover:opacity-90"
                  >
                    <Play size={13} />
                    {(l.studiedMin ?? 0) > 0 ? 'Continue' : 'Start'}
                  </button>
                </div>
              )}
            </li>
            ),
          )}
        </ul>
      )}
      {editing && <LessonEditor key={editing.id} lesson={editing} onClose={() => setEditingId(null)} />}
    </div>
  );
}
