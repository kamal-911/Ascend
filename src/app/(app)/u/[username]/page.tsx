"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Avatar, Card } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { monthRange, weekRange } from "@/lib/day";
import { levelProgress } from "@/lib/levels";
import type { Profile } from "@/lib/types";

type Row = { user_id: string; total: number; xp: number };

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, today } = useApp();
  const [p, setP] = useState<Profile | null | undefined>(undefined);
  const [week, setWeek] = useState<{ pts: number; rank: number; of: number } | null>(null);
  const [month, setMonth] = useState<{ pts: number; rank: number; of: number } | null>(null);
  const [xp, setXp] = useState(0);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data } = await sb.from("profiles").select("*").eq("username", username).maybeSingle();
      setP(data);
      if (!data) return;
      const rank = async ([from, to]: [string, string]) => {
        const { data: rows } = await sb.rpc("leaderboard", { p_from: from, p_to: to });
        const list = (rows ?? []) as Row[];
        const i = list.findIndex((r) => r.user_id === data.id);
        if (i >= 0) setXp(list[i].xp);
        return i < 0 ? null : { pts: list[i].total, rank: i + 1, of: list.length };
      };
      setWeek(await rank(weekRange(today)));
      setMonth(await rank(monthRange(today)));
    })();
  }, [username, today]);

  if (p === undefined) return <p className="text-zinc-500">Loading…</p>;
  if (!p) return <p>No one with that username.</p>;
  const lp = levelProgress(xp);

  return (
    <div className="space-y-4">
      <Card className="text-center">
        <div className="flex justify-center"><Avatar url={p.avatar_url} name={p.username ?? "?"} size={96} /></div>
        <h1 className="mt-3 text-2xl font-bold">{p.display_name ?? p.username}</h1>
        <p className="text-sm text-zinc-400">@{p.username} · {p.gender === "female" ? "Female" : p.gender === "male" ? "Male" : ""}</p>
        <p className="mt-2 inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-sm text-indigo-200">Level {lp.level} · {lp.title}</p>
        {p.bio && <p className="mt-3 text-zinc-300">{p.bio}</p>}
        {p.id === user.id && <Link href="/settings" className="mt-3 block text-sm text-indigo-400">Edit profile</Link>}
      </Card>
      <div className="grid grid-cols-3 gap-3 text-center">
        <Card><p className="text-xs text-zinc-400">Total XP</p><p className="text-lg font-bold">{xp.toLocaleString()}</p></Card>
        <Card><p className="text-xs text-zinc-400">This week</p><p className="text-lg font-bold">{week ? `#${week.rank}` : "–"}</p><p className="text-xs text-zinc-500">{week?.pts ?? 0} pts</p></Card>
        <Card><p className="text-xs text-zinc-400">This season</p><p className="text-lg font-bold">{month ? `#${month.rank}` : "–"}</p><p className="text-xs text-zinc-500">{month?.pts ?? 0} pts</p></Card>
      </div>
      <Card>
        <p className="font-semibold">Medals</p>
        <p className="mt-1 text-sm text-zinc-500">Streaks and medals arrive in the next update.</p>
      </Card>
    </div>
  );
}
