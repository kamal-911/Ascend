export type League = "bronze" | "silver" | "gold" | "platinum" | "diamond";
export const LEAGUES: League[] = ["bronze", "silver", "gold", "platinum", "diamond"];

export const LEAGUE_STYLE: Record<League, { name: string; a: string; b: string; ink: string }> = {
  bronze:   { name: "Bronze",   a: "#e0a26b", b: "#8a4f24", ink: "#f3c9a1" },
  silver:   { name: "Silver",   a: "#eef2f6", b: "#8d99a6", ink: "#e6ebf0" },
  gold:     { name: "Gold",     a: "#ffe08a", b: "#c98b0e", ink: "#ffd76a" },
  platinum: { name: "Platinum", a: "#b8fff4", b: "#3aa89b", ink: "#9ef2e6" },
  diamond:  { name: "Diamond",  a: "#cfe0ff", b: "#5b7cff", ink: "#b6cbff" },
};

/** league_status() row. stay = points needed to avoid dropping (null in Bronze); up = points to move up (null in Diamond). */
export type LeagueStatus = {
  league: League; week_start: string; week_pts: number; stay: number | null; up: number | null;
  last_result: "promoted" | "demoted" | "stayed" | null;
};
