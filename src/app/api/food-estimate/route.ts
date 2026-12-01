import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { serverSupabase } from "@/lib/supabase/server";
import { nameKey, type FoodPer100 } from "@/lib/food";

// Estimates calories and macros per 100 g for a typed food.
// Each food is sent to the AI once, then saved to the shared library for everyone.
export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  const clean = (name ?? "").trim().slice(0, 80);
  const key = nameKey(clean);
  if (!key) return NextResponse.json({ error: "Type a food name" }, { status: 400 });

  // 1. Already in the shared library?
  const { data: hit } = await sb.from("foods").select("*").is("owner_id", null).eq("name_key", key).maybeSingle();
  if (hit) return NextResponse.json({ food: hit, cached: true });

  // 2. Ask the AI (Google Gemini free tier).
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI is not set up yet. Add your own food with its values instead." }, { status: 503 });
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt =
    `Estimate nutrition per 100 grams for this food, as it is typically home-cooked or served in Pakistan ` +
    `unless the name says otherwise: "${clean}". Reply with JSON only: ` +
    `{"name": "<short clean English name>", "kcal_100g": number, "protein_100g": number, "carbs_100g": number, "fat_100g": number}. ` +
    `If it is not a food, reply {"error": "not a food"}.`;

  let food: FoodPer100;
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }),
      },
    );
    if (r.status === 429) {
      return NextResponse.json({ error: "Daily free AI limit reached. Add the food with its values yourself, or try later." }, { status: 429 });
    }
    if (!r.ok) throw new Error(`AI error ${r.status}`);
    const body = await r.json();
    const text = body?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const j = JSON.parse(text);
    if (j.error) return NextResponse.json({ error: "That doesn't look like a food" }, { status: 422 });
    const num = (v: unknown, max: number) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > max) throw new Error("bad value");
      return Math.round(n * 10) / 10;
    };
    food = {
      name: String(j.name || clean).slice(0, 80),
      kcal_100g: num(j.kcal_100g, 950), protein_100g: num(j.protein_100g, 100),
      carbs_100g: num(j.carbs_100g, 100), fat_100g: num(j.fat_100g, 100),
    };
  } catch {
    return NextResponse.json({ error: "Couldn't estimate that food. Try a simpler name, or add it yourself." }, { status: 502 });
  }

  // 3. Save to the shared library (server key: users can't write shared foods directly).
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data: saved } = await admin.from("foods")
    .insert({ ...food, name_key: key, source: "ai", owner_id: null })
    .select().maybeSingle();
  if (!saved) {
    // Someone saved the same food a moment ago: use theirs.
    const { data: again } = await sb.from("foods").select("*").is("owner_id", null).eq("name_key", key).maybeSingle();
    return NextResponse.json({ food: again ?? food, cached: !!again });
  }
  return NextResponse.json({ food: saved, cached: false });
}
