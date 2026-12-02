# Ascend

A private, gamified tracker for deep work, the 5 daily prayers, sleep, gym, diet, weight and custom hobbies,
with a shared points-only leaderboard.

- **Setup (no coding needed):** see [SETUP.md](SETUP.md)
- **Spec:** the Gamified Tracker App spec (Claude Doc)

## How it works

- Next.js app (installable on phones), hosted on Vercel.
- Supabase for login, database and photo storage. All privacy rules live in the database
  (`supabase/migrations/0001_init.sql`): personal logs are readable only by their owner; teammates see points only.
- A day runs 8 AM to 8 AM in each person's timezone. Today and yesterday are editable; older days are locked.
- Points are calculated in the database (`private.score_day`) every time something is logged.
- Food estimates use the Google Gemini free tier once per food, then are cached in a shared food library.

## Phase status

- [x] Phase 1: accounts, invites, onboarding, 7 trackers, points engine, Perfect Day, period averaging, leaderboards, admin basics
- [x] Phase 2: streaks, freezes, medals, level unlocks
- [x] Phase 3: challenges (individual, unison, duo, rival), reactions, notifications, daily quotes, recaps
- [x] Phase 4: final look and feel

## Local development

```bash
cp .env.example .env.local   # fill in your keys
npm install
npm run dev
```
