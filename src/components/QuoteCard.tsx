"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";

type Quote = { kind: "quran" | "hadith" | "general"; text: string; reference: string };

export function QuoteCard() {
  const [q, setQ] = useState<Quote | null>(null);
  useEffect(() => {
    supabase().rpc("daily_quote").then(({ data }: { data: Quote[] | null }) => setQ(data?.[0] ?? null));
  }, []);
  if (!q) return null;
  return (
    <Card>
      <p className="text-[15px] leading-relaxed text-zinc-100">“{q.text}”</p>
      <p className="mt-2 text-xs text-zinc-400">{q.reference}</p>
    </Card>
  );
}
