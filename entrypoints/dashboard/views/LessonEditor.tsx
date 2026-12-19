import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { lessonsItem, patchLesson } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { deleteLesson, describeSlot, findConflict } from '@/lib/timetable';
import { CONFIDENCE_LABEL, type Confidence, type Lesson, type Status } from '@/lib/types';

const input = 'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent';
const label = 'block text-xs text-muted';

/** Side panel to edit every field of a lesson. */
export default function LessonEditor({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const all = useStorageItem(lessonsItem, []);
  const [d, setD] = useState({
    subject: lesson.subject,
    title: lesson.title,
    date: lesson.date,
    time: lesson.time ?? '',
    plannedMin: String(lesson.plannedMin),
    url: lesson.url ?? '',
    leftOffAt: lesson.leftOffAt ?? '',
    status: lesson.status as Status,
    confidence: (lesson.confidence ?? '') as Confidence | '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const valid = d.subject.trim() && d.title.trim() && d.date && Number(d.plannedMin) > 0;

  const save = async () => {
    if (!valid) return;
    const plannedMin = Math.round(Number(d.plannedMin));
    const clash = findConflict(
      { id: lesson.id, time: d.time, plannedMin, subject: d.subject, title: d.title },
      all.filter((l) => l.date === d.date),
    );
    if (clash) {
      setError(`Overlaps with ${describeSlot(clash)}. Change the time or length.`);
      return;
    }
    const url = d.url.trim();
    await patchLesson(lesson.id, {
      subject: d.subject.trim(),
      title: d.title.trim(),
      date: d.date,
      time: d.time || undefined,
      plannedMin,
      url: url || undefined,
      mode: url ? 'url' : 'offline',
      leftOffAt: d.leftOffAt.trim() || undefined,
      status: d.status,
      confidence: d.status === 'done' && d.confidence ? d.confidence : undefined,
      custom: lesson.slotId ? true : lesson.custom,
    });
    onClose();
  };

  return (
    <>
      <div className="no-print fixed inset-0 z-40 bg-ink/10" onClick={onClose} />
      <aside className="no-print fixed right-0 top-0 z-50 flex h-full w-[400px] max-w-full flex-col border-l border-line bg-card">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-sm font-semibold">Edit lesson</h3>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <form
          className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className={label}>
            Subject
            <input className={`${input} mt-1`} value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} />
          </label>
          <label className={label}>
            Lesson
            <input className={`${input} mt-1`} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <label className={`${label} flex-1`}>
              Date
              <input className={`${input} mt-1`} type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
            </label>
            <label className={`${label} w-28`}>
              Time
              <input className={`${input} mt-1`} type="time" value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} />
            </label>
            <label className={`${label} w-20`}>
              Min
              <input className={`${input} mt-1`} type="number" min={1} value={d.plannedMin} onChange={(e) => setD({ ...d, plannedMin: e.target.value })} />
            </label>
          </div>
          <label className={label}>
            Resource URL (blank = offline)
            <input className={`${input} mt-1`} value={d.url} onChange={(e) => setD({ ...d, url: e.target.value })} />
          </label>
          <label className={label}>
            Left off at
            <input className={`${input} mt-1`} value={d.leftOffAt} onChange={(e) => setD({ ...d, leftOffAt: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <label className={`${label} flex-1`}>
              Status
              <select className={`${input} mt-1`} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as Status })}>
                <option value="pending">Pending</option>
                <option value="in_progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </label>
            {d.status === 'done' && (
              <label className={`${label} flex-1`}>
                Confidence
                <select className={`${input} mt-1`} value={d.confidence} onChange={(e) => setD({ ...d, confidence: e.target.value as Confidence | '' })}>
                  <option value="">None</option>
                  {(Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((c) => (
                    <option key={c} value={c}>
                      {CONFIDENCE_LABEL[c]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {lesson.slotId && !lesson.custom && (
            <p className="text-xs text-muted">Saving changes only this day. To change every week, edit the Timetable.</p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={!valid} className="rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white">
              Save changes
            </button>
            <button
              type="button"
              onClick={async () => {
                await deleteLesson(lesson);
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-red-400 hover:text-red-600"
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
