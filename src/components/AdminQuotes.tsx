"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, Input, Label, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

type Quote = { id: number; team_id: string | null; kind: string; text: string; reference: string; active: boolean };

export function AdminQuotes({ teamId }: { teamId: string }) {
  const [mine, setMine] = useState<Quote[]>([]);
  const [builtIn, setBuiltIn] = useState(0);
  const [f, setF] = useState({ kind: "quran", text: "", reference: "" });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("quotes").select("*").order("id", { ascending: false });
    const all = (data ?? []) as Quote[];
    setMine(all.filter((q) => q.team_id)); setBuiltIn(all.filter((q) => !q.team_id).length);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (f.text.trim().length < 5 || f.reference.trim().length < 2) return setError("Add the quote and its source");
    const { error: err } = await supabase().from("quotes").insert({ team_id: teamId, kind: f.kind, text: f.text.trim(), reference: f.reference.trim() });
    if (err) return setError(err.message);
    setF({ ...f, text: "", reference: "" });
    load();
  }

  return (
    <Card className="space-y-3">
      <p className="font-semibold">Daily quotes</p>
      <p className="text-xs text-zinc-500">{builtIn} built-in plus {mine.filter((q) => q.active).length} of yours. One shows each day, the same for everyone.</p>
      <form onSubmit={add} className="space-y-2">
        <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
          <option value="quran">Quran</option><option value="hadith">Hadith</option><option value="general">General</option>
        </Select>
        <Input placeholder="Quote" value={f.text} maxLength={500} onChange={(e) => setF({ ...f, text: e.target.value })} />
        <div><Label>Source</Label>
          <Input placeholder={f.kind === "quran" ? "Quran 2:153" : f.kind === "hadith" ? "Sahih al-Bukhari 6464" : "Person's name"}
            value={f.reference} maxLength={120} onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
        <ErrorText error={error} />
        <Button className="w-full">Add quote</Button>
      </form>
      {mine.map((q) => (
        <div key={q.id} className="flex items-start gap-2 border-t border-white/5 pt-2 text-sm">
          <p className={`flex-1 ${q.active ? "" : "text-zinc-500 line-through"}`}>“{q.text}” <span className="text-xs text-zinc-500">{q.reference}</span></p>
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={async () => { await supabase().from("quotes").update({ active: !q.active }).eq("id", q.id); load(); }}>
            {q.active ? "Hide" : "Show"}
          </Button>
        </div>
      ))}
    </Card>
  );
}
