"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

type Quote = { kind: "quran" | "hadith" | "general"; text: string; reference: string };

const KIND: Record<Quote["kind"], { label: string; icon: string; tint: string }> = {
  quran:   { label: "Quran",   icon: "📖", tint: "from-emerald-400/25 via-teal-400/10 to-transparent" },
  hadith:  { label: "Hadith",  icon: "🕌", tint: "from-sky-400/25 via-indigo-400/10 to-transparent" },
  general: { label: "Wisdom",  icon: "✨", tint: "from-amber-300/25 via-orange-400/10 to-transparent" },
};

export function QuoteCard() {
  const [q, setQ] = useState<Quote | null>(null);
  useEffect(() => {
    supabase().rpc("daily_quote").then(({ data }: { data: Quote[] | null }) => setQ(data?.[0] ?? null));
  }, []);
  if (!q) return null;
  const k = KIND[q.kind] ?? KIND.general;
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${k.tint} p-5 ring-1 ring-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]`}>
      <span aria-hidden className="pointer-events-none absolute -top-6 right-3 font-serif text-[120px] leading-none text-white/[0.07]">”</span>
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-300">
        <span>{k.icon}</span> Today&apos;s reminder · {k.label}
      </p>
      <p className="mt-3 font-serif text-[21px] leading-snug text-white">{q.text}</p>
      <p className="mt-3 text-sm font-medium text-zinc-300">— {q.reference}</p>
    </div>
  );
}
