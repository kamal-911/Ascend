"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase/client";
import type { DailyScore } from "./types";

/** The signed-in user's score for one day, plus lifetime XP. */
export function useMyScore(userId: string, day: string) {
  const [score, setScore] = useState<DailyScore | null>(null);
  const [xp, setXp] = useState(0);
  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: s }, { data: all }] = await Promise.all([
      sb.from("daily_scores").select("*").eq("user_id", userId).eq("day", day).maybeSingle(),
      sb.from("daily_scores").select("total").eq("user_id", userId),
    ]);
    setScore(s);
    setXp((all ?? []).reduce((a: number, r: { total: number }) => a + r.total, 0));
  }, [userId, day]);
  useEffect(() => { load(); }, [load]);
  return { score, xp, reload: load };
}
