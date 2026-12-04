"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { supabase } from "@/lib/supabase/client";
import { LABEL, badCopy, fmtLeft, soonestRisk, type AlertRow } from "@/lib/alerts";

/** Top-of-Today alerts: a live countdown for a streak at risk, and big red cards for bad streaks. */
export function StreakAlerts({ refreshKey }: { refreshKey?: unknown }) {
  const { settings, today } = useApp();
  const [rows, setRows] = useState<AlertRow[] | null>(null);
  const [prayed, setPrayed] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const sb = supabase();
    Promise.all([
      sb.rpc("streak_alerts"),
      sb.from("prayer_logs").select("prayer").eq("day", today),
    ]).then(([a, p]) => {
      setRows((a.data ?? []) as AlertRow[]);
      setPrayed(new Set((p.data ?? []).map((r: { prayer: string }) => r.prayer)));
    });
  }, [today, refreshKey]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!rows) return null;
  const risk = soonestRisk(rows, settings, today, prayed, now);
  const bad = rows.filter((r) => r.bad >= 2 && !r.today_met).sort((a, b) => b.bad - a.bad);
  if (!risk && !bad.length) return null;

  return (
    <div className="space-y-3">
      {risk && (() => {
        const left = risk.deadline.getTime() - now.getTime();
        const urgent = left < 3600_000;
        return (
          <Link href={risk.href} className="block active:scale-[0.99] transition">
            <div className={`relative overflow-hidden rounded-3xl p-4 ring-1 ${urgent
              ? "bg-gradient-to-br from-red-500/30 via-orange-500/15 to-transparent ring-red-400/40"
              : "bg-gradient-to-br from-amber-400/25 via-orange-500/10 to-transparent ring-amber-300/30"}`}>
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-amber-200">🔥 Streak at risk</p>
                <p className="text-[11px] font-semibold text-zinc-300">{risk.row.current}-day {LABEL[risk.row.category]}</p>
              </div>
              <p className={`mt-1 font-mono text-[40px] font-bold leading-none tabular-nums ${urgent ? "text-red-200 animate-pulse" : "text-white"}`}>{fmtLeft(left)}</p>
              <p className="mt-2 text-sm text-zinc-200">left to save your <b>{risk.row.current}-day {LABEL[risk.row.category]}</b> streak. {risk.action}</p>
            </div>
          </Link>
        );
      })()}

      {bad.map((r) => {
        const c = badCopy(r);
        return (
          <div key={r.category} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-red-600/35 via-red-500/15 to-[#1a0a0d] p-4 ring-1 ring-red-400/40">
            <span aria-hidden className="pointer-events-none absolute -right-3 -top-6 select-none text-[120px] font-black leading-none text-red-400/10">{r.bad}</span>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-red-300">⚠ Bad streak · {LABEL[r.category]}</p>
            <div className="mt-1 flex items-end gap-2">
              <p className="text-[52px] font-black leading-none tabular-nums text-red-100">{r.bad}</p>
              <p className="pb-1.5 text-base font-semibold text-red-100">{c.title.replace(/^\d+\s/, "")}</p>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <p className="flex-1 text-[15px] font-semibold text-white">{c.fix}</p>
              <Link href={c.href} className="shrink-0 rounded-2xl bg-white px-4 py-2 text-sm font-bold text-red-700 active:scale-95">{c.cta}</Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
