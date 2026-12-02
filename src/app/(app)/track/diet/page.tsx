"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { DIET_PTS, dietMet, dietRule } from "@/lib/goals";
import { Button, Card, DayPicker, ErrorText, Input, Label, PageTitle, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { forGrams, nameKey, type FoodPer100 } from "@/lib/food";

type Meal = { id: string; meal: string; food_name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number };
const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

export default function Diet() {
  const { user, settings, today } = useApp();
  const [day, setDay] = useState(today);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [myFoods, setMyFoods] = useState<FoodPer100[]>([]);
  const [q, setQ] = useState({ name: "", grams: "", meal: "lunch" as string });
  const [found, setFound] = useState<FoodPer100 | null>(null);
  const [custom, setCustom] = useState<FoodPer100 | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: m }, { data: f }] = await Promise.all([
      sb.from("meal_logs").select("*").eq("day", day).order("created_at"),
      sb.from("foods").select("*").eq("owner_id", user.id).order("name"),
    ]);
    setMeals(m ?? []);
    setMyFoods(f ?? []);
  }, [day, user.id]);
  useEffect(() => { load(); }, [load]);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setFound(null); setCustom(null);
    const key = nameKey(q.name);
    if (!key) return;
    const mine = myFoods.find((f) => nameKey(f.name) === key);
    if (mine) return setFound(mine);
    setBusy(true);
    const r = await fetch("/api/food-estimate", { method: "POST", body: JSON.stringify({ name: q.name }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setError(j.error);
    setFound(j.food);
  }

  async function log(food: FoodPer100) {
    setError(null);
    const grams = Number(q.grams);
    if (!grams || grams <= 0) return setError("Enter the weight in grams");
    const v = forGrams(food, grams);
    const { error } = await supabase().from("meal_logs").insert({
      day, meal: q.meal, food_id: food.id ?? null, food_name: food.name, grams, ...v,
    });
    if (error) return setError(error.message);
    setFound(null); setCustom(null); setQ({ ...q, name: "", grams: "" });
    load();
  }

  async function saveCustom() {
    if (!custom) return;
    setError(null);
    const { data, error } = await supabase().from("foods").insert({
      owner_id: user.id, source: "custom", name: custom.name.trim(), name_key: nameKey(custom.name),
      kcal_100g: custom.kcal_100g, protein_100g: custom.protein_100g, carbs_100g: custom.carbs_100g, fat_100g: custom.fat_100g,
    }).select().single();
    if (error) return setError(error.message.includes("duplicate") ? "You already saved a food with that name" : error.message);
    await log(data);
  }

  async function remove(id: string) {
    await supabase().from("meal_logs").delete().eq("id", id);
    load();
  }

  const totals = meals.reduce((a, m) => ({
    kcal: a.kcal + Number(m.kcal), protein: a.protein + Number(m.protein), carbs: a.carbs + Number(m.carbs), fat: a.fat + Number(m.fat),
  }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  const target = settings.calorie_target;
  const grams = Number(q.grams) || 0;
  const mealCount = new Set(meals.map((m) => m.meal)).size;
  const rule = dietRule(settings.goal, target);
  const met = dietMet(settings.goal, target, totals.kcal, mealCount);

  return (
    <div className="space-y-4">
      <PageTitle title="Diet" back="/" />
      <DayPicker today={today} value={day} onChange={setDay} />

      <Card>
        <div className="flex items-end justify-between">
          <p className="text-3xl font-bold">{Math.round(totals.kcal)}<span className="ml-1 text-sm text-zinc-400">{target ? `/ ${target} kcal` : "kcal"}</span></p>
          <p className="text-sm text-zinc-400">{mealCount}/3 meals</p>
        </div>
        <p className="mt-1 text-sm text-zinc-400">
          Protein {Math.round(totals.protein)} g · Carbs {Math.round(totals.carbs)} g · Fat {Math.round(totals.fat)} g
        </p>
        {rule ? (
          <p className={`mt-3 rounded-xl px-3 py-2 text-sm font-medium ${met ? "bg-emerald-400/10 text-emerald-300" : "bg-white/[0.05] text-zinc-300"}`}>
            {met ? `✓ On target · +${DIET_PTS} pts` : `${rule} across 3+ meals for +${DIET_PTS} pts`}
          </p>
        ) : (
          <p className="mt-2 text-xs text-amber-300">Set your goal and calorie target in Settings to earn diet points.</p>
        )}
      </Card>

      <Card>
        <form onSubmit={lookup} className="space-y-3">
          <p className="font-semibold">Add food</p>
          <Input value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} placeholder="e.g. chicken biryani" list="myfoods" />
          <datalist id="myfoods">{myFoods.map((f) => <option key={f.id} value={f.name} />)}</datalist>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Grams</Label><Input type="number" value={q.grams} onChange={(e) => setQ({ ...q, grams: e.target.value })} placeholder="350" /></div>
            <div><Label>Meal</Label>
              <Select value={q.meal} onChange={(e) => setQ({ ...q, meal: e.target.value })}>
                {MEALS.map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
              </Select>
            </div>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" disabled={busy || !q.name.trim()}>{busy ? "Estimating…" : "Look up"}</Button>
            <Button type="button" variant="ghost" onClick={() => setCustom({ name: q.name, kcal_100g: 0, protein_100g: 0, carbs_100g: 0, fat_100g: 0 })}>
              Enter my own values
            </Button>
          </div>
        </form>

        {found && (
          <div className="mt-3 rounded-xl bg-white/[0.05] p-3 text-sm">
            <p className="font-semibold">{found.name} <span className="text-xs text-zinc-400">{found.source === "custom" ? "(your food)" : "(estimate)"}</span></p>
            <p className="text-zinc-400">Per 100 g: {found.kcal_100g} kcal · P {found.protein_100g} · C {found.carbs_100g} · F {found.fat_100g}</p>
            {grams > 0 && <p className="mt-1">For {grams} g: <b>{forGrams(found, grams).kcal} kcal</b></p>}
            <div className="mt-2 flex gap-2">
              <Button type="button" onClick={() => log(found)}>Add to {q.meal}</Button>
              <Button type="button" variant="ghost" onClick={() => setCustom({ ...found, id: undefined })}>Adjust values</Button>
            </div>
          </div>
        )}

        {custom && (
          <div className="mt-3 space-y-2 rounded-xl bg-white/[0.05] p-3 text-sm">
            <p className="font-semibold">Save as your own food (per 100 g)</p>
            <Input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Name" />
            <div className="grid grid-cols-4 gap-2">
              {(["kcal_100g", "protein_100g", "carbs_100g", "fat_100g"] as const).map((k) => (
                <div key={k}><Label>{k.split("_")[0]}</Label>
                  <Input type="number" step="0.1" value={custom[k]} onChange={(e) => setCustom({ ...custom, [k]: Number(e.target.value) })} />
                </div>
              ))}
            </div>
            <Button type="button" onClick={saveCustom}>Save and add</Button>
          </div>
        )}
        <ErrorText error={error} />
      </Card>

      {MEALS.map((m) => {
        const items = meals.filter((x) => x.meal === m);
        if (!items.length) return null;
        return (
          <Card key={m}>
            <p className="mb-1 font-semibold capitalize">{m}</p>
            <ul className="divide-y divide-white/5 text-sm">
              {items.map((x) => (
                <li key={x.id} className="flex items-center justify-between py-2">
                  <span>{x.food_name} · {x.grams} g</span>
                  <span className="flex items-center gap-3 text-zinc-400">{Math.round(x.kcal)} kcal
                    <button onClick={() => remove(x.id)} className="text-xs text-zinc-500">✕</button>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      <p className="text-xs text-zinc-500">AI values are estimates; home cooking varies. Save your own food to fix a value for good.</p>
    </div>
  );
}
