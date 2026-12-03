"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { LeagueEmblem } from "@/components/LeagueEmblem";
import { supabase } from "@/lib/supabase/client";
import { LEAGUES, LEAGUE_STYLE, type LeagueStatus } from "@/lib/leagues";
import { weekday } from "@/lib/day";

/** This week's league: points so far against the drop line and the move-up line. */
export function LeagueCard({ today, refreshKey }: { today: string; refreshKey?: unknown }) {
  const [st, setSt] = useState<LeagueStatus | null>(null);
  useEffect(() => {
    supabase().rpc("league_status").then(({ data }: { data: LeagueStatus[] | null }) => setSt(data?.[0] ?? null));
  }, [refreshKey]);
  if (!st) return null;

  const style = LEAGUE_STYLE[st.league];
  const next = LEAGUES[LEAGUES.indexOf(st.league) + 1];
  const top = Math.max(st.up ?? 0, st.stay ?? 0, st.week_pts) * 1.15 || 100;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / top) * 100))}%`;
  const daysLeft = (() => { const d = weekday(today); return d === 0 ? 1 : 8 - d; })();

  let status: { text: string; tone: string };
  if (st.up != null && st.week_pts >= st.up) status = { text: `Moving up to ${LEAGUE_STYLE[next].name} 🎉`, tone: "text-emerald-300" };
  else if (st.stay != null && st.week_pts < st.stay) status = { text: `${st.stay - st.week_pts} pts to stay in ${style.name}`, tone: "text-red-300" };
  else if (st.up != null) status = { text: `${st.up - st.week_pts} pts to reach ${LEAGUE_STYLE[next].name}`, tone: "text-zinc-200" };
  else status = { text: "Top league. Stay above the line.", tone: "text-zinc-200" };

  return (
    <Link href="/leaderboard?tab=league">
      <Card className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-25 blur-2xl" style={{ background: style.a }} />
        <div className="flex items-center gap-3">
          <LeagueEmblem league={st.league} size={54} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">This week · {daysLeft} day{daysLeft === 1 ? "" : "s"} left</p>
            <p className="text-lg font-bold" style={{ color: style.ink }}>{style.name} League</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tabular-nums display">{st.week_pts}</p>
            <p className="text-[11px] text-zinc-500">pts</p>
          </div>
        </div>

        <div className="relative mt-4 h-3 rounded-full bg-white/[0.07]">
          {st.stay != null && <div className="absolute inset-y-0 left-0 rounded-l-full bg-red-500/20" style={{ width: pct(st.stay) }} />}
          <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-1000"
            style={{ width: pct(st.week_pts), background: `linear-gradient(90deg, ${style.b}, ${style.a})`, boxShadow: `0 0 12px ${style.a}88` }} />
          {st.stay != null && <Mark at={pct(st.stay)} color="#f87171" />}
          {st.up != null && <Mark at={pct(st.up)} color="#34d399" />}
        </div>
        <div className="relative mt-1.5 h-4 text-[10px] font-semibold tabular-nums">
          {st.stay != null && <span className="absolute -translate-x-1/2 text-red-300" style={{ left: pct(st.stay) }}>▼ {st.stay}</span>}
          {st.up != null && <span className="absolute -translate-x-1/2 text-emerald-300" style={{ left: pct(st.up) }}>▲ {st.up}</span>}
        </div>

        <p className={`mt-2 text-sm font-semibold ${status.tone}`}>{status.text}</p>
        <p className="mt-0.5 text-[11px] text-zinc-500">Week ends Monday 8 AM. Only habit points count.</p>
      </Card>
    </Link>
  );
}

function Mark({ at, color }: { at: string; color: string }) {
  return <span className="absolute -top-1 bottom-[-4px] w-[2px] -translate-x-1/2 rounded" style={{ left: at, background: color }} />;
}
