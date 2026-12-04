export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export const RARITY: Record<Rarity, { name: string; color: string; glow: string }> = {
  common:    { name: "Common",    color: "#c9ced6", glow: "rgba(201,206,214,0.45)" },
  uncommon:  { name: "Uncommon",  color: "#4ade80", glow: "rgba(74,222,128,0.5)" },
  rare:      { name: "Rare",      color: "#60a5fa", glow: "rgba(96,165,250,0.55)" },
  epic:      { name: "Epic",      color: "#c084fc", glow: "rgba(192,132,252,0.6)" },
  legendary: { name: "Legendary", color: "#fbbf24", glow: "rgba(251,191,36,0.7)" },
};

/** chest_status() row. reward_* are set once opened. */
export type ChestStatus = {
  rings_closed: number; unlocked: boolean; opened: boolean; pity: number;
  rarity: Rarity | null; reward_kind: "points" | "gems" | "freeze" | "item" | null; amount: number | null; item_name: string | null;
};

export function rewardText(c: Pick<ChestStatus, "reward_kind" | "amount" | "item_name">) {
  switch (c.reward_kind) {
    case "points": return `+${c.amount} points`;
    case "gems": return `+${c.amount} gems`;
    case "freeze": return "Streak freeze";
    case "item": return c.item_name ?? "New item";
    default: return "";
  }
}

export type Quest = {
  slot: number; tier: "easy" | "medium" | "hard"; key: string; title: string; icon: string;
  progress: number; goal: number; done: boolean; href: string;
};

export const QUEST_GEMS = 10;
export const QUEST_BONUS_PTS = 15;
