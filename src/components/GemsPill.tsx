"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

/** Gem balance for the header. */
export function GemsPill({ refreshKey }: { refreshKey?: unknown }) {
  const [gems, setGems] = useState<number | null>(null);
  useEffect(() => {
    supabase().rpc("my_gems").then(({ data }: { data: number | null }) => setGems(data ?? 0));
  }, [refreshKey]);
  if (gems === null) return null;
  return (
    <span className="flex items-center gap-1 rounded-full bg-sky-400/10 px-2.5 py-1 text-sm font-bold tabular-nums text-sky-200 ring-1 ring-sky-300/20">
      💎 {gems.toLocaleString()}
    </span>
  );
}
