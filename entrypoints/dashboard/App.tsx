import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, CalendarRange, Check, FlaskConical, ListChecks, X } from 'lucide-react';
import { activeTimerItem, demoBackupItem, lastResultItem, skipsItem, timetableItem } from '@/lib/storage';
import { syncTimetable } from '@/lib/timetable';
import { useStorageItem } from '@/lib/hooks';
import { enterDemo, exitDemo } from '@/lib/demo';
import { useTimer } from '@/lib/useTimer';
import { send } from '@/lib/messages';
import { fmtClock, fmtMin } from '@/lib/dates';
import { remainingMs } from '@/lib/timer';
import TodayView from './views/TodayView';
import CalendarView from './views/CalendarView';
import TimetableView from './views/TimetableView';
import ReportsView from './views/ReportsView';
import OfflineFocus from './views/OfflineFocus';

type View = 'today' | 'timetable' | 'calendar' | 'reports';
const TABS: { id: View; label: string; Icon: typeof ListChecks }[] = [
  { id: 'today', label: 'Today', Icon: ListChecks },
  { id: 'timetable', label: 'Timetable', Icon: CalendarRange },
  { id: 'calendar', label: 'Calendar', Icon: CalendarDays },
  { id: 'reports', label: 'Reports', Icon: BarChart3 },
];

function TimerChip({ onClick }: { onClick: () => void }) {
  // Chime here only for offline lessons; the study tab's own card handles URL lessons.
  const { timer, now } = useTimer(() => true, { chime: (t) => t.mode === 'offline' });
  if (!timer) return null;
  return (
    <button
      onClick={onClick}
      className="no-print flex items-center gap-2 rounded-lg border border-accent/40 bg-card px-3 py-1.5 text-sm hover:border-accent"
    >
      <span className="num font-semibold text-accent">{fmtClock(remainingMs(timer, now))}</span>
      <span className="max-w-48 truncate text-muted">{timer.isBreak ? 'Break' : timer.lessonTitle}</span>
    </button>
  );
}

export default function App() {
  const [view, setView] = useState<View>('today');
  const [dismissedKey, setDismissedKey] = useState('');
  const [demoMsg, setDemoMsg] = useState('');
  const timer = useStorageItem(activeTimerItem, null);
  const demo = useStorageItem(demoBackupItem, null);
  const result = useStorageItem(lastResultItem, null);
  const slots = useStorageItem(timetableItem, []);
  const skips = useStorageItem(skipsItem, []);

  // Keep upcoming lessons in step with the weekly template (debounced so bulk writes settle first).
  useEffect(() => {
    const t = setTimeout(() => void syncTimetable(), 400);
    return () => clearTimeout(t);
  }, [slots, skips, demo]);

  const sessionKey = timer ? String(timer.sessionStartedAt ?? timer.lessonId) : '';
  // A brand-new session always opens its focus view again.
  useEffect(() => setDismissedKey(''), [sessionKey]);
  const showFocus = !!timer && timer.mode === 'offline' && dismissedKey !== sessionKey;

  if (showFocus && timer) return <OfflineFocus timer={timer} onExit={() => setDismissedKey(sessionKey)} />;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1800px] flex-col px-8">
      {demo && (
        <div className="no-print sticky top-0 z-30 -mx-8 flex items-center justify-between gap-4 border-b border-accent/30 bg-card px-8 py-2.5 text-sm">
          <span className="flex items-center gap-2">
            <FlaskConical size={15} className="text-accent" />
            Demo mode: sample data. Your own data is safely stored and comes back when you exit.
          </span>
          <button onClick={() => exitDemo()} className="rounded-lg bg-accent px-3 py-1 text-sm font-medium text-white">
            Exit demo
          </button>
        </div>
      )}

      <header className="no-print flex items-center justify-between border-b border-line py-5">
        <h1 className="text-base font-semibold tracking-tight">Study Tracker</h1>
        <div className="flex items-center gap-3">
        {timer && view !== 'today' && <TimerChip onClick={() => setView('today')} />}
        <nav className="flex gap-1">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${
                view === id ? 'bg-ink text-white' : 'text-muted hover:bg-line/60'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
        </div>
      </header>

      <main className="flex-1 py-8">
        {!timer && result && (
          <div className="no-print mb-6 flex items-center gap-3 rounded-lg border border-line bg-card px-4 py-3 text-sm">
            <Check size={15} className="text-accent" />
            <span className="flex-1">
              {result.kind === 'done' ? 'Completed' : 'Stopped'} {result.subject}: {result.lessonTitle} after{' '}
              <span className="num">{fmtMin(result.actualMin)}</span>.
            </span>
            {result.kind === 'stopped' && (
              <>
                <button
                  className="rounded-lg bg-accent px-3 py-1 text-sm font-medium text-white"
                  onClick={() => send({ type: 'start', lessonId: result.lessonId })}
                >
                  Continue
                </button>
                <button
                  className="rounded-lg border border-line px-3 py-1 text-sm hover:border-accent hover:text-accent"
                  onClick={() => send({ type: 'start', lessonId: result.lessonId, restart: true })}
                >
                  Restart
                </button>
              </>
            )}
            <button aria-label="Dismiss" className="text-muted hover:text-ink" onClick={() => lastResultItem.setValue(null)}>
              <X size={15} />
            </button>
          </div>
        )}
        {view === 'today' && <TodayView onOpenFocus={() => setDismissedKey('')} onTry={async () => setDemoMsg((await enterDemo()) ?? '')} />}
        {view === 'timetable' && <TimetableView />}
        {view === 'calendar' && <CalendarView />}
        {view === 'reports' && <ReportsView />}
        {demoMsg && <p className="mt-4 text-sm text-red-600">{demoMsg}</p>}
      </main>

      <footer className="no-print flex items-center justify-between border-t border-line py-4 text-xs text-muted">
        <span>All data stays on this device.</span>
        {!demo && (
          <button className="hover:text-ink" onClick={async () => setDemoMsg((await enterDemo()) ?? '')}>
            Try demo mode
          </button>
        )}
      </footer>
    </div>
  );
}
