"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { QUEST_BONUS_PTS, QUEST_GEMS, type Quest } from "@/lib/rewards";

const TIER = {
  easy:   { label: "Easy",   cls: "bg-emerald-400/15 text-emerald-300" },
  medium: { label: "Medium", cls: "bg-sky-400/15 text-sky-300" },
  hard:   { label: "Hard",   cls: "bg-fuchsia-400/15 text-fuchsia-300" },
};

/** Three quests a day, checked against the logs. 10 gems each, +15 points for all three. */
export function QuestsCard({ refreshKey }: { refreshKey?: unknown }) {
  const [qs, setQs] = useState<Quest[] | null>(null);
  useEffect(() => {
    supabase().rpc("my_quests").then(({ data }: { data: Quest[] | null }) => setQs(data ?? []));
  }, [refreshKey]);
  if (!qs?.length) return null;
  const done = qs.filter((q) => q.done).length;

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold">Daily quests</p>
        <p className={`text-xs font-semibold ${done === qs.length ? "text-amber-300" : "text-zinc-400"}`}>
          {done === qs.length ? `All done · +${QUEST_BONUS_PTS} pts ✓` : `${done}/${qs.length} · all 3 = +${QUEST_BONUS_PTS} pts`}
        </p>
      </div>
      <div className="space-y-2.5">
        {qs.map((q) => (
          <Link key={q.slot} href={q.href} className="block active:scale-[0.99] transition">
            <div className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 ${q.done ? "bg-emerald-400/[0.07] ring-emerald-400/25" : "bg-white/[0.04] ring-white/[0.06]"}`}>
              <span className="text-xl">{q.icon}</span>
              <div className="min-w-0 flex-1">
                <span className={`rounded-full px-1.5 py-px text-[10px] font-bold uppercase tracking-wide ${TIER[q.tier].cls}`}>{TIER[q.tier].label}</span>
                <p className={`mt-0.5 text-sm font-medium leading-snug ${q.done ? "text-emerald-100 line-through decoration-emerald-400/50" : ""}`}>{q.title}</p>
                {!q.done && q.goal > 1 && (
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#7c83ff] to-[#c58bff]" style={{ width: `${Math.min(100, (q.progress / q.goal) * 100)}%` }} />
                  </div>
                )}
              </div>
              <span className={`shrink-0 text-xs font-bold tabular-nums ${q.done ? "text-emerald-300" : "text-zinc-400"}`}>
                {q.done ? "✓" : q.goal > 1 ? `${q.progress}/${q.goal}` : ""} <span className="text-sky-300">💎{QUEST_GEMS}</span>
              </span>
            </div>
          </Link>
        ))}
      </div>
    </Card>
  );
}
