"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export function InboxBell() {
  const [n, setN] = useState(0);
  useEffect(() => {
    supabase().from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)
      .then(({ count }: { count: number | null }) => setN(count ?? 0));
  }, []);
  return (
    <Link href="/inbox" aria-label="Inbox" className="relative text-xl">
      🔔
      {n > 0 && (
        <span className="absolute -right-2 -top-1 min-w-[18px] rounded-full bg-rose-500 px-1 text-center text-[11px] font-bold text-white">
          {n > 9 ? "9+" : n}
        </span>
      )}
    </Link>
  );
}
