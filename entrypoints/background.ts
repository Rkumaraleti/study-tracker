import {
  ALARM,
  IDLE_SECONDS,
  doneTimer,
  endBreak,
  focusStudyWindow,
  extendTimer,
  markOvertime,
  pauseTimer,
  reconcile,
  resumeTimer,
  startBreak,
  startLesson,
  stopTimer,
} from '@/lib/engine';
import { activeTimerItem } from '@/lib/storage';
import type { Msg, Reply } from '@/lib/messages';

async function openDashboard() {
  const url = browser.runtime.getURL('/dashboard.html');
  const [existing] = await browser.tabs.query({ url });
  if (existing?.id !== undefined) {
    await browser.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) await browser.windows.update(existing.windowId, { focused: true });
  } else {
    await browser.tabs.create({ url });
  }
}

async function handle(msg: Msg, sender: Browser.runtime.MessageSender): Promise<Reply> {
  switch (msg.type) {
    case 'start':
      return startLesson(msg.lessonId, msg.restart);
    case 'pause':
      return pauseTimer();
    case 'resume':
      return resumeTimer();
    case 'stop':
      return stopTimer(msg.leftOffAt);
    case 'done':
      return doneTimer(msg.confidence);
    case 'extend':
      return extendTimer();
    case 'break':
      return startBreak();
    case 'endBreak':
      return endBreak();
    case 'overtime':
      return markOvertime();
    case 'whoami':
      return { ok: true, tabId: sender.tab?.id };
    case 'focusTimer':
      return focusStudyWindow();
    case 'closeWindow':
      if (sender.tab?.windowId !== undefined) await browser.windows.remove(sender.tab.windowId);
      return { ok: true };
    case 'openDashboard':
      await openDashboard();
      return { ok: true };
  }
}

export default defineBackground(() => {
  // Open the full-tab dashboard from the toolbar icon.
  browser.action.onClicked.addListener(() => void openDashboard());

  browser.runtime.onMessage.addListener((msg: Msg, sender, sendResponse) => {
    handle(msg, sender).then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  });

  // Zero-drift engine: the end moment is an absolute alarm, never a ticking interval.
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void markOvertime();
  });

  // Idle detection applies only to URL lessons.
  browser.idle.setDetectionInterval(IDLE_SECONDS);
  browser.idle.onStateChanged.addListener(async (state) => {
    const t = await activeTimerItem.getValue();
    if (!t || t.mode !== 'url' || t.isBreak) return;
    if (state !== 'active' && !t.isPaused) {
      await pauseTimer({ by: 'idle', backdateMs: IDLE_SECONDS * 1000 });
    } else if (state === 'active' && t.isPaused && t.pausedBy === 'idle') {
      await resumeTimer();
    }
  });

  // Study tab closed: pause rather than silently counting.
  browser.tabs.onRemoved.addListener(async (tabId) => {
    const t = await activeTimerItem.getValue();
    if (t && t.tabId === tabId && !t.isPaused && !t.isBreak) await pauseTimer({ by: 'tab' });
  });

  // Whole window closed (covers cases where the tab id was never captured).
  browser.windows.onRemoved.addListener(async (windowId) => {
    const t = await activeTimerItem.getValue();
    if (t && t.windowId === windowId && !t.isPaused && !t.isBreak) await pauseTimer({ by: 'tab' });
  });

  // Service worker woke up: make sure the alarm matches persisted state.
  void reconcile();
});
