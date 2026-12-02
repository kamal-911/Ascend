"use client";

import { useEffect, useState } from "react";

const COLORS = ["#f5c542", "#7c83ff", "#c58bff", "#33d1a7", "#ff7a59", "#ffffff"];

/** A short burst of confetti, shown once per id (e.g. once per Perfect Day). */
export function Confetti({ id }: { id: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(`confetti:${id}`)) return;
      localStorage.setItem(`confetti:${id}`, "1");
    } catch { /* storage blocked: still celebrate */ }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setOn(true);
    const t = setTimeout(() => setOn(false), 3200);
    return () => clearTimeout(t);
  }, [id]);
  if (!on) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {Array.from({ length: 70 }, (_, i) => {
        const left = (i * 37) % 100, delay = (i % 10) * 0.08, dur = 1.8 + (i % 7) * 0.18, w = 6 + (i % 3) * 2;
        return (
          <span key={i} className="absolute top-[-20px] rounded-sm"
            style={{ left: `${left}%`, width: w, height: w * 1.6, background: COLORS[i % COLORS.length],
              animation: `fall ${dur}s cubic-bezier(0.3,0.6,0.5,1) ${delay}s forwards` }} />
        );
      })}
    </div>
  );
}
