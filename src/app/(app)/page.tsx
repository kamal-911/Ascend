"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Avatar, Card } from "@/components/ui";
import { StreaksCard } from "@/components/StreaksCard";
import { QuoteCard } from "@/components/QuoteCard";
import { InboxBell } from "@/components/InboxBell";
import { PushPrompt } from "@/components/PushPrompt";
import { supabase } from "@/lib/supabase/client";
import { useMyScore } from "@/lib/useScores";
import { levelProgress } from "@/lib/levels";
import { prettyDay, weekday } from "@/lib/day";

type Status = { prayers: number; deepMin: number; sleepOnTime: boolean | null; gym: boolean; meals: number; kcal: number; weight: boolean };

export default function Today() {
  const { user, profile, settings, today } = useApp();
  const { score, xp } = useMyScore(user.id, today);
  const [st, setSt] = useState<Status | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [pr, dw, sl, gy, ml, wt] = await Promise.all([
        sb.from("prayer_logs").select("status").eq("day", today),
        sb.from("deep_work_sessions").select("minutes,source,ended_at").eq("day", today),
        sb.from("sleep_logs").select("*").eq("day", today).maybeSingle(),
        sb.from("gym_checkins").select("day").eq("day", today).maybeSingle(),
        sb.from("meal_logs").select("meal,kcal").eq("day", today),
        sb.from("weight_logs").select("day").eq("day", today).maybeSingle(),
      ]);
      setSt({
        prayers: (pr.data ?? []).filter((p: { status: string }) => ["on_time", "jamaat", "excused"].includes(p.status)).length,
        deepMin: (dw.data ?? []).filter((d: { source: string; ended_at: string | null }) => d.source === "manual" || d.ended_at)
          .reduce((a: number, d: { minutes: number }) => a + d.minutes, 0),
        sleepOnTime: sl.data ? (score?.sleep_pts ?? 0) >= 20 : null,
        gym: !!gy.data,
        meals: new Set((ml.data ?? []).map((m: { meal: string }) => m.meal)).size,
        kcal: Math.round((ml.data ?? []).reduce((a: number, m: { kcal: number }) => a + Number(m.kcal), 0)),
        weight: !!wt.data,
      });
    })();
  }, [today, score?.sleep_pts]);

  const lp = levelProgress(xp);
  const target = settings.deep_work_target_min;
  const restDay = weekday(today) === 0;
  const perfectItems = st ? [
    { label: "5 prayers", ok: st.prayers === 5 },
    { label: "Gym", ok: st.gym || restDay, note: restDay ? "rest day" : undefined },
    { label: "Asleep on time", ok: st.sleepOnTime === true },
    { label: `${target / 60}h deep work`, ok: st.deepMin >= target },
  ] : [];

  const tiles = st ? [
    { href: "/track/prayers", name: "Prayers", value: `${st.prayers}/5`, done: st.prayers === 5 },
    { href: "/track/deep-work", name: "Deep work", value: `${(st.deepMin / 60).toFixed(1)}h / ${target / 60}h`, done: st.deepMin >= target },
    { href: "/track/sleep", name: "Sleep", value: st.sleepOnTime === null ? "Not logged" : st.sleepOnTime ? "On time" : "Logged", done: st.sleepOnTime === true },
    { href: "/track/gym", name: "Gym", value: st.gym ? "Checked in" : restDay ? "Rest day" : "Not yet", done: st.gym },
    { href: "/track/diet", name: "Diet", value: `${st.kcal}${settings.calorie_target ? ` / ${settings.calorie_target}` : ""} kcal`, done: (score?.diet_pts ?? 0) >= 25 },
    { href: "/track/weight", name: "Weight", value: st.weight ? "Logged" : "Not logged", done: st.weight },
  ] : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar url={profile.avatar_url} name={profile.username ?? "?"} size={48} />
        <div className="flex-1">
          <p className="text-sm text-zinc-400">{prettyDay(today)}</p>
          <h1 className="text-xl font-bold">Hi, {profile.display_name ?? profile.username}</h1>
        </div>
        <InboxBell />
        <Link href="/settings" className="ml-3 text-sm text-zinc-400">Settings</Link>
      </div>

      <PushPrompt />
      <QuoteCard />

      <Card>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-zinc-400">Today</p>
            <p className="text-4xl font-bold">{score?.total ?? 0}<span className="ml-1 text-base text-zinc-400">pts</span></p>
          </div>
          {score?.perfect && <span className="rounded-full bg-amber-400/20 px-3 py-1 text-sm font-semibold text-amber-300">Perfect Day ×2</span>}
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Level {lp.level} · {lp.title}</span><span>{xp.toLocaleString()} XP</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-zinc-800">
            <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.round(lp.pct * 100)}%` }} />
          </div>
          {lp.level < 50 && <p className="mt-1 text-right text-xs text-zinc-500">{(lp.to - xp).toLocaleString()} XP to level {lp.level + 1}</p>}
        </div>
      </Card>

      <StreaksCard refreshKey={score?.total} />

      <Card>
        <p className="mb-2 text-sm font-semibold">Perfect Day progress</p>
        <div className="grid grid-cols-2 gap-2">
          {perfectItems.map((i) => (
            <div key={i.label} className={`rounded-xl px-3 py-2 text-sm ${i.ok ? "bg-emerald-500/15 text-emerald-300" : "bg-zinc-800 text-zinc-400"}`}>
              {i.ok ? "✓" : "○"} {i.label}{i.note ? ` (${i.note})` : ""}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href}>
            <Card className={`h-full transition hover:ring-indigo-500/50 ${t.done ? "ring-emerald-500/30" : ""}`}>
              <p className="text-xs text-zinc-400">{t.name}</p>
              <p className={`mt-1 font-semibold ${t.done ? "text-emerald-300" : ""}`}>{t.value}</p>
            </Card>
          </Link>
        ))}
        <Link href="/recap" className="col-span-2">
          <Card className="text-sm text-zinc-300">📊 Weekly and monthly recaps ›</Card>
        </Link>
        <Link href="/track/hobbies" className="col-span-2">
          <Card className="text-sm text-zinc-300">Hobbies (private, no points) ›</Card>
        </Link>
      </div>
    </div>
  );
}
