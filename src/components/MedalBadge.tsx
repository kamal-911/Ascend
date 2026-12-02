import { useId } from "react";
import { type MedalDef } from "@/lib/medals";

// Metal for each tier: [light, mid, dark]. Milestone medals use the first three.
const METALS: [string, string, string][] = [
  ["#f3c29a", "#c27a3f", "#6e3b17"], // bronze
  ["#ffffff", "#c3cad6", "#6b7483"], // silver
  ["#fff3b0", "#f2c230", "#9a6a05"], // gold
  ["#f2fffd", "#9fe8e1", "#3d8f8a"], // platinum
  ["#f1fbff", "#8fd3ff", "#2f6fd6"], // diamond
  ["#ffd6fb", "#ff5fd2", "#7a2bd9"], // legend
];
const RIBBONS = ["#8a4a22", "#5a6475", "#b4860b", "#2f7d78", "#2457b3", "#6a22c2"];

/** Medal artwork: ribbon, metallic coin, icon and tier pips. tier 0 = locked. */
export function MedalBadge({ def, tier, size = 56, shine = false }: { def: MedalDef; tier: number; size?: number; shine?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const t = Math.min(tier, def.thresholds.length === 6 ? 6 : 3);
  const [l, m, d] = t ? METALS[t - 1] : ["#4a4a52", "#2c2c33", "#18181c"];
  const ribbon = t ? RIBBONS[t - 1] : "#2a2a30";
  return (
    <div className={`relative shrink-0 ${shine && t ? "shine rounded-full" : ""}`} style={{ width: size, height: size * 1.12 }}>
      <svg viewBox="0 0 100 112" width={size} height={size * 1.12} aria-label={def.name}>
        <defs>
          <radialGradient id={`c${uid}`} cx="35%" cy="28%" r="80%">
            <stop offset="0" stopColor={l} /><stop offset="0.5" stopColor={m} /><stop offset="1" stopColor={d} />
          </radialGradient>
          <linearGradient id={`r${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={d} /><stop offset="0.5" stopColor={m} /><stop offset="1" stopColor={d} />
          </linearGradient>
        </defs>
        {/* ribbon tails */}
        <path d="M30 70 L18 108 L32 100 L40 110 L48 76 Z" fill={ribbon} opacity={t ? 1 : 0.6} />
        <path d="M70 70 L82 108 L68 100 L60 110 L52 76 Z" fill={ribbon} opacity={t ? 0.85 : 0.5} />
        {/* coin */}
        <circle cx="50" cy="48" r="44" fill={`url(#r${uid})`} />
        <circle cx="50" cy="48" r="38" fill={`url(#c${uid})`} />
        <circle cx="50" cy="48" r="31" fill="none" stroke={l} strokeOpacity={t ? 0.55 : 0.15} strokeWidth="1.5" strokeDasharray="2 3" />
        <ellipse cx="38" cy="30" rx="16" ry="7" fill="#fff" opacity={t ? 0.25 : 0.05} transform="rotate(-25 38 30)" />
        {/* icon */}
        <text x="50" y="60" textAnchor="middle" fontSize="34" style={{ filter: t ? "drop-shadow(0 2px 2px rgba(0,0,0,.35))" : "grayscale(1)", opacity: t ? 1 : 0.35 }}>{def.icon}</text>
        {/* tier pips */}
        {t > 0 && Array.from({ length: t }, (_, i) => (
          <circle key={i} cx={50 + (i - (t - 1) / 2) * 7} cy="86" r="2.6" fill={l} stroke={d} strokeWidth="0.8" />
        ))}
        {t === 0 && (
          <g transform="translate(50 86)" opacity="0.7">
            <rect x="-6" y="-3" width="12" height="9" rx="2" fill="#71717a" />
            <path d="M-3.5 -3 v-3 a3.5 3.5 0 0 1 7 0 v3" fill="none" stroke="#71717a" strokeWidth="1.8" />
          </g>
        )}
      </svg>
    </div>
  );
}
