"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, Input, Label, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { addDays, monthRange, prettyDay, weekRange } from "@/lib/day";
import { KIND_LABEL, METRICS } from "@/lib/social";

type Row = { id: string; kind: string; title: string; metric: string; target: number | null; reward: number; start_day: string; end_day: string; status: string };

const KIND_HELP: Record<string, string> = {
  individual: "Everyone who reaches the target gets the reward.",
  unison: "The whole team adds up to one target. Everyone gets the reward if it's reached.",
  duo: "Random pairs are drawn now. The pair with the best average per person wins.",
};

export function AdminChallenges({ today }: { today: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [f, setF] = useState({ kind: "individual", title: "", description: "", metric: "fajr_on_time", target: "7", reward: "100", period: "this_week", start: today, end: addDays(today, 6) });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase().from("challenges").select("*").eq("status", "active").order("end_day");
    setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  function dates(): [string, string] {
    if (f.period === "this_week") return weekRange(today);
    if (f.period === "next_week") { const [a, b] = weekRange(today); return [addDays(a, 7), addDays(b, 7)]; }
    if (f.period === "this_month") return monthRange(today);
    return [f.start, f.end];
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (f.title.trim().length < 2) return setError("Give it a title");
    if (f.kind !== "duo" && !(Number(f.target) > 0)) return setError("Set a target above 0");
    const [s, en] = dates();
    setBusy(true);
    const { error: err } = await supabase().rpc("admin_create_challenge", {
      p_kind: f.kind, p_title: f.title, p_description: f.description, p_metric: f.metric,
      p_target: f.kind === "duo" ? null : Number(f.target), p_reward: Number(f.reward) || 0, p_start: s, p_end: en,
    });
    setBusy(false);
    if (err) return setError(err.message);
    setF({ ...f, title: "", description: "" });
    load();
  }

  async function cancel(id: string) {
    const { error: err } = await supabase().rpc("admin_cancel_challenge", { p_id: id });
    if (err) setError(err.message);
    load();
  }

  const [s, en] = dates();
  return (
    <Card className="space-y-3">
      <p className="font-semibold">Challenges</p>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-2 text-sm">
          <span className="flex-1">{r.title} <span className="text-xs text-zinc-500">· {KIND_LABEL[r.kind]} · ends {prettyDay(r.end_day)}</span></span>
          <Button variant="ghost" className="px-3 py-1" onClick={() => cancel(r.id)}>Cancel</Button>
        </div>
      ))}
      {!rows.length && <p className="text-sm text-zinc-500">No active challenges.</p>}

      <form onSubmit={create} className="space-y-3 border-t border-white/5 pt-3">
        <p className="text-sm font-semibold">New challenge</p>
        <div><Label>Type</Label>
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <p className="mt-1 text-xs text-zinc-500">{KIND_HELP[f.kind]}</p>
        </div>
        <div><Label>Title</Label><Input value={f.title} maxLength={60} placeholder="Fajr warriors week" onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div><Label>Description (optional)</Label><Input value={f.description} maxLength={300} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div><Label>Measure</Label>
          <Select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>
            {Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {f.kind !== "duo" && (
            <div><Label>Target ({f.kind === "unison" ? "team total" : "per person"})</Label>
              <Input type="number" step="0.5" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></div>
          )}
          <div><Label>Reward (points each)</Label>
            <Input type="number" min={0} max={1000} value={f.reward} onChange={(e) => setF({ ...f, reward: e.target.value })} /></div>
        </div>
        <div><Label>When</Label>
          <Select value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })}>
            <option value="this_week">This week</option><option value="next_week">Next week</option>
            <option value="this_month">This month</option><option value="custom">Custom dates</option>
          </Select>
        </div>
        {f.period === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Start</Label><Input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></div>
            <div><Label>End</Label><Input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></div>
          </div>
        )}
        <p className="text-xs text-zinc-500">{prettyDay(s)} to {prettyDay(en)}. Results lock 2 days after the end, once late logging closes.</p>
        <ErrorText error={error} />
        <Button className="w-full" disabled={busy}>{busy ? "Starting…" : "Start challenge"}</Button>
      </form>
    </Card>
  );
}
