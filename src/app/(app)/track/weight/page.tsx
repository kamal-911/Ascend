"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Button, Card, DayPicker, ErrorText, Input, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { prettyDay } from "@/lib/day";

type W = { day: string; kg: number };

function Chart({ data }: { data: W[] }) {
  if (data.length < 2) return <p className="text-sm text-zinc-500">Log a few days to see your trend.</p>;
  const w = 320, h = 120, pad = 8;
  const kgs = data.map((d) => Number(d.kg));
  const min = Math.min(...kgs) - 0.5, max = Math.max(...kgs) + 0.5;
  const pts = data.map((d, i) => [
    pad + (i / (data.length - 1)) * (w - 2 * pad),
    pad + (1 - (Number(d.kg) - min) / (max - min)) * (h - 2 * pad),
  ]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#818cf8" strokeWidth="2" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.5" fill="#818cf8" />)}
    </svg>
  );
}

export default function Weight() {
  const { user, today } = useApp();
  const [day, setDay] = useState(today);
  const [kg, setKg] = useState("");
  const [rows, setRows] = useState<W[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("weight_logs").select("day,kg").order("day", { ascending: false }).limit(60);
    setRows((data ?? []).reverse());
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const v = Number(kg);
    if (!v) return;
    const { error } = await supabase().from("weight_logs").upsert({ user_id: user.id, day, kg: v });
    if (error) return setError(error.message);
    setKg("");
    load();
  }

  const latest = rows[rows.length - 1];
  const first = rows[0];

  return (
    <div className="space-y-4">
      <PageTitle title="Weight" back="/" />
      <p className="text-sm text-zinc-400">Only you can see this.</p>
      <DayPicker today={today} value={day} onChange={setDay} />
      <Card>
        <form onSubmit={save} className="flex gap-2">
          <Input type="number" step="0.1" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="kg" />
          <Button>Save</Button>
        </form>
        <ErrorText error={error} />
      </Card>
      <Card>
        {latest && (
          <p className="mb-2 text-sm">
            Latest <b>{Number(latest.kg)} kg</b>
            {first && first !== latest && <span className="text-zinc-400"> · {(Number(latest.kg) - Number(first.kg)).toFixed(1)} kg since {prettyDay(first.day)}</span>}
          </p>
        )}
        <Chart data={rows} />
      </Card>
    </div>
  );
}
