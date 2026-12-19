import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Printer } from 'lucide-react';
import { lessonsItem, sessionsItem, skipsItem } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { addDays, fmtMin, fmtShort, monthLabel, startOfWeek, todayStr } from '@/lib/dates';
import { monthlyReport, overallReport, weeklyReport } from '@/lib/analytics';
import { exportReportXlsx } from '@/lib/files';
import { C } from '@/lib/theme';
import { CONFIDENCE_LABEL } from '@/lib/types';

type Tab = 'weekly' | 'monthly' | 'overall';

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`print-card rounded-xl border border-line bg-card p-5 ${className}`}>
      <h3 className="mb-4 text-xs font-medium uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="print-card rounded-xl border border-line bg-card p-5">
      <div className="text-xs text-muted">{label}</div>
      <div className="num mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="num mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-muted">No data yet.</p>;
}

function HBars({ rows, unit }: { rows: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <Empty />;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{r.label}</span>
            <span className="num text-muted">
              {r.value}
              {unit}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-line">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Nav({ label, onPrev, onNext }: { label: string; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="no-print flex items-center gap-2">
      <button className="rounded-lg border border-line bg-card p-1.5" onClick={onPrev} aria-label="Previous">
        <ChevronLeft size={16} />
      </button>
      <span className="num min-w-44 text-center text-sm font-medium">{label}</span>
      <button className="rounded-lg border border-line bg-card p-1.5" onClick={onNext} aria-label="Next">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

const axis = { fontSize: 12, fill: C.muted };

function Weekly() {
  const lessons = useStorageItem(lessonsItem, []);
  const sessions = useStorageItem(sessionsItem, []);
  const [ws, setWs] = useState(() => startOfWeek(todayStr()));
  const r = weeklyReport(lessons, sessions, ws);

  return (
    <div className="space-y-5">
      <Nav label={`${fmtShort(ws)} - ${fmtShort(addDays(ws, 6))}`} onPrev={() => setWs(addDays(ws, -7))} onNext={() => setWs(addDays(ws, 7))} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Planned" value={`${r.plannedHours}h`} />
        <Stat label="Studied" value={`${r.actualHours}h`} />
        <Stat label="Lessons completed" value={`${r.lessonsDone} / ${r.lessonsPlanned}`} />
        <Stat label="Carry-over" value={r.carryOver} sub="unfinished, past days" />
      </div>
      <Card title="Planned vs. actual hours">
        <div style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.days} barGap={4}>
              <CartesianGrid vertical={false} stroke={C.line} />
              <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} width={32} />
              <Tooltip cursor={{ fill: C.paper }} contentStyle={{ borderRadius: 8, border: `1px solid ${C.line}`, boxShadow: 'none' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="planned" name="Planned (h)" fill="#D4D4CF" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="actual" name="Actual (h)" fill={C.accent} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Subject split">
          <HBars rows={r.subjects.map((s) => ({ label: s.subject, value: Math.round(s.min) }))} unit="m" />
        </Card>
        <Card title="Peak focus window">
          {r.peak ? (
            <>
              <div className="text-lg font-semibold">{r.peak.label}</div>
              <p className="num mb-4 text-sm text-muted">
                {r.peak.rate}% of sessions completed ({r.peak.sessions} sessions)
              </p>
              <HBars rows={r.rows.map((w) => ({ label: w.label, value: w.rate }))} unit="%" />
            </>
          ) : (
            <Empty />
          )}
        </Card>
      </div>
    </div>
  );
}

const SHADES = ['#F0EFEA', 'rgba(37,99,235,0.18)', 'rgba(37,99,235,0.38)', 'rgba(37,99,235,0.65)', 'rgba(37,99,235,0.95)'];
const shade = (min: number, max: number) => (min <= 0 ? 0 : Math.min(4, Math.ceil((min / Math.max(max, 1)) * 4)));

function Monthly() {
  const lessons = useStorageItem(lessonsItem, []);
  const sessions = useStorageItem(sessionsItem, []);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m0: now.getMonth() });
  const r = monthlyReport(lessons, sessions, ym.y, ym.m0);
  const lead = (new Date(ym.y, ym.m0, 1).getDay() + 6) % 7;
  const shift = (d: number) => {
    const t = new Date(ym.y, ym.m0 + d, 1);
    setYm({ y: t.getFullYear(), m0: t.getMonth() });
  };

  return (
    <div className="space-y-5">
      <Nav label={monthLabel(ym.y, ym.m0)} onPrev={() => shift(-1)} onNext={() => shift(1)} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Plan completed" value={`${r.planPct}%`} sub={`${r.lessonsDone} of ${r.lessonsTotal} lessons`} />
        <Stat label="Time studied" value={fmtMin(r.totalMin)} />
        <Stat label="Active days" value={r.days.filter((d) => d.min > 0).length} />
      </div>
      <Card title="Daily consistency">
        <div className="mb-1 grid grid-cols-7 gap-1.5 text-center text-xs text-muted">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <div key={i}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: lead }, (_, i) => (
            <div key={`b${i}`} />
          ))}
          {r.days.map((d) => (
            <div
              key={d.date}
              title={`${fmtShort(d.date)}: ${fmtMin(d.min)}`}
              className="num flex h-10 items-center justify-center rounded-md text-[11px]"
              style={{
                background: SHADES[shade(d.min, r.maxMin)],
                color: shade(d.min, r.maxMin) >= 3 ? '#fff' : C.muted,
              }}
            >
              {Number(d.date.slice(8))}
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-muted">
          Less
          {SHADES.map((s) => (
            <span key={s} className="h-3 w-3 rounded-sm" style={{ background: s }} />
          ))}
          More
        </div>
      </Card>
      <Card title="Estimation accuracy by subject (completed sessions, average)">
        {r.accuracy.length === 0 ? (
          <Empty />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="pb-2 font-medium">Subject</th>
                <th className="pb-2 font-medium">Planned</th>
                <th className="pb-2 font-medium">Actual</th>
                <th className="pb-2 font-medium">Difference</th>
              </tr>
            </thead>
            <tbody>
              {r.accuracy.map((a) => {
                const diff = a.planned ? Math.round(((a.actual - a.planned) / a.planned) * 100) : 0;
                return (
                  <tr key={a.subject} className="border-t border-line">
                    <td className="py-2">{a.subject}</td>
                    <td className="num py-2">{fmtMin(a.planned)}</td>
                    <td className="num py-2">{fmtMin(a.actual)}</td>
                    <td className="num py-2 text-muted">
                      {diff > 0 ? '+' : ''}
                      {diff}% {diff > 5 ? 'over' : diff < -5 ? 'under' : 'on target'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function Overall() {
  const lessons = useStorageItem(lessonsItem, []);
  const sessions = useStorageItem(sessionsItem, []);
  const skips = useStorageItem(skipsItem, []);
  const r = overallReport(lessons, sessions, skips);
  const tot = r.online + r.offline;
  const onlinePct = tot ? Math.round((r.online / tot) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Total studied" value={`${r.totalHours}h`} />
        <Stat label="Active days" value={r.activeDays} />
        <Stat label="Longest streak" value={`${r.longestStreak}d`} sub={`current ${r.currentStreak}d`} />
        <Stat label="Online / Offline" value={tot ? `${onlinePct} / ${100 - onlinePct}` : '-'} sub="percent of time" />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Hours by subject">
          <HBars rows={r.subjects.map((s) => ({ label: s.subject, value: s.hours }))} unit="h" />
        </Card>
        <Card title="Weak topics to revisit">
          {r.weak.length === 0 ? (
            <p className="text-sm text-muted">Nothing tagged {CONFIDENCE_LABEL.needs_revision}.</p>
          ) : (
            <ul className="divide-y divide-line">
              {r.weak.map((l) => (
                <li key={l.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="text-xs text-muted">
                    {l.subject} · <span className="num">{fmtShort(l.date)}</span>
                  </div>
                  <div className="text-sm">{l.title}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function ReportsView() {
  const [tab, setTab] = useState<Tab>('weekly');
  const lessons = useStorageItem(lessonsItem, []);
  const sessions = useStorageItem(sessionsItem, []);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'overall', label: 'Overall' },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border border-line bg-card p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1 text-sm ${tab === t.id ? 'bg-accent text-white' : 'text-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportReportXlsx(sessions, lessons)}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm hover:border-accent hover:text-accent"
          >
            <FileSpreadsheet size={14} /> Export Excel (.xlsx)
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-sm hover:border-accent hover:text-accent"
          >
            <Printer size={14} /> Print / Save PDF
          </button>
        </div>
      </div>
      {tab === 'weekly' && <Weekly />}
      {tab === 'monthly' && <Monthly />}
      {tab === 'overall' && <Overall />}
    </div>
  );
}
