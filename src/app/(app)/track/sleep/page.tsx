"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Button, Card, DayPicker, ErrorText, Input, Label, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { addDays, formatTime, prettyDay, zonedToDate } from "@/lib/day";

type SleepLog = { day: string; bed_at: string; wake_at: string };

export default function Sleep() {
  const { user, settings, today } = useApp();
  const tz = settings.timezone;
  const [day, setDay] = useState(today);
  const [bed, setBed] = useState("23:30");
  const [wake, setWake] = useState("07:00");
  const [recent, setRecent] = useState<SleepLog[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("sleep_logs").select("*").order("day", { ascending: false }).limit(7);
    setRecent(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setMsg(null);
    // Bedtime before 8 AM belongs to the night after this day's date.
    const bedDate = bed < "08:00" ? addDays(day, 1) : day;
    const bedAt = zonedToDate(bedDate, bed, tz);
    let wakeAt = zonedToDate(bedDate, wake, tz);
    if (wakeAt <= bedAt) wakeAt = zonedToDate(addDays(bedDate, 1), wake, tz);
    const { error } = await supabase().from("sleep_logs")
      .upsert({ user_id: user.id, day, bed_at: bedAt.toISOString(), wake_at: wakeAt.toISOString() });
    if (error) return setError(error.message);
    const hrs = (wakeAt.getTime() - bedAt.getTime()) / 3600_000;
    setMsg(`Saved: ${hrs.toFixed(1)} hours`);
    load();
  }

  return (
    <div className="space-y-4">
      <PageTitle title="Sleep" back="/" />
      <DayPicker today={today} value={day} onChange={setDay} />
      <Card>
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-zinc-400">The night that starts on {prettyDay(day)}. Target: asleep by {settings.sleep_by.slice(0, 5)}, 7 to 9 hours.</p>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Fell asleep</Label><Input type="time" value={bed} onChange={(e) => setBed(e.target.value)} /></div>
            <div><Label>Woke up</Label><Input type="time" value={wake} onChange={(e) => setWake(e.target.value)} /></div>
          </div>
          <Button className="w-full">Save</Button>
        </form>
        {msg && <p className="mt-2 text-sm text-emerald-300">{msg}</p>}
        <ErrorText error={error} />
      </Card>
      <Card>
        <p className="mb-2 font-semibold">Last 7 nights</p>
        <ul className="divide-y divide-white/5 text-sm">
          {recent.map((r) => {
            const hrs = (new Date(r.wake_at).getTime() - new Date(r.bed_at).getTime()) / 3600_000;
            return (
              <li key={r.day} className="flex justify-between py-2">
                <span>{prettyDay(r.day)}</span>
                <span className="text-zinc-400">{formatTime(new Date(r.bed_at), tz)} → {formatTime(new Date(r.wake_at), tz)} · {hrs.toFixed(1)}h</span>
              </li>
            );
          })}
          {!recent.length && <li className="py-2 text-zinc-500">Nothing logged yet</li>}
        </ul>
      </Card>
    </div>
  );
}
