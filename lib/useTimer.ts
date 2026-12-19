import { useEffect, useRef } from 'react';
import { activeTimerItem } from './storage';
import { useNow, useStorageItem } from './hooks';
import { playChime } from './chime';
import { send } from './messages';
import { elapsedMs } from './timer';
import type { ActiveTimer } from './types';

/**
 * Reads the persisted timer, filters it through `match`, ticks for display only,
 * chimes on the transition into overtime, and nudges the background if its alarm lagged.
 */
export function useTimer(match: (t: ActiveTimer) => boolean, opts: { chime?: (t: ActiveTimer) => boolean } = {}) {
  const raw = useStorageItem(activeTimerItem, null);
  const timer = raw && match(raw) ? raw : null;
  const now = useNow(!!timer && !timer.isPaused);

  const prevOvertime = useRef<boolean | undefined>(undefined);
  const overtime = timer?.isOvertime;
  useEffect(() => {
    if (!timer) {
      prevOvertime.current = undefined;
      return;
    }
    if (prevOvertime.current === false && timer.isOvertime && (opts.chime?.(timer) ?? true)) void playChime();
    prevOvertime.current = timer.isOvertime;
  }, [timer?.startedAt, overtime, !!timer]); // eslint-disable-line react-hooks/exhaustive-deps

  const nudged = useRef('');
  useEffect(() => {
    if (!timer || timer.isPaused || timer.isOvertime) return;
    const key = `${timer.startedAt}:${timer.plannedMs}`;
    if (elapsedMs(timer, now) >= timer.plannedMs && nudged.current !== key) {
      nudged.current = key;
      void send({ type: 'overtime' });
    }
  }, [timer, now]);

  return { timer, now };
}
