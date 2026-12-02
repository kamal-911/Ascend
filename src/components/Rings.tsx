"use client";

import { useEffect, useState } from "react";

export type Ring = { label: string; value: number; color: string; detail: string };

/** Concentric progress rings, drawn in on load. value is 0..1. */
export function Rings({ rings, size = 168, children }: { rings: Ring[]; size?: number; children?: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 60); return () => clearTimeout(t); }, []);
  const stroke = size / 13, gap = 3.5;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90">
        {rings.map((r, i) => {
          const rad = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * rad;
          const p = Math.max(0, Math.min(1, r.value));
          return (
            <g key={r.label}>
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeOpacity={0.16} strokeWidth={stroke} />
              <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke={r.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={c} strokeDashoffset={shown ? c * (1 - p) : c}
                style={{ transition: `stroke-dashoffset 1.1s cubic-bezier(0.2,0.8,0.2,1) ${i * 0.09}s`, filter: p >= 1 ? `drop-shadow(0 0 5px ${r.color})` : undefined }}>
                <title>{`${r.label}: ${r.detail}`}</title>
              </circle>
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
