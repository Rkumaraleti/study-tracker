import { useState } from 'react';
import { CalendarOff, Trash2, X } from 'lucide-react';
import { skipsItem } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { fmtShort, todayStr } from '@/lib/dates';
import { addSkipRange, removeSkip } from '@/lib/timetable';

const input = 'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent';

export default function DaysOffPanel({ onClose }: { onClose: () => void }) {
  const skips = useStorageItem(skipsItem, []);
  const [f, setF] = useState({ from: todayStr(), to: todayStr(), reason: '', move: true });
  const [msg, setMsg] = useState('');

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-ink/20 p-6" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl border border-line bg-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-sm font-semibold">Days off</h3>
          <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-2 px-5 py-4">
          <div className="flex items-center gap-2">
            <input className={input} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: f.to < e.target.value ? e.target.value : f.to })} />
            <span className="text-muted">to</span>
            <input className={input} type="date" min={f.from} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </div>
          <input className={input} placeholder="Reason (optional)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={f.move} onChange={(e) => setF({ ...f, move: e.target.checked })} />
            Move unfinished lessons I added myself to the next study day. Timetable lessons are simply skipped.
          </label>
          <button
            disabled={!f.from || !f.to}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white"
            onClick={async () => {
              const moved = await addSkipRange(f.from, f.to, f.reason, f.move);
              setMsg(moved ? `Days off added; moved ${moved} lessons.` : 'Days off added.');
              setF({ ...f, reason: '' });
            }}
          >
            <CalendarOff size={14} /> Mark days off
          </button>
          {msg && <p className="text-xs text-muted">{msg}</p>}
        </div>
        <ul className="max-h-56 divide-y divide-line overflow-y-auto border-t border-line px-5 text-sm">
          {[...skips].sort((a, b) => a.from.localeCompare(b.from)).map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2.5">
              <span>
                <span className="num">{s.from === s.to ? fmtShort(s.from) : `${fmtShort(s.from)} - ${fmtShort(s.to)}`}</span>
                {s.reason && <span className="text-muted"> · {s.reason}</span>}
              </span>
              <button aria-label="Remove" className="text-muted hover:text-red-600" onClick={() => removeSkip(s.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
          {skips.length === 0 && <li className="py-3 text-muted">No days off.</li>}
        </ul>
      </div>
    </div>
  );
}
