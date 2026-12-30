# Ledger

1. Supabase: create a project, run `supabase.sql` in the SQL editor.
2. Local: in `backend`, copy `.env.example` to `.env` and fill it, then `npm i && npm run dev`.
   In `frontend`, copy `.env.example` to `.env.local`, then `npm i && npm run dev`.
3. Render (Web Service): root `backend`, build `npm i --include=dev && npm run build`, start `npm start`.
   Set SUPABASE_URL, SUPABASE_SERVICE_KEY, APP_KEY (long and random). Don't set PORT.
4. Vercel: root `frontend`, set NEXT_PUBLIC_API_URL to the Render URL (no trailing slash).
5. Set ORIGIN on Render to the Vercel URL (no trailing slash) and redeploy.
6. UptimeRobot: HTTP monitor on `<render-url>/health`, every 5 minutes.
7. Install: Android Chrome > menu > Install app. iPhone Safari > Share > Add to Home Screen.
   PC Chrome > install icon in the address bar.

Never put the Supabase service key in the frontend.
