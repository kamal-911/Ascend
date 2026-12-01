export type FoodPer100 = {
  id?: string; name: string; kcal_100g: number; protein_100g: number; carbs_100g: number; fat_100g: number;
  source?: "ai" | "custom";
};

export function nameKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

export function forGrams(f: FoodPer100, grams: number) {
  const k = grams / 100;
  return {
    kcal: Math.round(f.kcal_100g * k),
    protein: Math.round(f.protein_100g * k * 10) / 10,
    carbs: Math.round(f.carbs_100g * k * 10) / 10,
    fat: Math.round(f.fat_100g * k * 10) / 10,
  };
}
