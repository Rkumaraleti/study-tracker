import { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { lessonsItem, timetableItem, uid } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { fmtMin, parseDate, todayStr } from '@/lib/dates';
import { WEEKDAYS, describeSlot, findConflict } from '@/lib/timetable';
import type { TimetableSlot } from '@/lib/types';

const HOUR = 52; // px per hour
const input = 'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent';

interface Draft {
  id?: string;
  days: number[];
  subject: string;
  title: string;
  plannedMin: string;
  time: string;
  url: string;
  from: string;
  until: string;
}
const blank = (days: number[] = [], time = ''): Draft => ({ days, subject: '', title: '', plannedMin: '45', time, url: '', from: '', until: '' });

const toMin = (t: string) => {
  const [h = 0, m = 0] = t.split(':').map(Number);
  return h * 60 + m;
};
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export default function TimetableView() {
  const slots = useStorageItem(timetableItem, []);
  const lessons = useStorageItem(lessonsItem, []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'table' | 'grid'>('table');
  const [endAll, setEndAll] = useState('');
  const todayDow = (parseDate(todayStr()).getDay() + 6) % 7;

  const timed = slots.filter((s) => s.time);
  const anytime = slots.filter((s) => !s.time);
  const startH = Math.min(6, ...timed.map((s) => Math.floor(toMin(s.time!) / 60)));
  const endH = Math.max(22, ...timed.map((s) => Math.ceil((toMin(s.time!) + s.plannedMin) / 60)));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const subjects = useMemo(() => [...new Set([...slots, ...lessons].map((x) => x.subject))].sort(), [slots, lessons]);

  const rowTimes = [...new Set(slots.map((s) => s.time ?? ''))].sort((a, b) => (a || '99').localeCompare(b || '99'));

  const open = (d: Draft) => {
    setError('');
    setDraft(d);
  };

  const edit = (s: TimetableSlot) =>
    open({ id: s.id, days: [s.weekday], subject: s.subject, title: s.title, plannedMin: String(s.plannedMin), time: s.time ?? '', url: s.url ?? '', from: s.from ?? '', until: s.until ?? '' });

  const valid = !!draft && draft.days.length > 0 && draft.subject.trim() && draft.title.trim() && Number(draft.plannedMin) > 0;

  const save = async () => {
    if (!draft || !valid) return;
    const base = {
      subject: draft.subject.trim(),
      title: draft.title.trim(),
      plannedMin: Math.round(Number(draft.plannedMin)),
      time: draft.time || undefined,
      url: draft.url.trim() || undefined,
      from: draft.from || undefined,
      until: draft.until || undefined,
    };
    if (base.from && base.until && base.until < base.from) {
      setError('The end date is before the start date.');
      return;
    }
    const all = await timetableItem.getValue();
    for (const day of draft.days) {
      const clash = findConflict({ id: draft.id, ...base }, all.filter((s) => s.weekday === day));
      if (clash) {
        setError(`${WEEKDAYS[day]} overlaps with ${describeSlot(clash)}. Change the time or length.`);
        return;
      }
    }
    if (draft.id) {
      await timetableItem.setValue(all.map((s) => (s.id === draft.id ? { ...s, ...base, weekday: draft.days[0]! } : s)));
    } else {
      await timetableItem.setValue([...all, ...draft.days.map((weekday) => ({ id: uid(), weekday, ...base }))]);
    }
    setDraft(null);
  };

  const remove = async () => {
    if (!draft?.id) return;
    await timetableItem.setValue(slots.filter((s) => s.id !== draft.id));
    setDraft(null);
  };

  const gridClick = (e: React.MouseEvent<HTMLDivElement>, day: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mins = startH * 60 + Math.floor(((e.clientY - rect.top) / HOUR) * 4) * 15;
    open(blank([day], fmt(Math.max(0, mins))));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Timetable</h2>
          <p className="mt-1 text-sm text-muted">
            Your repeating week. Lessons fill into Today and the Calendar automatically: up to the end date if you set one, otherwise the next four weeks. Days off are set in the Calendar.
          </p>
        </div>
        <button
          onClick={() => open(blank())}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white"
        >
          <Plus size={14} /> Add slot
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-line bg-card p-1">
          {(['table', 'grid'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-md px-3 py-1 text-sm ${mode === m ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}
            >
              {m === 'table' ? 'Table' : 'Time grid'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          End all slots on
          <input type="date" value={endAll} onChange={(e) => setEndAll(e.target.value)} className="rounded-lg border border-line bg-card px-2 py-1 text-sm text-ink" />
          <button
            disabled={!endAll || slots.length === 0}
            className="rounded-lg border border-line bg-card px-3 py-1 text-sm text-ink hover:border-accent hover:text-accent"
            onClick={async () => timetableItem.setValue(slots.map((s) => ({ ...s, until: endAll })))}
          >
            Apply
          </button>
        </div>
      </div>

      {mode === 'table' && (
        <div className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-20 border-b border-line bg-paper px-3 py-2 text-left text-xs font-medium text-muted">Time</th>
                {WEEKDAYS.map((d, i) => (
                  <th key={d} className={`border-b border-l border-line bg-paper px-3 py-2 text-left text-xs font-medium ${i === todayDow ? 'text-accent' : 'text-muted'}`}>
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowTimes.map((t) => (
                <tr key={t || 'any'}>
                  <td className="num border-b border-line bg-paper px-3 py-2 align-top text-xs text-muted">{t || 'Anytime'}</td>
                  {WEEKDAYS.map((_, day) => {
                    const s = slots.find((x) => x.weekday === day && (x.time ?? '') === t);
                    return (
                      <td
                        key={day}
                        onClick={() => (s ? edit(s) : open(blank([day], t)))}
                        className="cursor-pointer border-b border-l border-line px-3 py-2 align-top hover:bg-paper"
                      >
                        {s && (
                          <>
                            <div className="font-medium">{s.subject}</div>
                            <div className="text-xs text-muted">{s.title}</div>
                            <div className="num text-xs text-muted">{fmtMin(s.plannedMin)}</div>
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {rowTimes.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-muted">
                    No slots yet. Use Add slot.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'grid' && (
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="grid grid-cols-[48px_repeat(7,1fr)] border-b border-line text-xs">
          <div />
          {WEEKDAYS.map((d, i) => (
            <div key={d} className={`px-2 py-2 font-medium ${i === todayDow ? 'text-accent' : 'text-muted'}`}>
              {d}
            </div>
          ))}
        </div>

        {anytime.length > 0 && (
          <div className="grid grid-cols-[48px_repeat(7,1fr)] border-b border-line">
            <div className="px-1 py-2 text-[10px] text-muted">Anytime</div>
            {WEEKDAYS.map((_, i) => (
              <div key={i} className="space-y-1 border-l border-line p-1">
                {anytime.filter((s) => s.weekday === i).map((s) => (
                  <button key={s.id} onClick={() => edit(s)} className="block w-full truncate rounded border border-line px-1.5 py-0.5 text-left text-[11px] hover:border-accent">
                    {s.subject}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-[48px_repeat(7,1fr)]">
          <div className="relative" style={{ height: hours.length * HOUR }}>
            {hours.map((h, i) => (
              <div key={h} className="num absolute right-2 text-[10px] text-muted" style={{ top: i * HOUR - 6 }}>
                {i === 0 ? '' : fmt(h * 60)}
              </div>
            ))}
          </div>
          {WEEKDAYS.map((_, day) => (
            <div
              key={day}
              className="relative cursor-cell border-l border-line"
              style={{ height: hours.length * HOUR }}
              onClick={(e) => gridClick(e, day)}
            >
              {hours.map((h, i) => (
                <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: i * HOUR }} />
              ))}
              {timed.filter((s) => s.weekday === day).map((s) => {
                const top = ((toMin(s.time!) - startH * 60) / 60) * HOUR;
                const height = Math.max(22, (s.plannedMin / 60) * HOUR - 2);
                return (
                  <button
                    key={s.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      edit(s);
                    }}
                    className="absolute inset-x-1 overflow-hidden rounded-md border border-line border-l-[3px] border-l-accent bg-paper px-1.5 py-1 text-left text-[11px] leading-4 hover:border-accent"
                    style={{ top: top + 1, height }}
                  >
                    <div className="truncate font-medium">{s.subject}</div>
                    {height > 36 && <div className="truncate text-muted">{s.title}</div>}
                    {height > 52 && <div className="num text-muted">{s.time} · {fmtMin(s.plannedMin)}</div>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      )}

      {draft && (
        <>
          <div className="fixed inset-0 z-40 bg-ink/10" onClick={() => setDraft(null)} />
          <aside className="fixed right-0 top-0 z-50 flex h-full w-[380px] max-w-full flex-col border-l border-line bg-card">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-sm font-semibold">{draft.id ? 'Edit slot' : 'New slot'}</h3>
              <button onClick={() => setDraft(null)} aria-label="Close" className="text-muted hover:text-ink">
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
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => {
                  const on = draft.days.includes(i);
                  return (
                    <button
                      type="button"
                      key={d}
                      disabled={!!draft.id && !on}
                      onClick={() => setDraft({ ...draft, days: draft.id ? [i] : on ? draft.days.filter((x) => x !== i) : [...draft.days, i] })}
                      className={`rounded-lg border px-2.5 py-1 text-sm ${on ? 'border-accent bg-accent text-white' : 'border-line'}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <input className={input} list="tt-subjects" placeholder="Subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              <datalist id="tt-subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <input className={input} placeholder="Lesson / activity" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <div className="flex gap-2">
                <input className={input} type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
                <input className={`${input} w-28`} type="number" min={1} placeholder="Min" value={draft.plannedMin} onChange={(e) => setDraft({ ...draft, plannedMin: e.target.value })} />
              </div>
              <input className={input} placeholder="Resource URL (blank = offline)" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
              <div className="flex items-center gap-2 text-xs text-muted">
                <label className="flex-1">
                  Starts (optional)
                  <input className={`${input} mt-1`} type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
                </label>
                <label className="flex-1">
                  Ends (optional)
                  <input className={`${input} mt-1`} type="date" value={draft.until} onChange={(e) => setDraft({ ...draft, until: e.target.value })} />
                </label>
              </div>
              <p className="text-xs text-muted">
                With an end date, lessons fill in right up to it (up to a year ahead). Without one, only the next four weeks are filled and it keeps rolling forward. Changes apply to every upcoming week. Lessons you have started, annotated or edited for a single day are left alone. Leave the time blank for an anytime slot.
              </p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button type="submit" disabled={!valid} className="rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white">
                  {draft.id ? 'Save slot' : `Add to ${draft.days.length || 'selected'} day${draft.days.length === 1 ? '' : 's'}`}
                </button>
                {draft.id && (
                  <button type="button" onClick={remove} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-red-400 hover:text-red-600">
                    <Trash2 size={14} /> Delete
                  </button>
                )}
              </div>
            </form>
          </aside>
        </>
      )}
    </div>
  );
}
