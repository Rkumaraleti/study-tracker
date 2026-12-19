const pad = (n: number) => String(n).padStart(2, '0');

export const toDateStr = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayStr = () => toDateStr(new Date());

export const parseDate = (s: string) => {
  const [y = 1970, m = 1, d = 1] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};

/** Monday-based week start. */
export const startOfWeek = (s: string) => {
  const d = parseDate(s);
  const dow = (d.getDay() + 6) % 7;
  return addDays(s, -dow);
};

export const daysInMonth = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();

export const monthLabel = (y: number, m0: number) =>
  new Date(y, m0, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export const fmtLong = (s: string) =>
  parseDate(s).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export const fmtShort = (s: string) =>
  parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export const diffDays = (a: string, b: string) =>
  Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86400000);

export const fmtClock = (ms: number) => {
  const neg = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const core = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return neg ? `+${core}` : core;
};

export const fmtMin = (min: number) => {
  const r = Math.round(min);
  if (r < 60) return `${r}m`;
  const h = Math.floor(r / 60);
  const m = r % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
};
