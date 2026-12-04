"use client";

import { useEffect, useState } from "react";
import { Button, Card, ErrorText, Input, Label } from "@/components/ui";
import { LeagueEmblem } from "@/components/LeagueEmblem";
import { supabase } from "@/lib/supabase/client";
import { LEAGUES, LEAGUE_STYLE, type League } from "@/lib/leagues";

type Rules = Record<League, { stay: number | null; up: number | null }>;

/** Weekly points to avoid dropping and to move up, per league. */
export function AdminLeagues({ teamId }: { teamId: string }) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase().from("teams").select("league_rules").eq("id", teamId).single()
      .then(({ data }: { data: { league_rules: Rules } | null }) => setRules(data?.league_rules ?? null));
  }, [teamId]);
  if (!rules) return null;

  const set = (l: League, k: "stay" | "up", v: string) => {
    setSaved(false);
    setRules({ ...rules, [l]: { ...rules[l], [k]: v === "" ? null : Number(v) } });
  };

  async function save() {
    setError(null);
    const { error: e } = await supabase().rpc("admin_set_league_rules", { p_rules: rules });
    if (e) setError(e.message); else setSaved(true);
  }

  return (
    <Card>
      <p className="font-semibold">Leagues</p>
      <p className="mb-3 text-xs text-zinc-500">Weekly habit points. Below the drop line you go down; at or above the move-up line you go up. Changes apply from the next settlement.</p>
      <div className="space-y-2">
        {LEAGUES.map((l) => (
          <div key={l} className="flex items-center gap-2">
            <LeagueEmblem league={l} size={30} />
            <p className="w-20 text-sm font-semibold" style={{ color: LEAGUE_STYLE[l].ink }}>{LEAGUE_STYLE[l].name}</p>
            <div className="flex-1">
              {l === "bronze" ? <p className="text-center text-xs text-zinc-600">no drop</p>
                : <><Label>Drop under</Label><Input type="number" value={rules[l].stay ?? ""} onChange={(e) => set(l, "stay", e.target.value)} /></>}
            </div>
            <div className="flex-1">
              {l === "diamond" ? <p className="text-center text-xs text-zinc-600">top</p>
                : <><Label>Move up at</Label><Input type="number" value={rules[l].up ?? ""} onChange={(e) => set(l, "up", e.target.value)} /></>}
            </div>
          </div>
        ))}
      </div>
      <Button className="mt-3 w-full" onClick={save}>{saved ? "Saved ✓" : "Save league lines"}</Button>
      <ErrorText error={error} />
    </Card>
  );
}
