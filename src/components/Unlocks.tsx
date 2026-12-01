"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Card, Label, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { levelFromXp } from "@/lib/levels";
import { useMyScore } from "@/lib/useScores";
import { ACCENTS, MEDAL_BY_KEY, UNLOCK, tierName, type Medal } from "@/lib/medals";

/** Level rewards: accent color (L5), profile frame (L10), medal title (L25), gold name (L30). */
export function Unlocks() {
  const { user, profile, today, reload } = useApp();
  const { xp } = useMyScore(user.id, today);
  const level = levelFromXp(xp);
  const [medals, setMedals] = useState<Medal[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase().from("medals").select("*").eq("user_id", user.id)
      .then(({ data }: { data: Medal[] | null }) => setMedals(data ?? []));
  }, [user.id]);

  async function set(patch: Record<string, unknown>) {
    setError(null);
    const { error: e } = await supabase().from("profiles").update(patch).eq("id", user.id);
    if (e) setError(e.message);
    await reload();
  }

  const lock = (n: number) => level < n ? <span className="ml-2 text-xs text-zinc-500">🔒 Level {n}</span> : null;

  return (
    <Card className="space-y-4">
      <h2 className="font-semibold">Unlocks <span className="text-sm font-normal text-zinc-500">· you are level {level}</span></h2>

      <div>
        <Label>Accent color{lock(UNLOCK.accent)}</Label>
        <div className="flex flex-wrap gap-2">
          {Object.entries(ACCENTS).map(([k, c]) => (
            <button key={k} type="button" disabled={level < UNLOCK.accent} aria-label={k}
              onClick={() => set({ accent: profile.accent === k ? null : k })}
              className="h-8 w-8 rounded-full disabled:opacity-30"
              style={{ background: c, outline: profile.accent === k ? "2px solid white" : undefined, outlineOffset: 2 }} />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <Label>Profile frame{lock(UNLOCK.frame)}</Label>
        <input type="checkbox" className="h-5 w-5" disabled={level < UNLOCK.frame}
          checked={profile.show_frame} onChange={(e) => set({ show_frame: e.target.checked })} />
      </div>

      <div>
        <Label>Title from a medal{lock(UNLOCK.title)}</Label>
        <Select disabled={level < UNLOCK.title} value={profile.custom_title_key ?? ""}
          onChange={(e) => set({ custom_title_key: e.target.value || null })}>
          <option value="">Level title</option>
          {medals.filter((m) => MEDAL_BY_KEY[m.key]).map((m) => (
            <option key={m.key} value={m.key}>{MEDAL_BY_KEY[m.key].name} · {tierName(MEDAL_BY_KEY[m.key], m.tier)}</option>
          ))}
        </Select>
      </div>

      <p className="text-xs text-zinc-500">
        Gold name on the leaderboard at level {UNLOCK.goldName}{level >= UNLOCK.goldName ? " (unlocked)" : ""}.
        More themes and effects come with the looks update.
      </p>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </Card>
  );
}
