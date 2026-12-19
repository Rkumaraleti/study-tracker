import { useEffect, useState } from 'react';
import { CalendarOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { lessonsItem, reopenLesson, skipsItem, uid, upsertLesson } from '@/lib/storage';
import LessonEditor from './LessonEditor';
import { addSkipRange, deleteLesson, describeSlot, findConflict, isSkipped, removeSkip } from '@/lib/timetable';
import { useStorageItem } from '@/lib/hooks';
import { fmtLong, fmtMin } from '@/lib/dates';
import type { Lesson } from '@/lib/types';

interface Draft {
  id?: string;
  subject: string;
  title: string;
  plannedMin: string;
  url: string;
  time: string;
  leftOffAt: string;
}
const EMPTY: Draft = { subject: '', title: '', plannedMin: '30', url: '', time: '', leftOffAt: '' };

const input =
  'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent';

export default function LessonDrawer({ date, onClose }: { date: string; onClose: () => void }) {
  const all = useStorageItem(lessonsItem, []);
  const skips = useStorageItem(skipsItem, []);
  const off = isSkipped(date, skips);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = all.find((l) => l.id === editingId);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const lessons = all.filter((l) => l.date === date);
  const subjects = [...new Set(all.map((l) => l.subject))].sort();

  useEffect(() => setDraft(EMPTY), [date]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const edit = (l: Lesson) =>
    setDraft({ id: l.id, subject: l.subject, title: l.title, plannedMin: String(l.plannedMin), url: l.url ?? '', time: l.time ?? '', leftOffAt: l.leftOffAt ?? '' });

  const valid = draft.subject.trim() && draft.title.trim() && Number(draft.plannedMin) > 0;

  const save = async () => {
    if (!valid) return;
    const existing = all.find((l) => l.id === draft.id);
    const url = draft.url.trim();
    const clash = findConflict(
      { id: existing?.id, time: draft.time, plannedMin: Math.round(Number(draft.plannedMin)), subject: draft.subject, title: draft.title },
      lessons,
    );
    if (clash) {
      setError(`Overlaps with ${describeSlot(clash)}. Change the time or length.`);
      return;
    }
    setError('');
    await upsertLesson({
      status: 'pending',
      ...existing,
      id: existing?.id ?? uid(),
      date,
      subject: draft.subject.trim(),
      title: draft.title.trim(),
      plannedMin: Math.round(Number(draft.plannedMin)),
      mode: url ? 'url' : 'offline',
      url: url || undefined,
      time: draft.time || undefined,
      leftOffAt: draft.leftOffAt.trim() || undefined,
      custom: existing?.slotId ? true : existing?.custom,
    });
    setDraft(EMPTY);
  };

  return (
    <>
      <div className="no-print fixed inset-0 z-40 bg-ink/10" onClick={onClose} />
      <aside className="no-print fixed right-0 top-0 z-50 flex h-full w-[420px] max-w-full flex-col border-l border-line bg-card">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-sm font-semibold">{fmtLong(date)}</h3>
          <button onClick={onClose} className="rounded p-1 text-muted hover:bg-line/60" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {off ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-sm">
              <CalendarOff size={14} className="text-muted" />
              <span className="flex-1">Day off{off.reason ? `: ${off.reason}` : ''}</span>
              {off.from === off.to ? (
                <button className="text-xs text-accent" onClick={() => removeSkip(off.id)}>
                  Remove
                </button>
              ) : (
                <span className="text-xs text-muted">Manage in Timetable</span>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                className={input}
                placeholder="Mark this day off (reason, optional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <button
                className="shrink-0 rounded-lg border border-line px-3 text-sm hover:border-accent hover:text-accent"
                onClick={async () => {
                  await addSkipRange(date, date, reason, false);
                  setReason('');
                }}
              >
                Day off
              </button>
            </div>
          )}
          {lessons.length === 0 && <p className="text-sm text-muted">No lessons on this day.</p>}
          {lessons.map((l) => (
            <div
              key={l.id}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-paper"
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest('button')) setEditingId(l.id);
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted">
                  {l.subject} <span className="num">· {fmtMin(l.plannedMin)}{l.time ? ` · ${l.time}` : ''}</span> · {l.mode === 'url' ? 'Online' : 'Offline'}
                  {l.slotId && !l.custom && <span> · Timetable</span>}
                  {l.status === 'done' && <span> · Done</span>}
                </div>
                <div className={`truncate text-sm ${l.status === 'done' ? 'text-muted line-through' : ''}`}>{l.title}</div>
                {l.leftOffAt && <div className="mt-0.5 text-xs text-muted">Left off at: {l.leftOffAt}</div>}
              </div>
              {l.status === 'done' && (
                <button onClick={() => reopenLesson(l.id)} className="text-xs text-muted underline hover:text-ink">
                  Reopen
                </button>
              )}
              <button onClick={() => setEditingId(l.id)} className="p-1 text-muted hover:text-ink" aria-label="Edit">
                <Pencil size={14} />
              </button>
              <button onClick={() => deleteLesson(l)} className="p-1 text-muted hover:text-red-600" aria-label="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <form
          className="space-y-2 border-t border-line px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="text-xs font-medium uppercase tracking-wide text-muted">
            {draft.id ? 'Edit lesson' : 'Add lesson'}
          </div>
          <input
            className={input}
            list="subjects"
            placeholder="Subject"
            value={draft.subject}
            onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
          />
          <datalist id="subjects">
            {subjects.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <input
            className={input}
            placeholder="Lesson"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
          <div className="flex gap-2">
            <input
              className={`${input} w-24`}
              type="number"
              min={1}
              placeholder="Min"
              value={draft.plannedMin}
              onChange={(e) => setDraft({ ...draft, plannedMin: e.target.value })}
            />
            <input
              className={input}
              placeholder="Resource URL (blank = offline)"
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <input
              className={`${input} w-32`}
              type="time"
              value={draft.time}
              onChange={(e) => setDraft({ ...draft, time: e.target.value })}
            />
            <input
              className={input}
              placeholder="Left off at (optional)"
              value={draft.leftOffAt}
              onChange={(e) => setDraft({ ...draft, leftOffAt: e.target.value })}
            />
          </div>
          {draft.id && all.find((l) => l.id === draft.id)?.slotId && (
            <p className="text-xs text-muted">Saving changes only this day. To change every week, edit the Timetable.</p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={!valid}
              className="flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white"
            >
              <Plus size={14} />
              {draft.id ? 'Save changes' : 'Add lesson'}
            </button>
            {draft.id && (
              <button type="button" onClick={() => setDraft(EMPTY)} className="rounded-lg border border-line px-3 py-1.5 text-sm">
                Cancel
              </button>
            )}
          </div>
        </form>
      </aside>
      {editing && <LessonEditor key={editing.id} lesson={editing} onClose={() => setEditingId(null)} />}
    </>
  );
}
