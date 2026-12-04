import { LEAGUE_STYLE, type League } from "@/lib/leagues";

/** Shield emblem; more points on the crest as the league rises. */
export function LeagueEmblem({ league, size = 56 }: { league: League; size?: number }) {
  const s = LEAGUE_STYLE[league];
  const id = `lg-${league}`;
  const gems = { bronze: 0, silver: 1, gold: 2, platinum: 3, diamond: 4 }[league];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label={`${s.name} league`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={s.a} /><stop offset="1" stopColor={s.b} />
        </linearGradient>
      </defs>
      <path d="M32 4 L56 13 V31 C56 46 45 56 32 60 C19 56 8 46 8 31 V13 Z" fill={`url(#${id})`} stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
      <path d="M32 11 L50 18 V31 C50 42 42 50 32 53 C22 50 14 42 14 31 V18 Z" fill="rgba(0,0,0,0.22)" />
      <path d="M32 20 L35.5 28 L44 28.6 L37.5 34 L39.6 42.4 L32 37.8 L24.4 42.4 L26.5 34 L20 28.6 L28.5 28 Z" fill="rgba(255,255,255,0.92)" />
      {Array.from({ length: gems }).map((_, i) => (
        <circle key={i} cx={32 + (i - (gems - 1) / 2) * 7} cy="49" r="2.2" fill="#fff" opacity="0.9" />
      ))}
    </svg>
  );
}
