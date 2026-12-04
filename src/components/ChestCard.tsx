"use client";

import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { ChestArt } from "@/components/ChestArt";
import { supabase } from "@/lib/supabase/client";
import { RARITY, rewardText, type ChestStatus } from "@/lib/rewards";

/** Today's mystery chest: closes 2 of 4 rings to unlock, one open per day, rolled on the server. */
export function ChestCard({ refreshKey, onOpened }: { refreshKey?: unknown; onOpened?: () => void }) {
  const [c, setC] = useState<ChestStatus | null>(null);
  const [phase, setPhase] = useState<"idle" | "shaking" | "reveal">("idle");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().rpc("chest_status");
    setC((data as ChestStatus[] | null)?.[0] ?? null);
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  async function open() {
    if (!c?.unlocked || c.opened || phase !== "idle") return;
    setError(null);
    setPhase("shaking");
    const [{ data, error: e }] = await Promise.all([
      supabase().rpc("open_chest"),
      new Promise((r) => setTimeout(r, 1400)),
    ]);
    if (e) { setPhase("idle"); return setError(e.message); }
    setC((data as ChestStatus[] | null)?.[0] ?? c);
    setPhase("reveal");
    onOpened?.();
  }

  if (!c) return null;
  const r = c.rarity ? RARITY[c.rarity] : null;

  return (
    <>
      <Card className="relative overflow-hidden">
        <div className="flex items-center gap-4">
          <button onClick={open} disabled={!c.unlocked || c.opened} aria-label="Open chest"
            className={`shrink-0 ${c.unlocked && !c.opened ? "chest-bob drop-shadow-[0_0_18px_rgba(251,191,36,0.55)]" : ""}`}>
            <ChestArt state={c.opened ? "open" : c.unlocked ? "ready" : "locked"} size={76} tint={r?.color} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">Daily chest</p>
            {c.opened && r ? (
              <>
                <p className="text-lg font-bold" style={{ color: r.color }}>{rewardText(c)}</p>
                <p className="text-xs text-zinc-500">{r.name} · a new chest tomorrow</p>
              </>
            ) : c.unlocked ? (
              <>
                <p className="text-lg font-bold text-amber-200">Ready to open!</p>
                <p className="text-xs text-zinc-400">Tap the chest. It expires at the end of the day.</p>
              </>
            ) : (
              <>
                <p className="text-lg font-bold">Close {2 - c.rings_closed} more ring{2 - c.rings_closed === 1 ? "" : "s"}</p>
                <div className="mt-1.5 flex gap-1.5">
                  {[0, 1].map((i) => <span key={i} className={`h-1.5 w-10 rounded-full ${i < c.rings_closed ? "bg-amber-300" : "bg-white/10"}`} />)}
                </div>
              </>
            )}
          </div>
        </div>
        {!c.opened && c.pity >= 7 && <p className="mt-2 text-[11px] text-sky-300">Rare or better guaranteed within {10 - c.pity} chests.</p>}
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      </Card>

      {phase !== "idle" && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 px-6 backdrop-blur-md"
          onClick={() => phase === "reveal" && setPhase("idle")}>
          <div className="relative flex h-64 w-64 items-center justify-center">
            {phase === "reveal" && r && (
              <div className="rays absolute inset-0 rounded-full opacity-70"
                style={{ background: `repeating-conic-gradient(${r.glow} 0 8deg, transparent 8deg 22deg)`, maskImage: "radial-gradient(circle, black 30%, transparent 70%)" }} />
            )}
            <div className={phase === "shaking" ? "chest-shake" : "burst-in"}>
              <ChestArt state={phase === "reveal" ? "open" : "ready"} size={170} tint={r?.color} />
            </div>
          </div>
          {phase === "reveal" && r && (
            <div className="burst-in mt-2 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.25em]" style={{ color: r.color }}>{r.name}</p>
              <p className="mt-1 text-4xl font-black" style={{ color: r.color, textShadow: `0 0 24px ${r.glow}` }}>{rewardText(c)}</p>
              <p className="mt-6 text-sm text-zinc-400">Tap anywhere to close</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
