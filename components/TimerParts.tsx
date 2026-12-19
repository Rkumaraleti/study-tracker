import { useState, type CSSProperties, type ReactNode } from 'react';
import { send } from '@/lib/messages';
import { C } from '@/lib/theme';
import type { Confidence } from '@/lib/types';

// Everything here uses explicit px and inline styles so host-page CSS cannot distort it.
const base: CSSProperties = {
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  fontVariantNumeric: 'tabular-nums',
  color: C.ink,
  fontSize: '13px',
  lineHeight: '18px',
  boxSizing: 'border-box',
};

export const btn = (primary = false, scale = 1): CSSProperties => ({
  ...base,
  height: `${30 * scale}px`,
  padding: `0 ${12 * scale}px`,
  borderRadius: '8px',
  border: `1px solid ${primary ? C.accent : C.line}`,
  background: primary ? C.accent : C.card,
  color: primary ? '#fff' : C.ink,
  fontSize: `${13 * scale}px`,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  cursor: 'pointer',
  margin: 0,
});

export const iconBtn = (primary = false): CSSProperties => ({
  ...btn(primary),
  width: '30px',
  padding: 0,
  justifyContent: 'center',
});

const row: CSSProperties = { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' };

export function Panel({ children, scale = 1 }: { children: ReactNode; scale?: number }) {
  return (
    <div
      style={{
        ...base,
        marginTop: `${10 * scale}px`,
        paddingTop: `${10 * scale}px`,
        borderTop: `1px solid ${C.line}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      {children}
    </div>
  );
}

export function StopForm({ onClose, scale = 1 }: { onClose: () => void; scale?: number }) {
  const [note, setNote] = useState('');
  const submit = async () => {
    await send({ type: 'stop', leftOffAt: note });
    onClose();
  };
  return (
    <Panel scale={scale}>
      <input
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') void submit();
          if (e.key === 'Escape') onClose();
        }}
        placeholder="Left off at... (optional)"
        style={{
          ...base,
          height: `${34 * scale}px`,
          padding: '0 10px',
          border: `1px solid ${C.line}`,
          borderRadius: '8px',
          background: C.paper,
          outline: 'none',
          fontSize: `${13 * scale}px`,
          width: '100%',
        }}
      />
      <div style={row}>
        <button style={btn(true, scale)} onClick={submit}>
          Stop session
        </button>
        <button style={btn(false, scale)} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Panel>
  );
}

const TAGS: { value: Confidence; label: string; dots: number }[] = [
  { value: 'solid', label: 'Solid', dots: 3 },
  { value: 'okay', label: 'Okay', dots: 2 },
  { value: 'needs_revision', label: 'Needs Revision', dots: 1 },
];

export function DoneForm({ onClose, scale = 1 }: { onClose: () => void; scale?: number }) {
  const finish = async (confidence?: Confidence) => {
    await send({ type: 'done', confidence });
    onClose();
  };
  return (
    <Panel scale={scale}>
      <div style={{ color: C.muted, fontSize: `${12 * scale}px` }}>How well did it stick? (optional)</div>
      <div style={row}>
        {TAGS.map((t) => (
          <button key={t.value} style={btn(false, scale)} onClick={() => finish(t.value)}>
            <span style={{ display: 'inline-flex', gap: '3px' }}>
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: i < t.dots ? C.accent : C.line,
                    display: 'inline-block',
                  }}
                />
              ))}
            </span>
            {t.label}
          </button>
        ))}
      </div>
      <div style={row}>
        <button style={btn(true, scale)} onClick={() => finish()}>
          Done, no tag
        </button>
        <button style={btn(false, scale)} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Panel>
  );
}

export function OvertimeBar({
  isBreak,
  onDone,
  scale = 1,
}: {
  isBreak: boolean;
  onDone: () => void;
  scale?: number;
}) {
  return (
    <Panel scale={scale}>
      <div style={{ color: C.muted, fontSize: `${12 * scale}px` }}>
        {isBreak ? 'Break is over.' : "Time's up."}
      </div>
      <div style={row}>
        {isBreak ? (
          <button style={btn(true, scale)} onClick={() => send({ type: 'endBreak' })}>
            Back to lesson
          </button>
        ) : (
          <>
            <button style={btn(true, scale)} onClick={() => send({ type: 'extend' })}>
              +5 min
            </button>
            <button style={btn(false, scale)} onClick={() => send({ type: 'break' })}>
              5m Break
            </button>
          </>
        )}
        <button style={btn(false, scale)} onClick={onDone}>
          Done
        </button>
      </div>
    </Panel>
  );
}
