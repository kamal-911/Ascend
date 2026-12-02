"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Button, Card, DayPicker, ErrorText, Input, Label, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { addDays, formatTime } from "@/lib/day";

type Session = { id: string; day: string; source: "timer" | "manual"; started_at: string | null; ended_at: string | null; minutes: number; note: string | null };

function fmt(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function DeepWork() {
  const { settings, today } = useApp();
  const [day, setDay] = useState(today);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [running, setRunning] = useState<Session | null>(null);
  const [now, setNow] = useState(Date.now());
  const [manual, setManual] = useState({ minutes: "", note: "" });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data }, { data: run }] = await Promise.all([
      sb.from("deep_work_sessions").select("*").eq("day", day).order("created_at"),
      sb.from("deep_work_sessions").select("*").eq("source", "timer").is("ended_at", null).maybeSingle(),
    ]);
    setSessions((data ?? []).filter((s: Session) => s.source === "manual" || s.ended_at));
    // A timer from a locked day can't be stopped; starting a new one closes it.
    setRunning(run && run.day >= addDays(today, -1) ? run : null);
  }, [day, today]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  async function start() {
    setError(null);
    const { error } = await supabase().from("deep_work_sessions").insert({ day: today, source: "timer" });
    if (error) setError(error.message);
    load();
  }
  async function stop() {
    if (!running) return;
    const { error } = await supabase().from("deep_work_sessions").update({ ended_at: new Date().toISOString() }).eq("id", running.id);
    if (error) setError(error.message.includes("row-level") ? "This timer's day is locked." : error.message);
    load();
  }
  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const minutes = Math.round(Number(manual.minutes));
    if (!minutes || minutes < 1 || minutes > 960) return setError("Enter minutes between 1 and 960");
    const { error } = await supabase().from("deep_work_sessions")
      .insert({ day, source: "manual", minutes, note: manual.note.trim() || null });
    if (error) return setError(error.message);
    setManual({ minutes: "", note: "" });
    load();
  }
  async function remove(id: string) {
    await supabase().from("deep_work_sessions").delete().eq("id", id);
    load();
  }

  const total = sessions.reduce((a, s) => a + s.minutes, 0);
  const target = settings.deep_work_target_min;
  const elapsed = running?.started_at ? Math.max(0, Math.floor((now - new Date(running.started_at).getTime()) / 1000)) : 0;

  return (
    <div className="space-y-4">
      <PageTitle title="Deep work" back="/" />
      <Card className="text-center">
        <p className="text-xs uppercase tracking-wide text-zinc-400">Focus timer</p>
        <p className="my-3 font-mono text-5xl font-bold tabular-nums">{fmt(elapsed)}</p>
        {running ? <Button variant="danger" onClick={stop} className="w-full">Stop and save</Button>
          : <Button onClick={start} className="w-full">Start focus</Button>}
        <p className="mt-2 text-xs text-zinc-500">No messages, no scrolling. Mentally demanding work only.</p>
      </Card>

      <DayPicker today={today} value={day} onChange={setDay} />
      <Card>
        <div className="flex justify-between text-sm"><span>Total</span><span>{(total / 60).toFixed(1)}h / {target / 60}h</span></div>
        <div className="mt-2 h-2 rounded-full bg-white/[0.07]">
          <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (total / target) * 100)}%` }} />
        </div>
        <ul className="mt-3 divide-y divide-white/5 text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2">
              <span>
                {s.minutes} min · {s.source === "timer" && s.started_at ? formatTime(new Date(s.started_at), settings.timezone) : "manual"}
                {s.note ? <span className="text-zinc-500"> · {s.note}</span> : null}
              </span>
              <button onClick={() => remove(s.id)} className="text-xs text-zinc-500">Delete</button>
            </li>
          ))}
          {!sessions.length && <li className="py-2 text-zinc-500">No sessions yet</li>}
        </ul>
      </Card>

      <Card>
        <form onSubmit={addManual} className="space-y-3">
          <p className="font-semibold">Add time manually</p>
          <div className="grid grid-cols-3 gap-2">
            <div><Label>Minutes</Label><Input type="number" value={manual.minutes} onChange={(e) => setManual({ ...manual, minutes: e.target.value })} /></div>
            <div className="col-span-2"><Label>What did you work on?</Label><Input value={manual.note} maxLength={120} onChange={(e) => setManual({ ...manual, note: e.target.value })} /></div>
          </div>
          <Button variant="ghost" className="w-full">Add</Button>
        </form>
      </Card>
      <ErrorText error={error} />
    </div>
  );
}
