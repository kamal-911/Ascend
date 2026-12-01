"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Card } from "@/components/ui";
import { FramedAvatar, nameClass } from "@/components/Flair";
import { medalTitle } from "@/lib/medals";
import { supabase } from "@/lib/supabase/client";
import { addDays, monthRange, prettyDay, weekRange } from "@/lib/day";
import { levelFromXp, titleFor } from "@/lib/levels";

type Row = {
  user_id: string; username: string; display_name: string | null; avatar_url: string | null;
  prayer: number; deep_work: number; sleep: number; gym: number; diet: number; weight: number;
  perfect_days: number; total: number; xp: number;
  accent: string | null; show_frame: boolean; custom_title_key: string | null; custom_title_tier: number | null;
};

const PERIODS = ["week", "month", "all"] as const;
const CATS = [
  ["total", "Overall"], ["prayer", "Salah"], ["deep_work", "Deep work"], ["sleep", "Sleep"], ["gym", "Gym"], ["diet", "Diet"],
] as const;

export default function Leaderboard() {
  const { user, today } = useApp();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("week");
  const [cat, setCat] = useState<(typeof CATS)[number][0]>("total");
  const [rows, setRows] = useState<Row[]>([]);

  const [from, to] = period === "week" ? weekRange(today) : period === "month" ? monthRange(today) : ["2000-01-01", "2999-12-31"];

  useEffect(() => {
    supabase().rpc("leaderboard", { p_from: from, p_to: to }).then(({ data }: { data: Row[] | null }) => setRows(data ?? []));
  }, [from, to]);

  const sorted = [...rows].sort((a, b) => (b[cat] as number) - (a[cat] as number));
  // Results are final once the last day of the period can no longer be edited.
  const provisional = period !== "all" && addDays(to, 1) >= today;

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Leaderboard</h1>
      <div className="mb-3 flex gap-2">
        {PERIODS.map((p) => (
          <button key={p} onClick={() => setPeriod(p)}
            className={`flex-1 rounded-xl py-2 text-sm ${period === p ? "bg-indigo-500 text-white" : "bg-zinc-800 text-zinc-300"}`}>
            {p === "week" ? "This week" : p === "month" ? "This season" : "All time"}
          </button>
        ))}
      </div>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {CATS.map(([k, label]) => (
          <button key={k} onClick={() => setCat(k)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${cat === k ? "bg-white text-black" : "bg-zinc-800 text-zinc-300"}`}>
            {label}
          </button>
        ))}
      </div>
      {period !== "all" && (
        <p className="mb-3 text-xs text-zinc-500">
          {prettyDay(from)} to {prettyDay(to)}{provisional ? " · provisional until late logging closes" : " · final"}
        </p>
      )}
      <div className="space-y-2">
        {sorted.map((r, i) => {
          const lvl = levelFromXp(r.xp);
          return (
            <Link key={r.user_id} href={`/u/${r.username}`}>
              <Card className={`flex items-center gap-3 ${r.user_id === user.id ? "ring-indigo-500/60" : ""}`}>
                <span className={`w-6 text-center font-bold ${i === 0 ? "text-amber-300" : i === 1 ? "text-zinc-300" : i === 2 ? "text-orange-400" : "text-zinc-500"}`}>{i + 1}</span>
                <FramedAvatar url={r.avatar_url} name={r.username} accent={r.accent} frame={r.show_frame} />
                <div className="flex-1">
                  <p className={`font-semibold ${nameClass(lvl)}`}>{r.display_name ?? r.username}</p>
                  <p className="text-xs text-zinc-400">Lv {lvl} · {medalTitle(r.custom_title_key, r.custom_title_tier) ?? titleFor(lvl)}{r.perfect_days ? ` · ${r.perfect_days} perfect` : ""}</p>
                </div>
                <span className="font-bold tabular-nums">{(period === "all" && cat === "total" ? r.xp : (r[cat] as number)).toLocaleString()}</span>
              </Card>
            </Link>
          );
        })}
        {!sorted.length && <p className="text-sm text-zinc-500">No one here yet.</p>}
      </div>
    </div>
  );
}
