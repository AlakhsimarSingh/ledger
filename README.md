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

Home, History's month view, budget pacing, and the six-cycle trend use payroll periods: the selected salary month's last weekday (Mon–Fri) through the day before the next month's payday. Correct holiday-shifted paydays with the Payday field; overrides sync across devices. Analyze's custom date range remains unchanged. Home also includes a rolling 7-day recap. Plan contains budgets, savings goals with logged contributions, and recurring bills. The Goals section includes a starter that estimates a first emergency-fund milestone from essential monthly expenses and a chosen monthly saving amount. Marking a bill paid records an expense and advances its next due date; no payments are automatic.

Never put the Supabase service key in the frontend.
