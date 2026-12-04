"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/AppProvider";
import { Button, Card, ErrorText, PageTitle } from "@/components/ui";
import { ItemArt, ShopFrame, ShopName } from "@/components/ShopArt";
import { FramedAvatar } from "@/components/Flair";
import { supabase } from "@/lib/supabase/client";
import { RARITY } from "@/lib/rewards";
import { CATEGORIES, CATEGORY_HINT, FEATURED_OFF, bannerBg, type ShopCategory, type ShopItem } from "@/lib/shop";
import { weekday } from "@/lib/day";

export default function ShopPage() {
  const { today } = useApp();
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [gems, setGems] = useState(0);
  const [cat, setCat] = useState<ShopCategory>("frame");
  const [open, setOpen] = useState<ShopItem | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: rows }, { data: g }] = await Promise.all([sb.rpc("shop_catalog"), sb.rpc("my_gems")]);
    setItems((rows ?? []) as ShopItem[]);
    setGems((g as number | null) ?? 0);
  }, []);
  useEffect(() => { load(); }, [load]);

  const featured = useMemo(() => (items ?? []).filter((i) => i.featured), [items]);
  const list = useMemo(() => (items ?? []).filter((i) => i.category === cat), [items, cat]);
  const daysLeft = ((8 - (weekday(today) || 7)) % 7) || 7;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <PageTitle title="Shop" back="/" />
        <span className="mt-8 flex items-center gap-1 rounded-full bg-sky-400/10 px-3 py-1.5 text-sm font-bold tabular-nums text-sky-200 ring-1 ring-sky-300/20">
          💎 {gems.toLocaleString()}
        </span>
      </div>

      {featured.length > 0 && (
        <Card className="overflow-hidden !p-0">
          <div className="flex items-baseline justify-between px-4 pt-4">
            <h2 className="font-semibold">Featured this week</h2>
            <span className="text-xs text-zinc-400">{FEATURED_OFF}% off · new in {daysLeft}d</span>
          </div>
          <div className="flex gap-3 overflow-x-auto px-4 pb-4 pt-3 [scrollbar-width:none]">
            {featured.map((i) => <Tile key={i.key} item={i} wide onClick={() => setOpen(i)} />)}
          </div>
        </Card>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {CATEGORIES.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setCat(k)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 transition ${cat === k ? "bg-white text-black ring-white" : "bg-white/[0.06] text-zinc-300 ring-white/10"}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-xs text-zinc-500">{CATEGORY_HINT[cat]}</p>

      {items === null ? <p className="text-zinc-500">Loading…</p> : (
        <div className="grid grid-cols-3 gap-2.5">
          {list.map((i) => <Tile key={i.key} item={i} onClick={() => setOpen(i)} />)}
        </div>
      )}
      <p className="pb-2 text-center text-xs text-zinc-500">New items are added regularly. Earn gems from points, quests and the daily chest.</p>

      {open && <BuySheet item={open} gems={gems} onClose={() => setOpen(null)} onDone={async () => { setOpen(null); await load(); }} />}
    </div>
  );
}

function Price({ item }: { item: ShopItem }) {
  if (item.equipped) return <span className="text-xs font-semibold text-emerald-300">Equipped</span>;
  if (item.owned) return <span className="text-xs font-semibold text-zinc-400">Owned</span>;
  return (
    <span className="text-xs font-bold tabular-nums text-sky-200">
      💎 {item.price}
      {item.price < item.base_price && <s className="ml-1 font-normal text-zinc-500">{item.base_price}</s>}
    </span>
  );
}

function Tile({ item, onClick, wide }: { item: ShopItem; onClick: () => void; wide?: boolean }) {
  const r = RARITY[item.rarity];
  return (
    <button type="button" onClick={onClick}
      className={`relative flex shrink-0 flex-col items-center gap-1.5 rounded-2xl bg-white/[0.045] px-2 pb-2.5 pt-3 text-center ring-1 transition active:scale-95 ${wide ? "w-[118px]" : ""}`}
      style={{ ["--tw-ring-color" as string]: item.equipped ? "#34d39999" : `${r.color}33`, boxShadow: item.rarity === "legendary" ? `0 0 18px -6px ${r.glow}` : undefined }}>
      {item.is_new && !item.owned && <span className="absolute left-1.5 top-1.5 rounded-full bg-rose-500 px-1.5 text-[9px] font-bold">NEW</span>}
      {item.featured && !item.owned && <span className="absolute right-1.5 top-1.5 rounded-full bg-amber-400 px-1.5 text-[9px] font-bold text-black">-{FEATURED_OFF}%</span>}
      <div className="flex h-16 w-full items-center justify-center"><ItemArt category={item.category} style={item.style} /></div>
      <span className="line-clamp-1 text-[13px] font-semibold">{item.name}</span>
      <span className="-mt-1 text-[10px] font-semibold uppercase tracking-wide" style={{ color: r.color }}>{r.name}</span>
      <Price item={item} />
    </button>
  );
}

/** How the item looks on you: a leaderboard row (and your profile top for banners). */
function OnYou({ item }: { item: ShopItem }) {
  const { profile } = useApp();
  const s = item.style;
  const nm = profile.display_name ?? profile.username ?? "You";
  return (
    <div className="w-full overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.08]">
      {item.category === "banner" && <div className="h-14" style={{ background: bannerBg(s) }} />}
      <div className="flex items-center gap-3 p-3">
        {item.category === "frame"
          ? <ShopFrame style={s} url={profile.avatar_url} name={nm} size={40} />
          : <FramedAvatar url={profile.avatar_url} name={nm} size={40} accent={profile.accent} frame={profile.show_frame} />}
        <div className="flex-1 text-left">
          <div className="text-[15px]">
            {item.category === "name" ? <ShopName style={s}>{nm}</ShopName> : <span className="font-semibold">{nm}</span>}
            {item.category === "badge" && <span className="ml-1">{s.emoji}</span>}
          </div>
          <div className="text-xs text-zinc-500">@{profile.username ?? ""}</div>
        </div>
        <span className="text-sm font-bold tabular-nums">512</span>
      </div>
    </div>
  );
}

function BuySheet({ item, gems, onClose, onDone }: { item: ShopItem; gems: number; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const r = RARITY[item.rarity];
  const short = item.price - gems;

  async function run(fn: string, args: Record<string, unknown>) {
    setBusy(true); setError(null);
    const { error: e } = await supabase().rpc(fn, args);
    setBusy(false);
    if (e) return setError(e.message);
    onDone();
  }

  // Portal: the page wrapper animates a transform, which would trap a fixed overlay.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="mx-auto w-full max-w-lg rounded-t-[28px] bg-[#16161c] p-5 pb-8 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-28 items-center justify-center" style={{ filter: `drop-shadow(0 0 18px ${r.glow})` }}>
            <ItemArt category={item.category} style={item.style} big />
          </div>
          <div>
            <h3 className="text-xl font-bold">{item.name}</h3>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: r.color }}>{r.name} · {CATEGORIES.find(([k]) => k === item.category)?.[1].replace(/s$/, "")}</p>
          </div>
          <OnYou item={item} />
        </div>
        <div className="mt-5">
          {item.owned ? (
            <Button className="w-full" variant={item.equipped ? "ghost" : "primary"} disabled={busy}
              onClick={() => run("equip_item", { p_category: item.category, p_key: item.equipped ? null : item.key })}>
              {item.equipped ? "Take off" : "Equip"}
            </Button>
          ) : (
            <Button className="w-full" disabled={busy || short > 0} onClick={() => run("buy_item", { p_key: item.key })}>
              {short > 0 ? `Need 💎 ${short} more` : `Buy for 💎 ${item.price}`}
            </Button>
          )}
          <ErrorText error={error} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
