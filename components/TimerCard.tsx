import { useState, type ReactNode } from 'react';
import { Check, Pause, Play, Square } from 'lucide-react';
import { send } from '@/lib/messages';
import { C } from '@/lib/theme';
import { fmtClock } from '@/lib/dates';
import { remainingMs } from '@/lib/timer';
import type { ActiveTimer } from '@/lib/types';
import { Glow } from './Glow';
import { DoneForm, OvertimeBar, StopForm, btn, iconBtn } from './TimerParts';

export const cardBox = {
  boxSizing: 'border-box',
  padding: '12px',
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: '12px',
  boxShadow: '0 4px 16px rgba(24,24,27,0.10)',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  fontVariantNumeric: 'tabular-nums',
  color: C.ink,
  fontSize: '13px',
  lineHeight: '18px',
} as const;

/** The timer card with every control. Used in the study tab and in the dashboard. */
export function TimerCard({ timer, now, extra }: { timer: ActiveTimer; now: number; extra?: ReactNode }) {
  const [panel, setPanel] = useState<'none' | 'stop' | 'done'>('none');
  const close = () => setPanel('none');

  return (
    <>
      {timer.isOvertime && <Glow />}
      <div style={cardBox}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{ color: C.muted, fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {timer.isBreak ? 'Break' : timer.subject}
              {timer.isPaused ? ' - paused' : ''}
            </div>
            <div style={{ fontSize: '22px', lineHeight: '28px', fontWeight: 600, color: timer.isOvertime ? C.accent : C.ink }}>
              {fmtClock(remainingMs(timer, now))}
            </div>
          </div>
          {!timer.isBreak && (
            <button
              style={iconBtn()}
              title={timer.isPaused ? 'Resume' : 'Pause'}
              onClick={() => send({ type: timer.isPaused ? 'resume' : 'pause' })}
            >
              {timer.isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
          <button style={iconBtn()} title="Stop" onClick={() => setPanel(panel === 'stop' ? 'none' : 'stop')}>
            <Square size={14} />
          </button>
          <button style={iconBtn(true)} title="Done" onClick={() => setPanel(panel === 'done' ? 'none' : 'done')}>
            <Check size={14} />
          </button>
        </div>
        {timer.note && !timer.isBreak && (
          <div style={{ marginTop: '8px', color: C.muted, fontSize: '12px' }}>Left off at: {timer.note}</div>
        )}
        {timer.isBreak && !timer.isOvertime && panel === 'none' && (
          <div style={{ marginTop: '10px' }}>
            <button style={btn()} onClick={() => send({ type: 'endBreak' })}>
              Back to lesson
            </button>
          </div>
        )}
        {panel === 'stop' && <StopForm onClose={close} />}
        {panel === 'done' && <DoneForm onClose={close} />}
        {panel === 'none' && timer.isOvertime && <OvertimeBar isBreak={!!timer.isBreak} onDone={() => setPanel('done')} />}
        {extra && <div style={{ marginTop: '10px' }}>{extra}</div>}
      </div>
    </>
  );
}
