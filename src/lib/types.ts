export type Profile = {
  id: string; team_id: string | null; username: string | null; display_name: string | null;
  bio: string | null; avatar_url: string | null; gender: "male" | "female" | null;
  role: "member" | "admin"; is_platform_admin: boolean; disabled: boolean; onboarded: boolean;
  accent: string | null; show_frame: boolean; custom_title_key: string | null;
};

export type Settings = {
  user_id: string; timezone: string; city: string | null; lat: number | null; lng: number | null;
  prayer_method: string; asr_school: "Hanafi" | "Shafi"; deep_work_target_min: number;
  wind_down_at: string; sleep_by: string; gym_start: string; gym_end: string; gym_id: string | null;
  calorie_target: number | null; height_cm: number | null; birth_year: number | null;
  goal: "lose" | "maintain" | "gain" | null; activity: "low" | "moderate" | "high" | null;
  push_prefs?: Record<string, boolean>;
};

export type DailyScore = {
  user_id: string; day: string; prayer_pts: number; deep_work_pts: number; sleep_pts: number;
  gym_pts: number; diet_pts: number; weight_pts: number; perfect: boolean; total: number;
};

export type Gym = { id: string; team_id: string; name: string; lat: number; lng: number; radius_m: number; approved: boolean };
