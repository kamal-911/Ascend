// Mifflin-St Jeor estimate. Only a suggestion: the user can edit their target.
export function suggestCalories(o: {
  gender: "male" | "female"; kg: number; heightCm: number; birthYear: number;
  activity: "low" | "moderate" | "high"; goal: "lose" | "maintain" | "gain";
}) {
  const age = new Date().getFullYear() - o.birthYear;
  const bmr = 10 * o.kg + 6.25 * o.heightCm - 5 * age + (o.gender === "male" ? 5 : -161);
  const factor = { low: 1.375, moderate: 1.55, high: 1.725 }[o.activity];
  const adjust = { lose: -500, maintain: 0, gain: 300 }[o.goal];
  return Math.max(1200, Math.round((bmr * factor + adjust) / 50) * 50);
}
