import type { Confidence } from './types';

export type Msg =
  | { type: 'start'; lessonId: string; restart?: boolean }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'stop'; leftOffAt?: string }
  | { type: 'done'; confidence?: Confidence }
  | { type: 'extend' }
  | { type: 'break' }
  | { type: 'endBreak' }
  | { type: 'overtime' }
  | { type: 'whoami' }
  | { type: 'focusTimer' }
  | { type: 'closeWindow' }
  | { type: 'openDashboard' };

export interface Reply {
  ok: boolean;
  error?: string;
  tabId?: number;
}

export async function send(msg: Msg): Promise<Reply> {
  try {
    const r = (await browser.runtime.sendMessage(msg)) as Reply | undefined;
    return r ?? { ok: false, error: 'No response' };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
