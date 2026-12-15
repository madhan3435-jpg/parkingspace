# TheParkingSpace

Find and book parking in India — [www.theparkingspace.in](https://www.theparkingspace.in)

## Stack

- **Frontend:** React + Vite + TypeScript + Tailwind + shadcn/ui
- **Hosting:** Vercel (auto-deploys from `main`)
- **Backend:** Supabase (Postgres, Auth, Storage, Edge Functions) — project `pvawlgszjutauvlukpos`, region Mumbai

## Run locally

```sh
npm install
npm run dev        # http://localhost:8080
```

`.env` holds only public values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_GOOGLE_CLIENT_ID`). The Google OAuth **client ID** is public; never put the Google client secret in a `VITE_` variable or frontend code.
**Never** put the `service_role` / secret key or any API key in `.env` or a `VITE_` variable.

## Database changes

SQL files live in `supabase/migrations/`, oldest first. New changes are run in the
Supabase SQL Editor and then committed here so the repo matches the live database.

## Optional: AI helpers

"Write with AI", "AI match" and sign-in help use Claude through Supabase Edge Functions.

1. Install the Supabase CLI and run `supabase login`, then `supabase link --project-ref pvawlgszjutauvlukpos`.
2. `supabase secrets set ANTHROPIC_API_KEY=sk-ant-...` (stored on Supabase only).
3. `supabase functions deploy listing-description auth-help parking-match`
4. In Vercel → Settings → Environment Variables add `VITE_ENABLE_AI=true`, then redeploy.
