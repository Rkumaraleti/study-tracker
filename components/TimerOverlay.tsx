import { lastResultItem } from '@/lib/storage';
import { useStorageItem } from '@/lib/hooks';
import { fmtMin } from '@/lib/dates';
import { useTimer } from '@/lib/useTimer';
import { send } from '@/lib/messages';
import { C } from '@/lib/theme';
import { TimerCard, cardBox } from './TimerCard';
import { btn } from './TimerParts';

const pos = { position: 'fixed', top: '16px', right: '16px', width: '300px', zIndex: 2147483647 } as const;

/** Floating card injected into the study tab; renders only for the matching tab. */
export function TimerOverlay({ tabId }: { tabId: number | undefined }) {
  const { timer, now } = useTimer((t) => tabId !== undefined && t.tabId === tabId);
  const result = useStorageItem(lastResultItem, null);

  if (timer) {
    return (
      <div style={pos}>
        <TimerCard timer={timer} now={now} />
      </div>
    );
  }
  if (!result || tabId === undefined || result.tabId !== tabId) return null;
  return (
    <div style={{ ...pos, ...cardBox }}>
      <div style={{ fontWeight: 600 }}>{result.kind === 'done' ? 'Lesson completed' : 'Session saved'}</div>
      <div style={{ color: C.muted, marginTop: '2px' }}>
        {result.subject}: {result.lessonTitle} - {fmtMin(result.actualMin)}
      </div>
      <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
        <button style={btn(true)} onClick={() => send({ type: 'closeWindow' })}>
          Close window
        </button>
        <button style={btn()} onClick={() => send({ type: 'openDashboard' })}>
          Dashboard
        </button>
        <button style={btn()} onClick={() => lastResultItem.setValue(null)}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
