"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Button, Card, DayPicker, ErrorText, Input, Label, PageTitle, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { addDays } from "@/lib/day";
import { hobbySlots, levelFromXp } from "@/lib/levels";
import { useMyScore } from "@/lib/useScores";

type Hobby = { id: string; name: string; unit: string; daily_goal: number | null; archived: boolean };
type Log = { id: string; hobby_id: string; day: string; amount: number };

function streak(logs: Log[], hobby: Hobby, today: string) {
  if (!hobby.daily_goal) return 0;
  const byDay = new Map<string, number>();
  logs.filter((l) => l.hobby_id === hobby.id).forEach((l) => byDay.set(l.day, (byDay.get(l.day) ?? 0) + Number(l.amount)));
  let d = (byDay.get(today) ?? 0) >= hobby.daily_goal ? today : addDays(today, -1);
  let n = 0;
  while ((byDay.get(d) ?? 0) >= hobby.daily_goal) { n++; d = addDays(d, -1); }
  return n;
}

export default function Hobbies() {
  const { user, today } = useApp();
  const { xp } = useMyScore(user.id, today);
  const [day, setDay] = useState(today);
  const [hobbies, setHobbies] = useState<Hobby[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", unit: "minutes", goal: "" });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: h }, { data: l }] = await Promise.all([
      sb.from("hobbies").select("*").eq("archived", false).order("created_at"),
      sb.from("hobby_logs").select("*").gte("day", addDays(today, -400)),
    ]);
    setHobbies(h ?? []);
    setLogs(l ?? []);
  }, [today]);
  useEffect(() => { load(); }, [load]);

  const slots = hobbySlots(levelFromXp(xp));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (hobbies.length >= slots) return setError(`You have ${slots} hobby slots. Level up to unlock more.`);
    const { error } = await supabase().from("hobbies").insert({
      name: form.name.trim(), unit: form.unit, daily_goal: form.goal ? Number(form.goal) : null,
    });
    if (error) return setError(error.message);
    setForm({ name: "", unit: "minutes", goal: "" });
    load();
  }

  async function log(h: Hobby) {
    setError(null);
    const amount = Number(amounts[h.id]);
    if (!amount || amount <= 0) return;
    const { error } = await supabase().from("hobby_logs").insert({ hobby_id: h.id, day, amount });
    if (error) return setError(error.message);
    setAmounts({ ...amounts, [h.id]: "" });
    load();
  }

  async function archive(h: Hobby) {
    await supabase().from("hobbies").update({ archived: true }).eq("id", h.id).eq("user_id", user.id);
    load();
  }

  return (
    <div className="space-y-4">
      <PageTitle title="Hobbies" back="/" />
      <p className="text-sm text-zinc-400">Private, just for you. Hobbies earn no points.</p>
      <DayPicker today={today} value={day} onChange={setDay} />
      {hobbies.map((h) => {
        const dayTotal = logs.filter((l) => l.hobby_id === h.id && l.day === day).reduce((a, l) => a + Number(l.amount), 0);
        const week = logs.filter((l) => l.hobby_id === h.id && l.day > addDays(today, -7)).reduce((a, l) => a + Number(l.amount), 0);
        const s = streak(logs, h, today);
        return (
          <Card key={h.id}>
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold">{h.name}</p>
                <p className="text-sm text-zinc-400">
                  {dayTotal} {h.unit}{h.daily_goal ? ` / ${h.daily_goal}` : ""} · 7 days: {week} {h.unit}
                  {h.daily_goal ? ` · streak ${s} 🔥` : ""}
                </p>
              </div>
              <button onClick={() => archive(h)} className="text-xs text-zinc-500">Remove</button>
            </div>
            <div className="mt-2 flex gap-2">
              <Input type="number" value={amounts[h.id] ?? ""} placeholder={h.unit}
                onChange={(e) => setAmounts({ ...amounts, [h.id]: e.target.value })} />
              <Button variant="ghost" onClick={() => log(h)}>Log</Button>
            </div>
          </Card>
        );
      })}
      <Card>
        <form onSubmit={add} className="space-y-3">
          <p className="font-semibold">New hobby <span className="text-xs text-zinc-400">({hobbies.length}/{slots} slots)</span></p>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Reading, cycling…" required />
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Unit</Label>
              <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                <option value="minutes">Minutes</option><option value="pages">Pages</option><option value="km">Km</option><option value="count">Count</option>
              </Select>
            </div>
            <div><Label>Daily goal (optional)</Label><Input type="number" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} /></div>
          </div>
          <Button variant="ghost" className="w-full" disabled={hobbies.length >= slots}>Add hobby</Button>
        </form>
        <ErrorText error={error} />
      </Card>
    </div>
  );
}
