# Setting up Ascend (about 30 minutes, no coding)

You will create three free accounts, paste some values between them, and Ascend goes live.
Screens on these websites change from time to time, so a button may be named slightly differently.

## 1. Supabase (database and login)

1. Go to **supabase.com**, sign up (you can use GitHub), and click **New project**.
   - Name: `ascend`. Pick a strong database password and save it somewhere safe.
   - Region: the one closest to Pakistan (e.g. Mumbai or Singapore). Plan: **Free**.
2. When the project is ready, open **SQL Editor** → **New query**.
   Run each file in `supabase/migrations/` in number order (`0001_init.sql`, then `0002_streaks_medals.sql`, ...): open it in your GitHub repo, copy **all** of it, paste it in, and click **Run**. When an update adds a new file there, run just that new file once.
   It should say "Success. No rows returned".
3. Go to **Authentication** → **Sign In / Providers** (or **Providers**):
   - Under **Email**, turn **off** "Confirm email". (Phone sign-in relies on this. Signup is still invite-only.)
4. Go to **Project Settings** → **API** (or **API Keys**) and keep this tab open. You need:
   - **Project URL**
   - **anon / public** key (may be called **Publishable key**)
   - **service_role** key (may be called **Secret key**). Never share this one.

## 2. Google AI Studio (free food estimates)

1. Go to **aistudio.google.com**, sign in with Google.
2. Click **Get API key** → **Create API key**. Copy it.
   The free tier has daily limits; Ascend saves every food it looks up, so each food only uses it once.

## 3. Vercel (hosting)

1. Go to **vercel.com**, sign up with GitHub (Hobby plan, free).
2. **Add New** → **Project** → import `kamal-911/ascend`.
3. Before clicking Deploy, open **Environment Variables** and add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from step 1.4 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
   | `GEMINI_API_KEY` | key from step 2 |

4. Click **Deploy**. You get a free address like `ascend-xyz.vercel.app`.
5. Back in Supabase → **Authentication** → **URL Configuration**:
   - **Site URL**: your Vercel address, e.g. `https://ascend-xyz.vercel.app`
   - **Redirect URLs**: add `https://ascend-xyz.vercel.app/**`

## 4. First use (you, as admin)

1. Open your Vercel address and **Create account**.
2. On "Join your team", open **Setting up a brand-new team?**, type `CGL`, tap **Create team**.
   The first team's creator becomes the admin. After this, nobody else can create teams.
3. Finish the profile setup.
4. Add the common gym: while standing **inside the gym**, go to Settings → **Add a new gym** → name it → **Save at my location**.
   Then open the **Admin** tab and tap **Approve**.
5. In **Admin**, tap **Copy link** and share the invite link in the WhatsApp group.
6. When Abdullah adds his own gym, approve it in Admin.

## 5. Install on phones

- **Android (Chrome):** open the link → menu ⋮ → **Install app** or **Add to Home screen**.
- **iPhone (Safari):** open the link → **Share** → **Add to Home Screen**.

## Optional: "Continue with Google" sign-in

Email and phone sign-in work without this. To turn on Google sign-in:

1. In **console.cloud.google.com**, create a project → **APIs & Services** → **OAuth consent screen** (External), then
   **Credentials** → **Create credentials** → **OAuth client ID** → Web application.
2. Under **Authorized redirect URIs**, paste the callback URL shown in Supabase → Authentication → Providers → Google.
3. Copy the Client ID and Client secret into that Supabase Google provider and enable it.

## Free-tier limits to know

- Supabase free projects pause after 7 days with no activity. Daily use keeps it awake.
- Vercel's free plan is for non-commercial use. A public paid launch needs a paid plan.
