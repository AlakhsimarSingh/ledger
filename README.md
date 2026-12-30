# Ledger

1. Supabase: create a project, run `supabase.sql` in the SQL editor. Re-run it after app updates to add new schema objects; the script is safe to run again.
2. Local: in `backend`, copy `.env.example` to `.env` and fill it, then `npm i && npm run dev`.
   In `frontend`, copy `.env.example` to `.env.local`, then `npm i && npm run dev`.
3. Render (Web Service): root `backend`, build `npm i --include=dev && npm run build`, start `npm start`.
   Set SUPABASE_URL, SUPABASE_SERVICE_KEY, APP_KEY (long and random). Don't set PORT.
4. Vercel: root `frontend`, set NEXT_PUBLIC_API_URL to the Render URL (no trailing slash).
5. Set ORIGIN on Render to the Vercel URL (no trailing slash) and redeploy.
6. UptimeRobot: HTTP monitor on `<render-url>/health`, every 5 minutes.
7. Install: Android Chrome > menu > Install app. iPhone Safari > Share > Add to Home Screen.
   PC Chrome > install icon in the address bar.

Home includes a rolling 7-day recap and budget pacing. Plan contains budgets, savings goals with logged contributions, and recurring bills. Marking a bill paid records an expense and advances its next due date; no payments are automatic.

Never put the Supabase service key in the frontend.
