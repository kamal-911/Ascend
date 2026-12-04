"use client";

import { Avatar } from "@/components/ui";
import { bannerBg, conic, gradient, type ItemStyle, type ShopCategory } from "@/lib/shop";

/** Avatar inside a shop frame. */
export function ShopFrame({ style, url, name, size = 56 }: { style: ItemStyle; url: string | null; name: string; size?: number }) {
  const pad = Math.max(2, Math.round(size / 18));
  const glow = (style.c ?? ["#6366f1"])[0];
  return (
    <div className="relative rounded-full" style={{ width: size, height: size }}>
      <div className={`absolute inset-0 rounded-full ${style.anim === "spin" ? "frame-spin" : style.anim === "pulse" ? "frame-pulse" : ""}`}
        style={{ background: conic(style.c), boxShadow: `0 0 ${size / 3.5}px ${glow}88` }} />
      <div className="absolute rounded-full bg-black" style={{ inset: pad }} />
      <div className="absolute" style={{ inset: pad * 2 }}>
        <Avatar url={url} name={name} size={size - pad * 4} />
      </div>
    </div>
  );
}

/** A name in a shop color. */
export function ShopName({ style, children, className = "" }: { style: ItemStyle; children: React.ReactNode; className?: string }) {
  return (
    <span className={`bg-clip-text font-bold text-transparent ${style.anim === "shimmer" ? "name-shimmer" : ""} ${className}`}
      style={{ backgroundImage: gradient(style.c, 90), backgroundSize: style.anim === "shimmer" ? "200% 100%" : undefined }}>
      {children}
    </span>
  );
}

/** Small preview of the perfect-day effect. */
function EffectArt({ style }: { style: ItemStyle }) {
  const c = style.c ?? ["#f5c542", "#7c83ff", "#f43f5e"];
  const glyph = { confetti: null, fireworks: "✦", petals: "❀", stars: "★" }[style.kind ?? "confetti"];
  const spots = [[18, 20, -20], [70, 14, 30], [40, 42, 10], [82, 56, -40], [14, 66, 50], [56, 74, -10], [30, 86, 25], [76, 86, 60]];
  return (
    <div className="relative h-full w-full">
      {spots.map(([x, y, r], i) => (
        <span key={i} className="absolute" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)`, color: c[i % c.length], fontSize: 13 }}>
          {glyph ?? <span className="block h-2.5 w-1.5 rounded-[1px]" style={{ background: c[i % c.length] }} />}
        </span>
      ))}
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold tracking-wide text-white/90">PERFECT</span>
    </div>
  );
}

/** Square preview tile used in the grid and the buy sheet. */
export function ItemArt({ category, style, big }: { category: ShopCategory; style: ItemStyle; big?: boolean }) {
  const s = big ? 96 : 56;
  switch (category) {
    case "frame":
      return <ShopFrame style={style} url={null} name="You" size={s} />;
    case "name":
      return <ShopName style={style} className={big ? "text-3xl" : "text-lg"}>Name</ShopName>;
    case "banner":
      return <div className="rounded-xl ring-1 ring-white/10" style={{ width: big ? 220 : 96, height: big ? 90 : 48, background: bannerBg(style) }} />;
    case "badge":
      return <span style={{ fontSize: big ? 64 : 36, lineHeight: 1 }}>{style.emoji ?? "⭐"}</span>;
    case "effect":
      return <div className="overflow-hidden rounded-xl bg-white/[0.04]" style={{ width: big ? 200 : 96, height: big ? 110 : 56 }}><EffectArt style={style} /></div>;
  }
}
