"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Button, Card, ErrorText, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { formatTime, prettyDay, weekday } from "@/lib/day";
import type { Gym } from "@/lib/types";

export default function GymPage() {
  const { settings, today } = useApp();
  const [gym, setGym] = useState<Gym | null>(null);
  const [checkins, setCheckins] = useState<{ day: string; checked_at: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    if (settings.gym_id) {
      const { data } = await sb.from("gyms").select("*").eq("id", settings.gym_id).maybeSingle();
      setGym(data);
    }
    const { data } = await sb.from("gym_checkins").select("day,checked_at").order("day", { ascending: false }).limit(14);
    setCheckins(data ?? []);
  }, [settings.gym_id]);
  useEffect(() => { load(); }, [load]);

  function checkIn() {
    setError(null); setBusy(true);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { error } = await supabase().rpc("gym_check_in", { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
      setBusy(false);
      if (error) return setError(error.message);
      load();
    }, () => { setBusy(false); setError("Allow location access to check in."); }, { enableHighAccuracy: true, timeout: 15000 });
  }

  const doneToday = checkins.some((c) => c.day === today);

  return (
    <div className="space-y-4">
      <PageTitle title="Gym" back="/" />
      <Card className="text-center">
        {!settings.gym_id ? (
          <p className="text-sm">Pick your gym in <Link href="/settings" className="text-indigo-400">Settings</Link> first.</p>
        ) : (
          <>
            <p className="text-sm text-zinc-400">{gym?.name}{gym && !gym.approved ? " · waiting for admin approval" : ""}</p>
            <p className="my-3 text-5xl">{doneToday ? "✓" : "🏋"}</p>
            {doneToday ? <p className="font-semibold text-emerald-300">Checked in today · +30</p>
              : <Button className="w-full" onClick={checkIn} disabled={busy || !gym?.approved}>{busy ? "Getting location…" : "Check in"}</Button>}
            <p className="mt-2 text-xs text-zinc-500">
              Works within {gym?.radius_m ?? 150} m of your gym. Your window: {settings.gym_start.slice(0, 5)} to {settings.gym_end.slice(0, 5)}.
              {weekday(today) === 0 && " Today is Sunday, the rest day: skipping won't break your streak."}
            </p>
          </>
        )}
        <ErrorText error={error} />
      </Card>
      <Card>
        <p className="mb-2 font-semibold">Recent check-ins</p>
        <ul className="divide-y divide-white/5 text-sm">
          {checkins.map((c) => (
            <li key={c.day} className="flex justify-between py-2">
              <span>{prettyDay(c.day)}</span><span className="text-zinc-400">{formatTime(new Date(c.checked_at), settings.timezone)}</span>
            </li>
          ))}
          {!checkins.length && <li className="py-2 text-zinc-500">No check-ins yet</li>}
        </ul>
      </Card>
    </div>
  );
}
