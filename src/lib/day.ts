// A "day" runs 8:00 AM -> 8:00 AM in the user's timezone. Day keys are YYYY-MM-DD.

const DAY_START_HOUR = 8;

function parts(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(date)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

export function toKey(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function addDays(key: string, n: number) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function dayKey(date: Date, tz: string) {
  const shifted = new Date(date.getTime() - DAY_START_HOUR * 3600_000);
  const p = parts(shifted, tz);
  return toKey(p.year, p.month, p.day);
}

/** Minutes the timezone is ahead of UTC at a given instant. */
function offsetMinutes(date: Date, tz: string) {
  const p = parts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** Wall-clock date + time in a timezone -> real instant. */
export function zonedToDate(dateKey: string, time: string, tz: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const off1 = offsetMinutes(new Date(guess), tz);
  const off2 = offsetMinutes(new Date(guess - off1 * 60000), tz);
  return new Date(guess - off2 * 60000);
}

export function formatTime(date: Date, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(date);
}

export function weekday(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

/** Monday..Sunday containing the given day key. */
export function weekRange(key: string): [string, string] {
  const dow = weekday(key);
  const monday = addDays(key, dow === 0 ? -6 : 1 - dow);
  return [monday, addDays(monday, 6)];
}

export function monthRange(key: string): [string, string] {
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [toKey(y, m, 1), toKey(y, m, last)];
}

export function prettyDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
}
