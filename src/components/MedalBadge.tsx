import { type MedalDef, tierColor } from "@/lib/medals";

/** Round medal coin. tier 0 = locked. */
export function MedalBadge({ def, tier, size = 56 }: { def: MedalDef; tier: number; size?: number }) {
  const c = tierColor(def, tier);
  return (
    <div className="relative flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size, height: size,
        background: tier ? `radial-gradient(circle at 30% 25%, ${c}55, ${c}22 60%, #18181b)` : "#18181b",
        boxShadow: tier ? `0 0 0 2px ${c}, 0 0 14px ${c}55` : "0 0 0 2px #3f3f46",
        filter: tier ? undefined : "grayscale(1)", opacity: tier ? 1 : 0.45,
      }}>
      <span style={{ fontSize: size * 0.45 }}>{def.icon}</span>
      {tier > 0 && (
        <span className="absolute -bottom-1 rounded-full px-1.5 text-[10px] font-bold text-black" style={{ background: c }}>
          {tier}
        </span>
      )}
    </div>
  );
}
