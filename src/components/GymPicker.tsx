"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { Gym } from "@/lib/types";
import { Button, ErrorText, Input, Label, Select } from "./ui";

/** Pick an existing team gym, or add a new one at your current location (needs admin approval). */
export function GymPicker({ teamId, value, onChange }: { teamId: string; value: string | null; onChange: (id: string | null) => void }) {
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase().from("gyms").select("*").order("name");
    setGyms(data ?? []);
  }
  useEffect(() => { load(); }, []);

  function add() {
    setError(null);
    if (!name.trim()) return setError("Give the gym a name");
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { data, error } = await supabase().from("gyms")
        .insert({ team_id: teamId, name: name.trim(), lat: pos.coords.latitude, lng: pos.coords.longitude })
        .select().single();
      if (error) return setError(error.message);
      await load();
      onChange(data.id);
      setAdding(false); setName("");
    }, () => setError("Allow location access, and do this while standing at the gym."), { enableHighAccuracy: true });
  }

  return (
    <div>
      <Label>Your gym</Label>
      <Select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">None yet</option>
        {gyms.map((g) => (
          <option key={g.id} value={g.id}>{g.name}{g.approved ? "" : " (waiting for approval)"}</option>
        ))}
      </Select>
      {!adding ? (
        <button type="button" className="mt-2 text-sm text-indigo-400" onClick={() => setAdding(true)}>+ Add a new gym</button>
      ) : (
        <div className="mt-2 space-y-2 rounded-xl bg-zinc-800/50 p-3">
          <p className="text-xs text-zinc-400">Stand inside the gym, then tap Save. It uses your current location. The admin approves new gyms.</p>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Gym name" />
          <div className="flex gap-2">
            <Button type="button" onClick={add}>Save at my location</Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </div>
      )}
      <ErrorText error={error} />
    </div>
  );
}
