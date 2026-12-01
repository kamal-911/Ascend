// XP needed to reach level n = 100 * n * (n - 1).
export function xpForLevel(n: number) {
  return 100 * n * (n - 1);
}

export function levelFromXp(xp: number) {
  let n = 1;
  while (n < 50 && xpForLevel(n + 1) <= xp) n++;
  return n;
}

const TITLES: [number, string][] = [
  [50, "Grandmaster"], [45, "Legend"], [40, "Champion"], [35, "Master"], [30, "Elite"],
  [25, "Veteran"], [20, "Warrior"], [15, "Focused"], [10, "Disciplined"], [5, "Apprentice"], [1, "Recruit"],
];

export function titleFor(level: number) {
  return TITLES.find(([l]) => level >= l)![1];
}

export function hobbySlots(level: number) {
  if (level >= 20) return 5;
  if (level >= 10) return 4;
  if (level >= 3) return 3;
  return 2;
}

export function levelProgress(xp: number) {
  const level = levelFromXp(xp);
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  return { level, title: titleFor(level), from, to, pct: level >= 50 ? 1 : (xp - from) / (to - from) };
}
