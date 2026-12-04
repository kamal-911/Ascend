/** A treasure chest. state: locked (dim, padlock), ready (gold, glowing), open (lid up, light pouring out). */
export function ChestArt({ state, size = 96, tint = "#fbbf24" }: { state: "locked" | "ready" | "open"; size?: number; tint?: string }) {
  const wood = state === "locked" ? ["#3f3f46", "#27272a"] : ["#a2552a", "#6b3416"];
  const metal = state === "locked" ? "#71717a" : "#f5c542";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id={`cw-${state}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={wood[0]} /><stop offset="1" stopColor={wood[1]} /></linearGradient>
        <radialGradient id={`cl-${state}`} cx="0.5" cy="1" r="0.9"><stop offset="0" stopColor={tint} stopOpacity="0.95" /><stop offset="1" stopColor={tint} stopOpacity="0" /></radialGradient>
      </defs>
      {state === "open" && (
        <g>
          <path d="M22 50 L5 0 L95 0 L78 50 Z" fill={`url(#cl-${state})`} opacity="0.85" />
          {[...Array(7)].map((_, i) => <rect key={i} x={49} y={4} width="2" height="40" fill={tint} opacity="0.5" transform={`rotate(${(i - 3) * 16} 50 50)`} />)}
        </g>
      )}
      {/* open lid, tipped back behind the body */}
      {state === "open" && <path d="M18 52 L26 24 Q50 16 74 24 L82 52 Z" fill={`url(#cw-${state})`} stroke="#00000055" opacity="0.95" />}
      {state === "open" && <path d="M22 50 L28 28 Q50 21 72 28 L78 50 Z" fill="#00000055" />}
      {/* body */}
      <rect x="16" y="50" width="68" height="38" rx="5" fill={`url(#cw-${state})`} stroke="#00000055" />
      <rect x="16" y="64" width="68" height="5" fill={metal} opacity="0.9" />
      <rect x="22" y="50" width="6" height="38" fill={metal} opacity="0.85" />
      <rect x="72" y="50" width="6" height="38" fill={metal} opacity="0.85" />
      {/* lid */}
      {state !== "open" && <path d="M16 52 L16 40 Q50 22 84 40 L84 52 Z" fill={`url(#cw-${state})`} stroke="#00000055" />}
      {/* lock */}
      {state !== "open" && <rect x="44" y="48" width="12" height="14" rx="2.5" fill={metal} stroke="#00000066" />}
      {state === "locked" && <path d="M46 48 v-4 a4 4 0 0 1 8 0 v4" fill="none" stroke={metal} strokeWidth="2.5" />}
      {state !== "open" && <circle cx="50" cy="55" r="1.8" fill="#00000088" />}
    </svg>
  );
}
