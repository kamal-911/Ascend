"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/AppProvider";
import { Button, ErrorText } from "@/components/ui";
import { ItemArt, ShopFrame, ShopName } from "@/components/ShopArt";
import { FramedAvatar } from "@/components/Flair";
import { supabase } from "@/lib/supabase/client";
import { RARITY } from "@/lib/rewards";
import { CATEGORIES, CATEGORY_HINT, FEATURED_OFF, bannerBg, type ShopCategory, type ShopItem } from "@/lib/shop";
import { weekday } from "@/lib/day";

const ICON: Record<ShopCategory, string> = { frame: "◎", name: "Aa", banner: "▭", badge: "✦", effect: "✺" };
const RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 } as const;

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

  const all = useMemo(() => items ?? [], [items]);
  const featured = useMemo(() => all.filter((i) => i.featured).sort((a, b) => RANK[b.rarity] - RANK[a.rarity]), [all]);
  const list = all.filter((i) => i.category === cat);
  const owned = all.filter((i) => i.owned).length;
  const daysLeft = ((8 - (weekday(today) || 7)) % 7) || 7;
  const [hero, ...rest] = featured;

  return (
    <div className="space-y-5">
      {/* Header: gem wallet */}
      <div className="relative overflow-hidden rounded-[28px] p-5 ring-1 ring-white/10"
        style={{ background: "radial-gradient(120% 90% at 100% 0%, #7c3aed66, transparent 60%), radial-gradient(90% 90% at 0% 100%, #0ea5e955, transparent 60%), #0d0d14" }}>
        {[[70, 10, 18, 0], [86, 24, 12, 0.8], [62, 26, 9, 1.6], [90, 6, 8, 2.2]].map(([x, y, s, d], i) => (
          <span key={i} className="floaty absolute select-none" style={{ left: `${x}%`, top: `${y}%`, fontSize: s, animationDelay: `${d}s` }}>💎</span>
        ))}
        <Link href="/" className="text-sm font-medium text-[#9aa0ff]">‹ Back</Link>
        <h1 className="mt-1 text-[32px] font-bold leading-tight">Shop</h1>
        <div className="mt-3 flex items-end gap-2">
          <span className="text-[40px] font-black leading-none tabular-nums">
            💎 <span className="bg-gradient-to-r from-sky-200 via-white to-violet-200 bg-clip-text text-transparent">{gems.toLocaleString()}</span>
          </span>
          <span className="pb-1 text-xs text-zinc-400">gems</span>
        </div>
        <p className="mt-1 text-xs text-zinc-400">Earned from points, quests and the daily chest.</p>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <span>Collection</span><span className="tabular-nums">{owned} / {all.length}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-400 to-fuchsia-400" style={{ width: `${all.length ? (owned / all.length) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      {/* Featured: one spotlight + the rest */}
      {hero && (
        <section>
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="text-lg font-bold">Featured</h2>
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">{FEATURED_OFF}% off · ends in {daysLeft}d</span>
          </div>
          <Spotlight item={hero} onClick={() => setOpen(hero)} />
          <div className="mt-2.5 grid grid-cols-3 gap-2.5">
            {rest.map((i) => <Tile key={i.key} item={i} onClick={() => setOpen(i)} />)}
          </div>
        </section>
      )}

      {/* Library */}
      <section>
        <h2 className="mb-2 px-1 text-lg font-bold">Library</h2>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {CATEGORIES.map(([k, label]) => {
            const inCat = all.filter((i) => i.category === k);
            const on = cat === k;
            return (
              <button key={k} type="button" onClick={() => setCat(k)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-semibold ring-1 transition ${on ? "bg-white text-black ring-white" : "bg-white/[0.06] text-zinc-300 ring-white/10"}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${on ? "bg-black text-white" : "bg-white/10"}`}>{ICON[k]}</span>
                {label}
                <span className="text-[11px] tabular-nums text-zinc-500">{inCat.filter((i) => i.owned).length}/{inCat.length}</span>
              </button>
            );
          })}
        </div>
        <p className="mb-3 mt-1.5 px-1 text-xs text-zinc-500">{CATEGORY_HINT[cat]}</p>
        {items === null ? <p className="text-zinc-500">Loading…</p> : (
          <div className="grid grid-cols-3 gap-2.5">
            {list.map((i) => <Tile key={i.key} item={i} onClick={() => setOpen(i)} />)}
          </div>
        )}
      </section>
      <p className="pb-2 text-center text-xs text-zinc-500">New items drop regularly.</p>

      {open && <BuySheet item={open} gems={gems} all={all} onClose={() => setOpen(null)} onDone={async () => { setOpen(null); await load(); }} />}
    </div>
  );
}

function PricePill({ item, big }: { item: ShopItem; big?: boolean }) {
  if (item.equipped) return <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">✓ Equipped</span>;
  if (item.owned) return <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-zinc-300">Owned</span>;
  return (
    <span className={`rounded-full bg-black/40 px-2 py-0.5 font-bold tabular-nums text-sky-100 ring-1 ring-sky-300/25 ${big ? "text-sm" : "text-[11px]"}`}>
      💎 {item.price}
      {item.price < item.base_price && <s className="ml-1 font-normal text-zinc-500">{item.base_price}</s>}
    </span>
  );
}

const rays = (color: string) => ({
  background: `repeating-conic-gradient(from 0deg, ${color}55 0 8deg, transparent 8deg 22deg)`,
  maskImage: "radial-gradient(circle, #000 22%, transparent 68%)",
  WebkitMaskImage: "radial-gradient(circle, #000 22%, transparent 68%)",
  animationDuration: "18s",
});

/** Rarity-tinted card. Rare and up get a light sweep; legendary gets a moving gold border. */
function Tile({ item, onClick }: { item: ShopItem; onClick: () => void }) {
  const r = RARITY[item.rarity];
  const legend = item.rarity === "legendary";
  return (
    <button type="button" onClick={onClick}
      className={`rounded-[20px] p-[1.5px] transition active:scale-95 ${legend ? "legend-border" : ""}`}
      style={legend ? { boxShadow: `0 0 22px -4px ${r.glow}` } : { background: item.equipped ? "#34d39999" : `${r.color}30` }}>
      <div className={`relative flex h-full flex-col items-center gap-1 rounded-[18.5px] px-2 pb-2.5 pt-3 text-center ${RANK[item.rarity] >= 2 ? "shine" : ""}`}
        style={{ background: `radial-gradient(120% 70% at 50% 100%, ${r.color}2e, transparent 70%), linear-gradient(#17171f, #101016)` }}>
        <span className="absolute inset-x-6 top-0 h-[2px] rounded-full" style={{ background: r.color, boxShadow: `0 0 10px ${r.glow}` }} />
        {item.is_new && !item.owned && <span className="absolute left-1.5 top-1.5 rounded-full bg-rose-500 px-1.5 text-[9px] font-black">NEW</span>}
        {item.featured && !item.owned && <span className="absolute right-1.5 top-1.5 rounded-full bg-amber-400 px-1.5 text-[9px] font-black text-black">-{FEATURED_OFF}%</span>}
        <div className="flex h-16 w-full items-center justify-center"><ItemArt category={item.category} style={item.style} /></div>
        <span className="line-clamp-1 text-[13px] font-semibold">{item.name}</span>
        <span className="-mt-1 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: r.color }}>{r.name}</span>
        <div className="mt-0.5"><PricePill item={item} /></div>
      </div>
    </button>
  );
}

/** Big featured card with rays behind the item. */
function Spotlight({ item, onClick }: { item: ShopItem; onClick: () => void }) {
  const r = RARITY[item.rarity];
  return (
    <button type="button" onClick={onClick} className="relative w-full overflow-hidden rounded-[26px] p-[1.5px] text-left active:scale-[0.98]"
      style={{ background: `linear-gradient(135deg, ${r.color}, transparent 40%, ${r.color}88)` }}>
      <div className="relative flex items-center gap-4 overflow-hidden rounded-[25px] p-4"
        style={{ background: `radial-gradient(80% 120% at 25% 50%, ${r.color}40, transparent 65%), #0f0f16` }}>
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
          <div className="rays absolute -inset-8 opacity-70" style={rays(r.color)} />
          <div className="relative" style={{ filter: `drop-shadow(0 0 16px ${r.glow})` }}>
            <ItemArt category={item.category} style={item.style} big />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <span className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black" style={{ background: r.color }}>{r.name}</span>
          <h3 className="mt-2 text-2xl font-black leading-tight">{item.name}</h3>
          <p className="text-xs text-zinc-400">{CATEGORIES.find(([k]) => k === item.category)?.[1].replace(/s$/, "")} · this week only</p>
          <div className="mt-2.5"><PricePill item={item} big /></div>
        </div>
      </div>
    </button>
  );
}

/** Full profile try-on: what you wear now, with this item swapped in. */
function TryOn({ item, all }: { item: ShopItem; all: ShopItem[] }) {
  const { profile } = useApp();
  const nm = profile.display_name ?? profile.username ?? "You";
  const wear = (c: ShopCategory) => c === item.category ? item : all.find((i) => i.category === c && i.equipped);
  const frame = wear("frame"), name = wear("name"), banner = wear("banner"), badge = wear("badge");
  return (
    <div className="w-full overflow-hidden rounded-2xl bg-[#101016] ring-1 ring-white/[0.08]">
      <div className="h-16" style={{ background: banner ? bannerBg(banner.style) : "linear-gradient(120deg, #1f1f2b, #15151d)" }} />
      <div className="-mt-8 flex flex-col items-center px-3 pb-3">
        {frame
          ? <ShopFrame style={frame.style} url={profile.avatar_url} name={nm} size={64} />
          : <FramedAvatar url={profile.avatar_url} name={nm} size={64} accent={profile.accent} frame={profile.show_frame} />}
        <div className="mt-1.5 text-lg">
          {name ? <ShopName style={name.style}>{nm}</ShopName> : <span className="font-bold">{nm}</span>}
          {badge && <span className="ml-1">{badge.style.emoji}</span>}
        </div>
        <div className="text-xs text-zinc-500">@{profile.username ?? ""}</div>
      </div>
    </div>
  );
}

function BuySheet({ item, gems, all, onClose, onDone }: { item: ShopItem; gems: number; all: ShopItem[]; onClose: () => void; onDone: () => void }) {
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
      <div className="relative mx-auto w-full max-w-lg overflow-hidden rounded-t-[28px] bg-[#13131a] p-5 pb-8 ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}
        style={{ backgroundImage: `radial-gradient(90% 50% at 50% 0%, ${r.color}33, transparent 70%)` }}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="relative flex h-28 w-full items-center justify-center">
            <div className="rays absolute left-1/2 top-1/2 -ml-28 -mt-28 h-56 w-56 opacity-60" style={rays(r.color)} />
            <div className="relative" style={{ filter: `drop-shadow(0 0 18px ${r.glow})` }}>
              <ItemArt category={item.category} style={item.style} big />
            </div>
          </div>
          <div>
            <h3 className="text-2xl font-black">{item.name}</h3>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: r.color }}>{r.name} · {CATEGORIES.find(([k]) => k === item.category)?.[1].replace(/s$/, "")}</p>
          </div>
          <p className="-mb-1 self-start text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Try it on</p>
          <TryOn item={item} all={all} />
        </div>
        <div className="mt-5">
          {item.owned ? (
            <Button className="w-full" variant={item.equipped ? "ghost" : "primary"} disabled={busy}
              onClick={() => run("equip_item", { p_category: item.category, p_key: item.equipped ? null : item.key })}>
              {item.equipped ? "Take off" : "Equip"}
            </Button>
          ) : (
            <Button className="w-full !py-3.5 text-base" disabled={busy || short > 0} onClick={() => run("buy_item", { p_key: item.key })}>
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
