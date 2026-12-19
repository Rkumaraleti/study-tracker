import * as XLSX from 'xlsx';
import { weeklySummaryRows } from './analytics';
import { lessonsItem, sessionsItem, skipsItem, timetableItem, uid } from './storage';
import { todayStr, toDateStr } from './dates';
import type { Lesson, SessionLog } from './types';

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Excel import ---------- */

export interface ImportRow {
  row: number;
  lesson: Lesson | null;
  warnings: string[];
}

const pad = (n: number) => String(n).padStart(2, '0');

function cellToDate(v: unknown): string {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'number') {
    const p = XLSX.SSF.parse_date_code(v);
    return p ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : '';
  }
  if (v instanceof Date) return toDateStr(v);
  const s = String(v).trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) {
    const [y = 0, m = 0, d = 0] = s.split('-').map(Number);
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  const t = new Date(s);
  return isNaN(t.getTime()) ? '' : toDateStr(t);
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());

export function parseWorkbook(buf: ArrayBuffer): ImportRow[] {
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0] ?? ''];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, blankrows: false });
  if (rows.length === 0) return [];

  const header = (rows[0] ?? []).map((h) => str(h).toLowerCase());
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
  const hasHeader = find('date') >= 0 || find('subject') >= 0 || find('lesson') >= 0;
  const idx = {
    date: hasHeader ? find('date') : 0,
    subject: hasHeader ? find('subject') : 1,
    title: hasHeader ? find('lesson', 'title', 'topic') : 2,
    min: hasHeader ? find('minute', 'min', 'duration') : 3,
    url: hasHeader ? find('url', 'link', 'resource') : 4,
  };
  const body = hasHeader ? rows.slice(1) : rows;

  let lastDate = '';
  let lastSubject = '';
  return body.map((r, i): ImportRow => {
    const warnings: string[] = [];
    const rowNum = i + (hasHeader ? 2 : 1);
    const date = cellToDate(r[idx.date]);
    const subject = str(r[idx.subject]);
    if (date) lastDate = date;
    else if (lastDate) warnings.push('Date inherited');
    if (subject) lastSubject = subject;
    else if (lastSubject) warnings.push('Subject inherited');

    const title = str(r[idx.title]);
    const effDate = date || lastDate;
    const effSubject = subject || lastSubject;
    if (!title) return { row: rowNum, lesson: null, warnings: ['No lesson title - skipped'] };
    if (!effDate) return { row: rowNum, lesson: null, warnings: ['No date available - skipped'] };
    if (!effSubject) return { row: rowNum, lesson: null, warnings: ['No subject available - skipped'] };

    const minRaw = Number(str(r[idx.min]).replace(/[^\d.]/g, ''));
    const plannedMin = minRaw > 0 ? Math.round(minRaw) : 30;
    if (!(minRaw > 0)) warnings.push('Minutes defaulted to 30');
    const url = str(r[idx.url]);
    return {
      row: rowNum,
      warnings,
      lesson: {
        id: uid(),
        date: effDate,
        subject: effSubject,
        title,
        plannedMin,
        mode: url ? 'url' : 'offline',
        url: url || undefined,
        status: 'pending',
      },
    };
  });
}

export async function importLessons(rows: ImportRow[]) {
  const add = rows.flatMap((r) => (r.lesson ? [r.lesson] : []));
  const all = await lessonsItem.getValue();
  await lessonsItem.setValue([...all, ...add]);
  return add.length;
}

export function downloadTemplate() {
  const t = todayStr();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Date', 'Subject', 'Lesson', 'Minutes', 'Resource URL'],
    [t, 'Mathematics', 'Limits and continuity', 45, 'https://www.khanacademy.org/math/calculus-1'],
    ['', '', 'Practice problems 1-10', 30, ''],
    ['', 'Physics', 'Newton laws of motion', 40, 'https://www.youtube.com/'],
  ]);
  ws['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 32 }, { wch: 10 }, { wch: 44 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Lessons');
  XLSX.writeFile(wb, 'study-tracker-template.xlsx');
}

/* ---------- Report export ---------- */

export function exportReportXlsx(sessions: SessionLog[], lessons: Lesson[]) {
  const raw = sessions.map((s) => ({
    Date: s.date,
    Subject: s.subject,
    Lesson: s.lessonTitle,
    Mode: s.mode,
    'Planned (min)': s.plannedMin,
    'Actual (min)': s.actualMin,
    Completed: s.completed ? 'Yes' : 'No',
    Confidence: s.confidence ?? '',
    Started: new Date(s.startedAt).toLocaleString(),
    Ended: new Date(s.endedAt).toLocaleString(),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(raw), 'Sessions');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(weeklySummaryRows(sessions, lessons)), 'Weekly Summary');
  XLSX.writeFile(wb, `study-report-${todayStr()}.xlsx`);
}

/* ---------- JSON backup ---------- */

export async function backupJson() {
  const data = {
    app: 'study-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    lessons: await lessonsItem.getValue(),
    sessions: await sessionsItem.getValue(),
    timetable: await timetableItem.getValue(),
    skips: await skipsItem.getValue(),
  };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `study-backup-${todayStr()}.json`);
}

export async function restoreJson(file: File) {
  const data = JSON.parse(await file.text());
  if (!Array.isArray(data?.lessons) || !Array.isArray(data?.sessions)) {
    throw new Error('Not a Study Tracker backup file.');
  }
  await lessonsItem.setValue(data.lessons);
  await sessionsItem.setValue(data.sessions);
  await timetableItem.setValue(Array.isArray(data.timetable) ? data.timetable : []);
  await skipsItem.setValue(Array.isArray(data.skips) ? data.skips : []);
  return { lessons: data.lessons.length as number, sessions: data.sessions.length as number };
}
