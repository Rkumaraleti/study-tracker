import { useState } from 'react';
import { ArrowLeft, Check, Pause, Play, Square } from 'lucide-react';
import { useTimer } from '@/lib/useTimer';
import { send } from '@/lib/messages';
import { C } from '@/lib/theme';
import { fmtClock } from '@/lib/dates';
import { remainingMs } from '@/lib/timer';
import type { ActiveTimer } from '@/lib/types';
import { Glow } from '@/components/Glow';
import { DoneForm, OvertimeBar, StopForm, btn } from '@/components/TimerParts';

export default function OfflineFocus({ timer: initial, onExit }: { timer: ActiveTimer; onExit: () => void }) {
  const { timer: live, now } = useTimer((t) => t.mode === 'offline');
  const timer = live ?? initial;
  const [panel, setPanel] = useState<'none' | 'stop' | 'done'>('none');
  const close = () => setPanel('none');

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: C.paper,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        fontVariantNumeric: 'tabular-nums',
        color: C.ink,
      }}
    >
      {timer.isOvertime && <Glow />}
      <button
        onClick={onExit}
        style={{ ...btn(false), position: 'absolute', top: '20px', left: '20px', zIndex: 2147483647 }}
        title="The timer keeps running"
      >
        <ArrowLeft size={14} />
        Back to dashboard
      </button>
      <div style={{ width: '440px', maxWidth: '90vw', textAlign: 'center' }}>
        <div style={{ color: C.muted, fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {timer.isBreak ? 'Break' : timer.subject}
          {timer.isPaused ? ' - paused' : ''}
        </div>
        <div style={{ marginTop: '8px', fontSize: '20px', fontWeight: 500 }}>{timer.lessonTitle}</div>
        {timer.note && !timer.isBreak && (
          <div style={{ marginTop: '6px', color: C.muted, fontSize: '14px' }}>Left off at: {timer.note}</div>
        )}
        <div
          style={{
            margin: '28px 0',
            fontSize: '96px',
            lineHeight: '104px',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            color: timer.isOvertime ? C.accent : C.ink,
          }}
        >
          {fmtClock(remainingMs(timer, now))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
          {timer.isBreak ? (
            <button style={btn(false, 1.2)} onClick={() => send({ type: 'endBreak' })}>
              Back to lesson
            </button>
          ) : (
            <button
              style={btn(false, 1.2)}
              onClick={() => send({ type: timer.isPaused ? 'resume' : 'pause' })}
            >
              {timer.isPaused ? <Play size={15} /> : <Pause size={15} />}
              {timer.isPaused ? 'Resume' : 'Pause'}
            </button>
          )}
          <button style={btn(false, 1.2)} onClick={() => setPanel(panel === 'stop' ? 'none' : 'stop')}>
            <Square size={15} />
            Stop
          </button>
          <button style={btn(true, 1.2)} onClick={() => setPanel(panel === 'done' ? 'none' : 'done')}>
            <Check size={15} />
            Done
          </button>
        </div>
        <div style={{ textAlign: 'left' }}>
          {panel === 'stop' && <StopForm onClose={close} scale={1.15} />}
          {panel === 'done' && <DoneForm onClose={close} scale={1.15} />}
          {panel === 'none' && timer.isOvertime && (
            <OvertimeBar isBreak={!!timer.isBreak} onDone={() => setPanel('done')} scale={1.15} />
          )}
        </div>
      </div>
    </div>
  );
}
