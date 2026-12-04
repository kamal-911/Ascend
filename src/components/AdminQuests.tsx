"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, Input, Label, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

type Q = { key: string; tier: string; title: string; icon: string; metric: string; goal: number; men: boolean; prayer: boolean; href: string; active: boolean };

// Measures the server knows how to check, with where the quest links to.
const MEASURES: [string, string, string, boolean][] = [
  ["prayers_ok", "Prayers on time (count)", "/track/prayers", true],
  ["jamaat", "Prayers with jamaat (count, men only)", "/track/prayers", true],
  ["fajr_ok", "Fajr on time", "/track/prayers", true],
  ["isha_ok", "Isha on time", "/track/prayers", true],
  ["maghrib_jamaat", "Maghrib with jamaat (men only)", "/track/prayers", true],
  ["dw_min", "Deep work minutes in the day", "/track/deep-work", false],
  ["dw_session", "Longest single session (minutes)", "/track/deep-work", false],
  ["dw_before_10", "A session started before 10 AM", "/track/deep-work", false],
  ["dw_before_15", "Deep work minutes done by 3 PM", "/track/deep-work", false],
  ["gym", "Gym check-in", "/track/gym", false],
  ["gym_before_2130", "Gym check-in before 9:30 PM", "/track/gym", false],
  ["meals", "Meals logged (count)", "/track/diet", false],
  ["diet_goal", "Calories on goal", "/track/diet", false],
  ["kcal_5pct", "Calories within 5% of target", "/track/diet", false],
  ["rings", "Rings closed (count)", "/", false],
];

/** The daily quest pool: add quests or switch them off. */
export function AdminQuests() {
  const [pool, setPool] = useState<Q[]>([]);
  const [f, setF] = useState({ tier: "medium", title: "", icon: "⭐", metric: "dw_min", goal: "60" });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("quest_pool").select("*").order("tier").order("title");
    setPool((data ?? []) as Q[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(q: Omit<Q, "href" | "men" | "prayer">) {
    setError(null);
    const m = MEASURES.find(([k]) => k === q.metric)!;
    const { error: e } = await supabase().rpc("admin_upsert_quest", {
      p_key: q.key, p_tier: q.tier, p_title: q.title, p_icon: q.icon, p_metric: q.metric, p_goal: q.goal,
      p_men: q.metric === "jamaat" || q.metric === "maghrib_jamaat", p_prayer: m[3], p_href: m[2], p_active: q.active,
    });
    if (e) setError(e.message); else load();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (f.title.trim().length < 4 || !(Number(f.goal) > 0)) return setError("Add a title and a goal above 0");
    const key = f.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
    await save({ key, tier: f.tier, title: f.title.trim(), icon: f.icon || "⭐", metric: f.metric, goal: Number(f.goal), active: true });
    setF({ ...f, title: "" });
  }

  return (
    <Card>
      <p className="font-semibold">Daily quests</p>
      <p className="mb-3 text-xs text-zinc-500">Each person gets one easy, one medium and one hard quest a day from the active ones below.</p>
      <form onSubmit={add} className="space-y-2">
        <div className="grid grid-cols-[1fr_4rem] gap-2">
          <div><Label>Title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="3 h of deep work" /></div>
          <div><Label>Icon</Label><Input value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} /></div>
        </div>
        <div><Label>Measure</Label>
          <Select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>
            {MEASURES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label>Level</Label>
            <Select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}>
              <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </Select>
          </div>
          <div><Label>Goal</Label><Input type="number" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></div>
        </div>
        <Button className="w-full">Add quest</Button>
        <ErrorText error={error} />
      </form>
      <div className="mt-4 space-y-1.5">
        {pool.map((q) => (
          <div key={q.key} className={`flex items-center gap-2 text-sm ${q.active ? "" : "opacity-40"}`}>
            <span>{q.icon}</span>
            <span className="w-14 text-[10px] font-bold uppercase text-zinc-500">{q.tier}</span>
            <span className="flex-1">{q.title}</span>
            <button className="text-xs text-zinc-400 underline" onClick={() => save({ ...q, active: !q.active })}>{q.active ? "Turn off" : "Turn on"}</button>
          </div>
        ))}
      </div>
    </Card>
  );
}
