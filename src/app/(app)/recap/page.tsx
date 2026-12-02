"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Card, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { addDays, monthRange, prettyDay, weekRange, weekday } from "@/lib/day";
import type { DailyScore } from "@/lib/types";

type Period = "week" | "month";
type Data = {
  scores: (DailyScore & { bonus_pts: number })[];
  prayers: { day: string; status: string }[];
  deep: { day: string; minutes: number; source: string; ended_at: string | null }[];
  sleep: { day: string; bed_at: string; wake_at: string }[];
  weight: { day: string; kg: number }[];
  rank: { rank: number; of: number } | null;
};

const INK = "#818cf8"; // one hue for every chart on this page (magnitude, not identity)

export default function RecapPage() {
  return <Suspense><Recap /></Suspense>;
}

function rangeFor(period: Period, start: string): [string, string] {
  return period === "week" ? weekRange(start) : monthRange(start);
}
function shift(period: Period, start: string, n: number) {
  if (period === "week") return addDays(weekRange(start)[0], 7 * n);
  const [y, m] = start.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function Recap() {
  const { user, today, settings } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const period = (params.get("period") === "month" ? "month" : "week") as Period;
  const start = params.get("start") ?? (period === "week" ? addDays(weekRange(today)[0], -7) : shift("month", monthRange(today)[0], -1));
  const [from, to] = rangeFor(period, start);
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    setData(null);
    (async () => {
      const sb = supabase();
      const r = (q: PromiseLike<{ data: unknown }>) => q.then((x) => (x.data ?? []) as never);
      const [scores, prayers, deep, sleep, weight, lb] = await Promise.all([
        r(sb.from("daily_scores").select("*").eq("user_id", user.id).gte("day", from).lte("day", to)),
        r(sb.from("prayer_logs").select("day,status").gte("day", from).lte("day", to)),
        r(sb.from("deep_work_sessions").select("day,minutes,source,ended_at").gte("day", from).lte("day", to)),
        r(sb.from("sleep_logs").select("day,bed_at,wake_at").gte("day", from).lte("day", to)),
        r(sb.from("weight_logs").select("day,kg").gte("day", from).lte("day", to).order("day")),
        r(sb.rpc("leaderboard", { p_from: from, p_to: to })),
      ]);
      const list = lb as { user_id: string }[];
      const i = list.findIndex((x) => x.user_id === user.id);
      setData({ scores, prayers, deep, sleep, weight, rank: i < 0 ? null : { rank: i + 1, of: list.length } });
    })();
  }, [user.id, from, to]);

  const go = (p: Period, s: string) => router.replace(`/recap?period=${p}&start=${s}`);
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const unfinished = addDays(to, 1) >= today;

  return (
    <div className="space-y-4">
      <PageTitle title="Recap" back="/" />
      <div className="flex gap-2">
        {(["week", "month"] as const).map((p) => (
          <button key={p} onClick={() => go(p, p === "week" ? addDays(weekRange(today)[0], -7) : shift("month", monthRange(today)[0], -1))}
            className={`flex-1 rounded-xl py-2 text-sm ${period === p ? "bg-gradient-to-b from-[#8b91ff] to-[#6a63f5] text-white shadow-[0_4px_14px_-4px_rgba(124,131,255,0.6)]" : "bg-white/[0.06] text-zinc-300"}`}>
            {p === "week" ? "Weekly" : "Monthly"}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <button className="px-2 text-2xl text-zinc-400" aria-label="Previous" onClick={() => go(period, shift(period, from, -1))}>‹</button>
        <div className="text-center">
          <p className="font-semibold">
            {period === "week" ? `${prettyDay(from)} to ${prettyDay(to)}`
              : new Date(`${from}T00:00:00Z`).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" })}
          </p>
          <p className="text-xs text-zinc-500">{unfinished ? "In progress · late logs can still change it" : "Private · only you see this"}</p>
        </div>
        <button className="px-2 text-2xl text-zinc-400 disabled:opacity-20" aria-label="Next" disabled={from >= weekRange(today)[0] && period === "week" || period === "month" && to >= today}
          onClick={() => go(period, shift(period, from, 1))}>›</button>
      </div>
      {!data ? <p className="text-zinc-500">Loading…</p> : <Body data={data} days={days} target={settings.deep_work_target_min} tz={settings.timezone} sleepBy={settings.sleep_by} />}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-zinc-500">{sub}</p>}
    </Card>
  );
}

function Body({ data, days, target, tz, sleepBy }: { data: Data; days: string[]; target: number; tz: string; sleepBy: string }) {
  const byDay = new Map(data.scores.map((s) => [s.day, s]));
  const total = data.scores.reduce((a, s) => a + s.total, 0);
  const best = [...data.scores].sort((a, b) => b.total - a.total)[0];
  const perfect = data.scores.filter((s) => s.perfect).length;
  const onTime = data.prayers.filter((p) => ["on_time", "jamaat", "excused"].includes(p.status)).length;
  const jamaat = data.prayers.filter((p) => p.status === "jamaat").length;
  const dwBy = new Map<string, number>();
  for (const d of data.deep) if (d.source === "manual" || d.ended_at) dwBy.set(d.day, (dwBy.get(d.day) ?? 0) + d.minutes);
  const dwTotal = [...dwBy.values()].reduce((a, b) => a + b, 0);
  const gymDays = data.scores.filter((s) => s.gym_pts > 0).length;
  const dietDays = data.scores.filter((s) => s.diet_pts >= 25).length;

  if (!data.scores.length && !data.prayers.length) return <Card className="text-sm text-zinc-400">Nothing logged in this period.</Card>;

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Tile label="Points" value={total.toLocaleString()} sub={data.rank ? `#${data.rank.rank} of ${data.rank.of} in the team` : undefined} />
        <Tile label="Best day" value={best ? best.total.toLocaleString() : "–"} sub={best ? prettyDay(best.day) : undefined} />
        <Tile label="Perfect Days" value={String(perfect)} sub={`of ${days.length}`} />
        <Tile label="Prayers on time" value={`${onTime}/${days.length * 5}`} sub={jamaat ? `${jamaat} in jamaat` : undefined} />
        <Tile label="Deep work" value={`${(dwTotal / 60).toFixed(1)} h`} sub={(() => { const n = [...dwBy.values()].filter((m) => m >= target).length; return `${n} day${n === 1 ? "" : "s"} on target`; })()} />
        <Tile label="Gym · Diet" value={`${gymDays} · ${dietDays}`} sub="check-ins · days on target" />
      </div>
      <PointsChart days={days} byDay={byDay} />
      <DeepHeatmap days={days} byDay={dwBy} target={target} />
      <SleepChart days={days} sleep={data.sleep} tz={tz} sleepBy={sleepBy} />
      <WeightChart weight={data.weight} />
      <p className="text-center text-xs text-zinc-500"><Link href="/achievements" className="text-[#9aa0ff]">See your streaks and medals ›</Link></p>
    </>
  );
}

const W = 340;

function PointsChart({ days, byDay }: { days: string[]; byDay: Map<string, DailyScore> }) {
  const H = 120, pad = 14;
  const max = Math.max(1, ...days.map((d) => byDay.get(d)?.total ?? 0));
  const bw = (W - 8) / days.length;
  return (
    <Card>
      <p className="mb-2 text-sm font-semibold">Points per day <span className="font-normal text-zinc-500">· ★ Perfect Day</span></p>
      <svg viewBox={`0 0 ${W} ${H + pad + 16}`} className="w-full" role="img" aria-label="Points per day">
        <line x1="0" x2={W} y1={H + pad} y2={H + pad} stroke="#3f3f46" strokeWidth="1" />
        {days.map((d, i) => {
          const s = byDay.get(d);
          const v = s?.total ?? 0;
          const h = (v / max) * H;
          const x = 4 + i * bw + 1;
          return (
            <g key={d}>
              <title>{`${prettyDay(d)}: ${v} pts${s?.perfect ? " (Perfect Day)" : ""}`}</title>
              <rect x={x - 1} y={0} width={bw} height={H + pad} fill="transparent" />
              {v > 0 && <rect x={x} y={H + pad - h} width={Math.max(2, bw - 2)} height={h} rx={Math.min(4, (bw - 2) / 2)} fill={INK} />}
              {s?.perfect && <text x={x + (bw - 2) / 2} y={H + pad - h - 3} textAnchor="middle" fontSize="9" fill="#fbbf24">★</text>}
              {(days.length <= 7 || i % 7 === 0) && (
                <text x={x + (bw - 2) / 2} y={H + pad + 12} textAnchor="middle" fontSize="9" fill="#a1a1aa">
                  {days.length <= 7 ? "MTWTFSS"[(weekday(d) + 6) % 7] : Number(d.slice(8))}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Card>
  );
}

function DeepHeatmap({ days, byDay, target }: { days: string[]; byDay: Map<string, number>; target: number }) {
  const steps = [0, target / 4, target / 2, target]; // minutes thresholds
  const level = (m: number) => (m <= 0 ? 0 : m < steps[1] ? 1 : m < steps[2] ? 2 : m < steps[3] ? 3 : 4);
  const alpha = [0, 0.25, 0.45, 0.7, 1];
  const lead = (weekday(days[0]) + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null), ...days];
  return (
    <Card>
      <p className="mb-2 text-sm font-semibold">Deep work</p>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-zinc-500">
        {"MTWTFSS".split("").map((c, i) => <span key={i}>{c}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const m = byDay.get(d) ?? 0;
          const l = level(m);
          return (
            <div key={d} title={`${prettyDay(d)}: ${(m / 60).toFixed(1)} h`}
              className="flex aspect-square items-center justify-center rounded-md text-[10px]"
              style={{ background: l ? `rgba(129,140,248,${alpha[l]})` : "#27272a", color: l >= 3 ? "#0b0b0f" : "#a1a1aa" }}>
              {Number(d.slice(8))}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-zinc-500">
        <span>0</span>
        {alpha.map((a, i) => <span key={i} className="h-3 w-3 rounded-sm" style={{ background: i ? `rgba(129,140,248,${a})` : "#27272a" }} />)}
        <span>{target / 60}h+</span>
      </div>
    </Card>
  );
}

function localMinutes(iso: string, tz: string) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const h = Number(p.find((x) => x.type === "hour")!.value), m = Number(p.find((x) => x.type === "minute")!.value);
  return h * 60 + m;
}
const hhmm = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

function SleepChart({ days, sleep, tz, sleepBy }: { days: string[]; sleep: Data["sleep"]; tz: string; sleepBy: string }) {
  // Time axis from 8 PM to 12 PM next day (16 hours).
  const AX0 = 20 * 60, SPAN = 16 * 60;
  const pos = (min: number) => ((min - AX0 + 1440) % 1440) / SPAN;
  const byDay = new Map(sleep.map((s) => [s.day, s]));
  const rowH = days.length > 7 ? 8 : 16, gap = days.length > 7 ? 3 : 6, left = 30;
  const H = days.length * (rowH + gap);
  const [sh, sm] = sleepBy.split(":").map(Number);
  const deadline = pos(sh * 60 + sm);
  const beds = sleep.map((s) => (localMinutes(s.bed_at, tz) - AX0 + 1440) % 1440);
  const hours = sleep.map((s) => (new Date(s.wake_at).getTime() - new Date(s.bed_at).getTime()) / 3600_000);
  const avgBed = beds.length ? beds.reduce((a, b) => a + b, 0) / beds.length + AX0 : null;
  const avgH = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null;
  const onTime = beds.filter((b) => b / SPAN <= deadline).length;
  return (
    <Card>
      <p className="text-sm font-semibold">Sleep</p>
      <p className="mb-2 text-xs text-zinc-400">
        {sleep.length ? `Avg bedtime ${hhmm(avgBed!)} · avg ${avgH!.toFixed(1)} h · on time ${onTime}/${sleep.length} nights` : "No sleep logged"}
      </p>
      {sleep.length > 0 && (
        <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" role="img" aria-label="Bedtime and wake time per night">
          {[0, 4, 8, 12, 16].map((h) => (
            <g key={h}>
              <line x1={left + (h / 16) * (W - left)} x2={left + (h / 16) * (W - left)} y1={0} y2={H} stroke="#27272a" />
              <text x={left + (h / 16) * (W - left)} y={H + 12} fontSize="9" textAnchor={h === 16 ? "end" : "middle"} fill="#71717a">{hhmm(AX0 + h * 60).replace(":00", "")}</text>
            </g>
          ))}
          <line x1={left + deadline * (W - left)} x2={left + deadline * (W - left)} y1={0} y2={H} stroke="#fbbf24" strokeDasharray="3 3" />
          {days.map((d, i) => {
            const s = byDay.get(d);
            const y = i * (rowH + gap);
            return (
              <g key={d}>
                {(days.length <= 7 || i % 7 === 0) && <text x={0} y={y + rowH - 1} fontSize="9" fill="#a1a1aa">{days.length <= 7 ? prettyDay(d).slice(0, 3) : d.slice(8)}</text>}
                {s && (() => {
                  const a = Math.max(0, pos(localMinutes(s.bed_at, tz)));
                  const b = Math.min(1, a + (new Date(s.wake_at).getTime() - new Date(s.bed_at).getTime()) / 60000 / SPAN);
                  return (
                    <rect x={left + a * (W - left)} y={y} width={Math.max(2, (b - a) * (W - left))} height={rowH} rx={Math.min(4, rowH / 2)} fill={INK}>
                      <title>{`${prettyDay(d)}: ${hhmm(localMinutes(s.bed_at, tz))} to ${hhmm(localMinutes(s.wake_at, tz))}`}</title>
                    </rect>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      )}
      <p className="mt-1 text-[10px] text-zinc-500">Dashed line: your asleep-by target.</p>
    </Card>
  );
}

function WeightChart({ weight }: { weight: Data["weight"] }) {
  if (weight.length < 2) {
    return <Card><p className="text-sm font-semibold">Weight</p><p className="text-xs text-zinc-400">{weight.length ? `${weight[0].kg} kg logged once` : "Not logged"}. Log at least twice to see a trend.</p></Card>;
  }
  const H = 100, padX = 30, padY = 12;
  const kgs = weight.map((w) => Number(w.kg));
  const lo = Math.min(...kgs) - 0.5, hi = Math.max(...kgs) + 0.5;
  const t0 = new Date(weight[0].day).getTime(), t1 = new Date(weight[weight.length - 1].day).getTime();
  const x = (d: string) => padX + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - padX - 8);
  const y = (kg: number) => padY + (1 - (kg - lo) / (hi - lo)) * H;
  const diff = kgs[kgs.length - 1] - kgs[0];
  return (
    <Card>
      <p className="text-sm font-semibold">Weight <span className="font-normal text-zinc-500">· private</span></p>
      <p className="mb-2 text-xs text-zinc-400">{kgs[0]} → {kgs[kgs.length - 1]} kg ({diff > 0 ? "+" : ""}{diff.toFixed(1)} kg)</p>
      <svg viewBox={`0 0 ${W} ${H + padY * 2}`} className="w-full" role="img" aria-label="Weight trend">
        {[hi - 0.5, lo + 0.5].map((v) => (
          <g key={v}>
            <line x1={padX} x2={W} y1={y(v)} y2={y(v)} stroke="#27272a" />
            <text x={0} y={y(v) + 3} fontSize="9" fill="#71717a">{v.toFixed(1)}</text>
          </g>
        ))}
        <polyline fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" points={weight.map((w) => `${x(w.day)},${y(Number(w.kg))}`).join(" ")} />
        {weight.map((w) => (
          <circle key={w.day} cx={x(w.day)} cy={y(Number(w.kg))} r="4" fill={INK} stroke="#18181b" strokeWidth="2">
            <title>{`${prettyDay(w.day)}: ${w.kg} kg`}</title>
          </circle>
        ))}
      </svg>
    </Card>
  );
}
