// Streak-at-risk countdowns and bad-streak copy, shared by the Today cards.
import { addDays, zonedToDate } from "./day";
import { PRAYERS, prayerEndsForDay, type Method, type Prayer } from "./prayer";
import type { Settings } from "./types";

export type AlertRow = {
  category: "salah" | "deep_work" | "sleep" | "gym" | "diet";
  current: number;     // good streak, not counting today
  today_met: boolean;  // today already keeps the streak alive
  bad: number;         // days in a row missed (bad streak), not counting today
};

export const LABEL: Record<AlertRow["category"], string> = {
  salah: "Salah", deep_work: "Deep work", sleep: "Sleep", gym: "Gym", diet: "Diet",
};

/** Clock time to a day key: times before 8 AM belong to the next calendar morning. */
function at(day: string, hhmm: string, tz: string) {
  const [h] = hhmm.split(":").map(Number);
  return zonedToDate(h < 8 ? addDays(day, 1) : day, hhmm.slice(0, 5), tz);
}

const PRAYER_NAME: Record<Prayer, string> = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };

export type Risk = { row: AlertRow; deadline: Date; action: string; href: string };

/**
 * The deadline that decides today's streak for each category.
 * Salah: the end of the next prayer not yet logged. Others: the user's own cut-off times.
 */
export function riskFor(row: AlertRow, s: Settings, today: string, prayedToday: Set<string>, now = new Date()): Risk | null {
  if (row.today_met || row.current < 3) return null;
  const tz = s.timezone;
  if (row.category === "salah") {
    if (s.lat == null || s.lng == null) return null;
    const ends = prayerEndsForDay(today, s.lat, s.lng, s.prayer_method as Method, s.asr_school);
    const order: Prayer[] = ["dhuhr", "asr", "maghrib", "isha", "fajr"];
    const next = order.find((p) => !prayedToday.has(p) && ends[p] > now);
    if (!next) return null;
    return { row, deadline: ends[next], action: `Pray ${PRAYER_NAME[next]} on time to keep it.`, href: "/track/prayers" };
  }
  if (row.category === "gym") {
    if (new Date(`${today}T12:00:00Z`).getUTCDay() === 0) return null; // Sunday rest day
    return { row, deadline: at(today, s.gym_end, tz), action: "Check in at the gym to keep it.", href: "/track/gym" };
  }
  const bedtime = at(today, s.sleep_by, tz);
  if (row.category === "sleep") return { row, deadline: bedtime, action: "Be asleep by then to keep it.", href: "/track/sleep" };
  if (row.category === "deep_work") return { row, deadline: bedtime, action: "Finish today's deep work target before bed.", href: "/track/deep-work" };
  return { row, deadline: bedtime, action: "Log meals that hit your calorie goal.", href: "/track/diet" };
}

export function soonestRisk(rows: AlertRow[], s: Settings, today: string, prayed: Set<string>, now = new Date()) {
  return rows
    .map((r) => riskFor(r, s, today, prayed, now))
    .filter((r): r is Risk => !!r && r.deadline > now)
    .sort((a, b) => a.deadline.getTime() - b.deadline.getTime())[0] ?? null;
}

/** Bad-streak copy: the count, and the smallest step that breaks it. */
export function badCopy(row: AlertRow) {
  const n = row.bad;
  switch (row.category) {
    case "gym": return { title: `${n} gym days skipped`, fix: "Just 30 minutes tonight breaks it.", cta: "Check in", href: "/track/gym" };
    case "salah": return { title: `${n} days with a missed prayer`, fix: "All 5 on time today breaks it.", cta: "Prayers", href: "/track/prayers" };
    case "diet": return { title: `${n} days off your calorie goal`, fix: "One on-target day ends it.", cta: "Log food", href: "/track/diet" };
    case "deep_work": return { title: `${n} days under your deep work target`, fix: "One focused session tonight starts the turnaround.", cta: "Start", href: "/track/deep-work" };
    default: return { title: `${n} late nights in a row`, fix: "Lights out on time tonight breaks it.", cta: "Sleep", href: "/track/sleep" };
  }
}

export function fmtLeft(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

export { PRAYERS };
