// Medal catalogue. Keys and thresholds match supabase/migrations/0002_streaks_medals.sql.

export type MedalDef = {
  key: string; name: string; icon: string; about: string; unit: string; thresholds: number[];
  streak?: string;
};

export const STREAK_TIERS = [7, 14, 30, 60, 100, 365];

export const MEDALS: MedalDef[] = [
  { key: "streak_salah", streak: "salah", name: "Steadfast", icon: "🕌", about: "All 5 prayers on time, day after day", unit: "days", thresholds: STREAK_TIERS },
  { key: "streak_deep_work", streak: "deep_work", name: "Locked In", icon: "🎯", about: "Hit your deep work target every day", unit: "days", thresholds: STREAK_TIERS },
  { key: "streak_sleep", streak: "sleep", name: "Night Owl Tamer", icon: "🌙", about: "Asleep on time, night after night", unit: "days", thresholds: STREAK_TIERS },
  { key: "streak_gym", streak: "gym", name: "Iron Will", icon: "🏋️", about: "Gym every day (Sunday rest counts)", unit: "days", thresholds: STREAK_TIERS },
  { key: "streak_diet", streak: "diet", name: "Clean Fuel", icon: "🥗", about: "3 meals logged and calories on your goal", unit: "days", thresholds: STREAK_TIERS },
  { key: "streak_perfect", streak: "perfect", name: "Flawless", icon: "💎", about: "Perfect Days in a row", unit: "days", thresholds: STREAK_TIERS },
  { key: "fajr_warrior", name: "Fajr Warrior", icon: "🌅", about: "Fajr prayed on time or in jamaat", unit: "times", thresholds: [30, 100, 365] },
  { key: "deep_diver", name: "Deep Diver", icon: "🌊", about: "Total deep work hours", unit: "hours", thresholds: [100, 500, 1000] },
  { key: "marathon_mind", name: "Marathon Mind", icon: "🧠", about: "Most deep work minutes in one day", unit: "min", thresholds: [360, 480, 600] },
  { key: "unison_hero", name: "Unison Hero", icon: "🤝", about: "Team challenges completed", unit: "wins", thresholds: [5, 20, 50] },
  { key: "rival_slayer", name: "Rival Slayer", icon: "⚔️", about: "Rival weeks won", unit: "wins", thresholds: [5, 15, 40] },
  { key: "comeback", name: "Comeback", icon: "🔄", about: "Break a bad streak of 3 or more days", unit: "comebacks", thresholds: [1, 5, 15] },
  { key: "season_podium", name: "Season Podium", icon: "🏆", about: "Top 3 in a monthly season. Silver: 3 podiums. Gold: 3 season wins.", unit: "podiums", thresholds: [1, 3, 3] },
];

export const MEDAL_BY_KEY = Object.fromEntries(MEDALS.map((m) => [m.key, m]));

const STREAK_TIER_NAMES = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Legend"];
const MILESTONE_TIER_NAMES = ["Bronze", "Silver", "Gold"];
const TIER_COLORS = ["#cd7f32", "#c0c7d1", "#f5c542", "#7fe3e0", "#9ecbff", "#ff6bd6"];

export function tierName(def: MedalDef, tier: number) {
  return (def.thresholds.length === 6 ? STREAK_TIER_NAMES : MILESTONE_TIER_NAMES)[tier - 1] ?? "";
}

export function tierColor(def: MedalDef, tier: number) {
  if (tier < 1) return "#3f3f46";
  // Milestones use the first three colors: bronze, silver, gold.
  return TIER_COLORS[Math.min(tier, def.thresholds.length) - 1];
}

export function medalTitle(key: string | null, tier: number | null) {
  const def = key ? MEDAL_BY_KEY[key] : null;
  return def && tier ? `${def.name} · ${tierName(def, tier)}` : null;
}

export const STREAK_LABELS: Record<string, string> = {
  salah: "Salah", deep_work: "Deep work", sleep: "Sleep", gym: "Gym", diet: "Diet", perfect: "Perfect Day",
};

export type Medal = { user_id: string; key: string; tier: number; value: number; earned_at: string; upgraded_at: string; pinned: boolean };
export type StreakRow = { category: string; current: number; best: number; yesterday: string; rescue: number; freezes: number };

// Level unlocks (enforced in the database too).
export const ACCENTS: Record<string, string> = {
  indigo: "#6366f1", emerald: "#10b981", rose: "#f43f5e", amber: "#f59e0b",
  sky: "#0ea5e9", violet: "#8b5cf6", orange: "#f97316", teal: "#14b8a6",
};
export const UNLOCK = { accent: 5, frame: 10, title: 25, goldName: 30 };
