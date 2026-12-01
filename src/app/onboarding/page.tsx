"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppProvider, useApp } from "@/components/AppProvider";
import { GymPicker } from "@/components/GymPicker";
import { Avatar, Button, Card, ErrorText, Input, Label, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { uploadAvatar } from "@/lib/avatar";
import { METHODS } from "@/lib/prayer";
import { suggestCalories } from "@/lib/calories";

function Onboarding() {
  const router = useRouter();
  const { user, profile, today } = useApp();
  const [f, setF] = useState({
    username: "", display_name: "", bio: "", gender: "" as "" | "male" | "female",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Karachi",
    city: "", lat: null as number | null, lng: null as number | null,
    prayer_method: "Karachi", asr_school: "Hanafi",
    gym_id: null as string | null,
    deep_work_hours: "4", sleep_by: "00:00", wind_down_at: "22:30", gym_start: "21:00", gym_end: "22:30",
    height_cm: "", birth_year: "", weight: "", goal: "maintain", activity: "moderate", calorie_target: "",
  });
  const [avatar, setAvatar] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  function locate() {
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, lat: p.coords.latitude, lng: p.coords.longitude })),
      () => setError("Location is needed to calculate prayer times. Allow it and try again."),
    );
  }

  function suggest() {
    if (!f.gender || !f.weight || !f.height_cm || !f.birth_year) {
      return setError("Fill gender, weight, height and birth year to get a suggestion");
    }
    setError(null);
    setF({ ...f, calorie_target: String(suggestCalories({
      gender: f.gender, kg: Number(f.weight), heightCm: Number(f.height_cm), birthYear: Number(f.birth_year),
      activity: f.activity as "low", goal: f.goal as "lose",
    })) });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const username = f.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return setError("Username: 3-20 letters, numbers or _");
    if (!f.gender) return setError("Pick your gender");
    if (f.lat === null) return setError("Tap 'Use my location' for prayer times");
    setBusy(true);
    try {
      const sb = supabase();
      const avatar_url = avatar ? await uploadAvatar(user.id, avatar) : profile.avatar_url;
      const { error: pe } = await sb.from("profiles").update({
        username, display_name: f.display_name.trim() || username, bio: f.bio.trim() || null,
        gender: f.gender, avatar_url,
      }).eq("id", user.id);
      if (pe) throw new Error(pe.message.includes("duplicate") ? "That username is taken" : pe.message);
      const { error: se } = await sb.from("settings").update({
        timezone: f.timezone, city: f.city.trim() || null, lat: f.lat, lng: f.lng,
        prayer_method: f.prayer_method, asr_school: f.asr_school, gym_id: f.gym_id,
        deep_work_target_min: Math.round(Number(f.deep_work_hours) * 60),
        sleep_by: f.sleep_by, wind_down_at: f.wind_down_at, gym_start: f.gym_start, gym_end: f.gym_end,
        height_cm: f.height_cm ? Number(f.height_cm) : null, birth_year: f.birth_year ? Number(f.birth_year) : null,
        goal: f.goal, activity: f.activity, calorie_target: f.calorie_target ? Number(f.calorie_target) : null,
      }).eq("user_id", user.id);
      if (se) throw new Error(se.message);
      if (f.weight) await sb.from("weight_logs").upsert({ user_id: user.id, day: today, kg: Number(f.weight) });
      const { error: oe } = await sb.from("profiles").update({ onboarded: true }).eq("id", user.id);
      if (oe) throw new Error(oe.message);
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <h1 className="mb-1 text-3xl font-bold">Set up your profile</h1>
      <p className="mb-6 text-zinc-400">Everything except your profile and points stays private to you.</p>
      <form onSubmit={save} className="space-y-4">
        <Card className="space-y-3">
          <h2 className="font-semibold">1. Profile (public)</h2>
          <div className="flex items-center gap-3">
            <Avatar url={avatar ? URL.createObjectURL(avatar) : profile.avatar_url} name={f.username || "?"} size={56} />
            <input type="file" accept="image/*" onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} className="text-sm" />
          </div>
          <div><Label>Username</Label><Input value={f.username} onChange={set("username")} placeholder="mehmood" required /></div>
          <div><Label>Display name</Label><Input value={f.display_name} onChange={set("display_name")} placeholder="Mehmood Kamal" /></div>
          <div><Label>Bio</Label><Input value={f.bio} onChange={set("bio")} maxLength={200} placeholder="One line about you" /></div>
          <div><Label>Gender (shown on profile)</Label>
            <Select value={f.gender} onChange={set("gender")} required>
              <option value="">Choose…</option><option value="male">Male</option><option value="female">Female</option>
            </Select>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">2. Location and prayer times (private)</h2>
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" onClick={locate}>Use my location</Button>
            <span className="text-sm text-zinc-400">{f.lat !== null ? "✓ Location set" : "Not set"}</span>
          </div>
          <div><Label>City</Label><Input value={f.city} onChange={set("city")} placeholder="Islamabad" /></div>
          <div><Label>Timezone</Label><Input value={f.timezone} onChange={set("timezone")} /></div>
          <div><Label>Calculation method</Label>
            <Select value={f.prayer_method} onChange={set("prayer_method")}>
              {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <div><Label>Asr</Label>
            <Select value={f.asr_school} onChange={set("asr_school")}>
              <option value="Hanafi">Hanafi</option><option value="Shafi">Shafi, Maliki, Hanbali</option>
            </Select>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">3. Gym</h2>
          <GymPicker teamId={profile.team_id!} value={f.gym_id} onChange={(id) => setF({ ...f, gym_id: id })} />
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">4. Targets (private, change any time)</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Deep work (hours)</Label><Input type="number" step="0.5" min="0.5" max="16" value={f.deep_work_hours} onChange={set("deep_work_hours")} /></div>
            <div><Label>Asleep by</Label><Input type="time" value={f.sleep_by} onChange={set("sleep_by")} /></div>
            <div><Label>Wind-down at</Label><Input type="time" value={f.wind_down_at} onChange={set("wind_down_at")} /></div>
            <div />
            <div><Label>Gym from</Label><Input type="time" value={f.gym_start} onChange={set("gym_start")} /></div>
            <div><Label>Gym to</Label><Input type="time" value={f.gym_end} onChange={set("gym_end")} /></div>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">5. Body and calories (private)</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Weight (kg)</Label><Input type="number" step="0.1" value={f.weight} onChange={set("weight")} /></div>
            <div><Label>Height (cm)</Label><Input type="number" value={f.height_cm} onChange={set("height_cm")} /></div>
            <div><Label>Birth year</Label><Input type="number" value={f.birth_year} onChange={set("birth_year")} /></div>
            <div><Label>Goal</Label>
              <Select value={f.goal} onChange={set("goal")}>
                <option value="lose">Lose weight</option><option value="maintain">Maintain</option><option value="gain">Gain weight</option>
              </Select>
            </div>
            <div><Label>Activity</Label>
              <Select value={f.activity} onChange={set("activity")}>
                <option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option>
              </Select>
            </div>
            <div><Label>Daily calories</Label><Input type="number" value={f.calorie_target} onChange={set("calorie_target")} placeholder="e.g. 2200" /></div>
          </div>
          <Button type="button" variant="ghost" onClick={suggest}>Suggest my calories</Button>
        </Card>

        <ErrorText error={error} />
        <Button className="w-full" disabled={busy}>{busy ? "Saving…" : "Start"}</Button>
        <p className="text-center text-xs text-zinc-500">You can add custom hobbies from the Track tab.</p>
      </form>
    </main>
  );
}

export default function OnboardingPage() {
  return <AppProvider stage="onboarding"><Onboarding /></AppProvider>;
}
