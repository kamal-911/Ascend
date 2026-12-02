"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { GymPicker } from "@/components/GymPicker";
import { Unlocks } from "@/components/Unlocks";
import { PushSettings } from "@/components/PushSettings";
import { Avatar, Button, Card, ErrorText, Input, Label, PageTitle, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { uploadAvatar } from "@/lib/avatar";
import { METHODS } from "@/lib/prayer";
import { suggestCalories } from "@/lib/calories";

export default function SettingsPage() {
  const router = useRouter();
  const { user, profile, settings, reload } = useApp();
  const [p, setP] = useState({
    username: profile.username ?? "", display_name: profile.display_name ?? "", bio: profile.bio ?? "", gender: profile.gender ?? "male",
  });
  const [s, setS] = useState({
    ...settings,
    deep_work_hours: String(settings.deep_work_target_min / 60),
    sleep_by: settings.sleep_by.slice(0, 5), wind_down_at: settings.wind_down_at.slice(0, 5),
    gym_start: settings.gym_start.slice(0, 5), gym_end: settings.gym_end.slice(0, 5),
  });
  const [kg, setKg] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function suggest() {
    if (!kg || !s.height_cm || !s.birth_year) return setError("Enter current weight, height and birth year first");
    setError(null);
    setS({ ...s, calorie_target: suggestCalories({
      gender: p.gender as "male", kg: Number(kg), heightCm: Number(s.height_cm), birthYear: Number(s.birth_year),
      activity: (s.activity ?? "moderate"), goal: (s.goal ?? "maintain"),
    }) });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setMsg(null);
    const username = p.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return setError("Username: 3-20 letters, numbers or _");
    setBusy(true);
    try {
      const sb = supabase();
      const avatar_url = avatar ? await uploadAvatar(user.id, avatar) : profile.avatar_url;
      const { error: pe } = await sb.from("profiles").update({
        username, display_name: p.display_name.trim() || username, bio: p.bio.trim() || null, gender: p.gender, avatar_url,
      }).eq("id", user.id);
      if (pe) throw new Error(pe.message.includes("duplicate") ? "That username is taken" : pe.message);
      const { error: se } = await sb.from("settings").update({
        timezone: s.timezone, city: s.city, lat: s.lat, lng: s.lng, prayer_method: s.prayer_method, asr_school: s.asr_school,
        gym_id: s.gym_id, deep_work_target_min: Math.round(Number(s.deep_work_hours) * 60),
        sleep_by: s.sleep_by, wind_down_at: s.wind_down_at, gym_start: s.gym_start, gym_end: s.gym_end,
        calorie_target: s.calorie_target ? Number(s.calorie_target) : null,
        height_cm: s.height_cm ? Number(s.height_cm) : null, birth_year: s.birth_year ? Number(s.birth_year) : null,
        goal: s.goal, activity: s.activity, updated_at: new Date().toISOString(),
      }).eq("user_id", user.id);
      if (se) throw new Error(se.message);
      await reload();
      setMsg("Saved");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login");
  }

  const num = (k: "height_cm" | "birth_year" | "calorie_target") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setS({ ...s, [k]: e.target.value === "" ? null : Number(e.target.value) });

  return (
    <div>
      <PageTitle title="Settings" back="/" />
      <form onSubmit={save} className="space-y-4">
        <Card className="space-y-3">
          <h2 className="font-semibold">Profile (public)</h2>
          <div className="flex items-center gap-3">
            <Avatar url={avatar ? URL.createObjectURL(avatar) : profile.avatar_url} name={p.username || "?"} size={56} />
            <input type="file" accept="image/*" onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} className="text-sm" />
          </div>
          <div><Label>Username</Label><Input value={p.username} onChange={(e) => setP({ ...p, username: e.target.value })} /></div>
          <div><Label>Display name</Label><Input value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></div>
          <div><Label>Bio</Label><Input value={p.bio} maxLength={200} onChange={(e) => setP({ ...p, bio: e.target.value })} /></div>
          <div><Label>Gender</Label>
            <Select value={p.gender} onChange={(e) => setP({ ...p, gender: e.target.value as "male" })}>
              <option value="male">Male</option><option value="female">Female</option>
            </Select>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Targets (private)</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Deep work (hours)</Label><Input type="number" step="0.5" value={s.deep_work_hours} onChange={(e) => setS({ ...s, deep_work_hours: e.target.value })} /></div>
            <div><Label>Asleep by</Label><Input type="time" value={s.sleep_by} onChange={(e) => setS({ ...s, sleep_by: e.target.value })} /></div>
            <div><Label>Wind-down at</Label><Input type="time" value={s.wind_down_at} onChange={(e) => setS({ ...s, wind_down_at: e.target.value })} /></div>
            <div />
            <div><Label>Gym from</Label><Input type="time" value={s.gym_start} onChange={(e) => setS({ ...s, gym_start: e.target.value })} /></div>
            <div><Label>Gym to</Label><Input type="time" value={s.gym_end} onChange={(e) => setS({ ...s, gym_end: e.target.value })} /></div>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Calories (private)</h2>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Daily calories</Label><Input type="number" value={s.calorie_target ?? ""} onChange={num("calorie_target")} /></div>
            <div><Label>Current weight (kg)</Label><Input type="number" step="0.1" value={kg} onChange={(e) => setKg(e.target.value)} /></div>
            <div><Label>Height (cm)</Label><Input type="number" value={s.height_cm ?? ""} onChange={num("height_cm")} /></div>
            <div><Label>Birth year</Label><Input type="number" value={s.birth_year ?? ""} onChange={num("birth_year")} /></div>
            <div><Label>Goal</Label>
              <Select value={s.goal ?? "maintain"} onChange={(e) => setS({ ...s, goal: e.target.value as "lose" })}>
                <option value="lose">Lose weight</option><option value="maintain">Maintain</option><option value="gain">Gain weight</option>
              </Select>
            </div>
            <div><Label>Activity</Label>
              <Select value={s.activity ?? "moderate"} onChange={(e) => setS({ ...s, activity: e.target.value as "low" })}>
                <option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option>
              </Select>
            </div>
          </div>
          <Button type="button" variant="ghost" onClick={suggest}>Suggest my calories</Button>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">Prayer times and location</h2>
          <Button type="button" variant="ghost" onClick={() => navigator.geolocation.getCurrentPosition(
            (pos) => setS({ ...s, lat: pos.coords.latitude, lng: pos.coords.longitude, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
            () => setError("Allow location access"))}>
            Update to my current location
          </Button>
          <div><Label>City</Label><Input value={s.city ?? ""} onChange={(e) => setS({ ...s, city: e.target.value })} /></div>
          <div><Label>Timezone</Label><Input value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} /></div>
          <div><Label>Calculation method</Label>
            <Select value={s.prayer_method} onChange={(e) => setS({ ...s, prayer_method: e.target.value })}>
              {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <div><Label>Asr</Label>
            <Select value={s.asr_school} onChange={(e) => setS({ ...s, asr_school: e.target.value as "Hanafi" })}>
              <option value="Hanafi">Hanafi</option><option value="Shafi">Shafi, Maliki, Hanbali</option>
            </Select>
          </div>
        </Card>

        <Card><GymPicker teamId={profile.team_id!} value={s.gym_id} onChange={(id) => setS({ ...s, gym_id: id })} /></Card>

        <ErrorText error={error} />
        {msg && <p className="text-sm text-emerald-300">{msg}</p>}
        <Button className="w-full" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
      </form>
      <div className="mt-6"><PushSettings /></div>
      <div className="mt-6"><Unlocks /></div>
      <Button variant="ghost" className="mt-6 w-full" onClick={signOut}>Sign out</Button>
    </div>
  );
}
