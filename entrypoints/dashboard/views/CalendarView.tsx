import { useRef, useState } from 'react';
import { CalendarOff, ChevronLeft, ChevronRight, Download, FileUp, HardDriveDownload, HardDriveUpload } from 'lucide-react';
import { lessonsItem, skipsItem } from '@/lib/storage';
import { isSkipped } from '@/lib/timetable';
import { useStorageItem } from '@/lib/hooks';
import { daysInMonth, monthLabel, todayStr } from '@/lib/dates';
import { backupJson, downloadTemplate, parseWorkbook, restoreJson, type ImportRow } from '@/lib/files';
import LessonDrawer from './LessonDrawer';
import ImportDialog from './ImportDialog';
import DaysOffPanel from './DaysOffPanel';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const tool =
  'flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm hover:border-accent hover:text-accent';

export default function CalendarView() {
  const lessons = useStorageItem(lessonsItem, []);
  const skips = useStorageItem(skipsItem, []);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m0: now.getMonth() });
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportRow[] | null>(null);
  const [msg, setMsg] = useState('');
  const [daysOff, setDaysOff] = useState(false);
  const xlsxRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const today = todayStr();

  const shift = (d: number) => {
    const t = new Date(ym.y, ym.m0 + d, 1);
    setYm({ y: t.getFullYear(), m0: t.getMonth() });
  };

  const lead = (new Date(ym.y, ym.m0, 1).getDay() + 6) % 7;
  const total = daysInMonth(ym.y, ym.m0);
  const cells: (string | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: total }, (_, i) => `${ym.y}-${String(ym.m0 + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`),
  ];
  while (cells.length % 7) cells.push(null);

  const onXlsx = async (f?: File) => {
    if (!f) return;
    try {
      const rows = parseWorkbook(await f.arrayBuffer());
      if (rows.length === 0) setMsg('That spreadsheet has no rows.');
      else {
        setMsg('');
        setPreview(rows);
      }
    } catch {
      setMsg('Could not read that file as a spreadsheet.');
    }
    if (xlsxRef.current) xlsxRef.current.value = '';
  };

  const onJson = async (f?: File) => {
    if (!f) return;
    if (!confirm('Restoring replaces all current lessons and sessions. Continue?')) return;
    try {
      const r = await restoreJson(f);
      setMsg(`Restored ${r.lessons} lessons and ${r.sessions} sessions.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Restore failed.');
    }
    if (jsonRef.current) jsonRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button className="rounded-lg border border-line bg-card p-1.5" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft size={16} />
          </button>
          <h2 className="w-44 text-center text-lg font-semibold tracking-tight">{monthLabel(ym.y, ym.m0)}</h2>
          <button className="rounded-lg border border-line bg-card p-1.5" onClick={() => shift(1)} aria-label="Next month">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={tool} onClick={() => setDaysOff(true)}>
            <CalendarOff size={14} /> Days off
          </button>
          <button className={tool} onClick={() => xlsxRef.current?.click()}>
            <FileUp size={14} /> Import Excel
          </button>
          <button className={tool} onClick={downloadTemplate}>
            <Download size={14} /> Download Template (.xlsx)
          </button>
          <button className={tool} onClick={backupJson}>
            <HardDriveDownload size={14} /> Backup
          </button>
          <button className={tool} onClick={() => jsonRef.current?.click()}>
            <HardDriveUpload size={14} /> Restore
          </button>
          <input ref={xlsxRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => onXlsx(e.target.files?.[0])} />
          <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(e) => onJson(e.target.files?.[0])} />
        </div>
      </div>
      {msg && <div className="text-sm text-muted">{msg}</div>}

      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="grid grid-cols-7 border-b border-line text-xs text-muted">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-3 py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((date, i) => {
            if (!date) return <div key={i} className="min-h-[104px] border-b border-r border-line bg-paper/60" />;
            const day = lessons.filter((l) => l.date === date);
            const off = isSkipped(date, skips);
            return (
              <button
                key={date}
                onClick={() => setSelected(date)}
                title={off ? `Day off${off.reason ? `: ${off.reason}` : ''}` : undefined}
                className={`min-h-[104px] border-b border-r border-line p-2 text-left align-top hover:bg-paper ${off ? 'bg-line/50' : ''}`}
              >
                <span
                  className={`num inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${
                    date === today ? 'bg-accent font-semibold text-white' : 'text-muted'
                  }`}
                >
                  {Number(date.slice(8))}
                </span>
                {off && <span className="ml-1.5 text-[11px] text-muted">Off{off.reason ? `: ${off.reason}` : ''}</span>}
                <div className="mt-1 space-y-1">
                  {day.slice(0, 3).map((l) => (
                    <div
                      key={l.id}
                      className={`flex items-center gap-1.5 truncate rounded border border-line px-1.5 py-0.5 text-[11px] leading-4 ${
                        l.status === 'done' ? 'text-muted' : ''
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${l.status === 'done' ? 'bg-muted' : 'bg-accent'}`}
                      />
                      <span className="truncate">{l.subject}</span>
                    </div>
                  ))}
                  {day.length > 3 && <div className="num px-1 text-[11px] text-muted">+{day.length - 3} more</div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {selected && <LessonDrawer date={selected} onClose={() => setSelected(null)} />}
      {daysOff && <DaysOffPanel onClose={() => setDaysOff(false)} />}
      {preview && <ImportDialog rows={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
