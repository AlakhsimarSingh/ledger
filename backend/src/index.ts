import express, { RequestHandler } from "express";
import cors from "cors";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, APP_KEY, ORIGIN, PORT = "4000" } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !APP_KEY) throw new Error("Missing env vars");
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const app = express();
app.use(cors({ origin: ORIGIN }), express.json());

// Also touches the DB, so uptime pings keep Supabase active.
app.get("/health", async (_q, res) => {
  const { error } = await db.from("budgets").select("category").limit(1);
  res.status(error ? 503 : 200).json({ ok: !error });
});
app.use((req, res, next) => req.header("x-app-key") === APP_KEY ? next() : void res.status(401).json({ error: "Wrong key" }));

const h = (fn: RequestHandler): RequestHandler => async (q, s, n) => {
  try { await fn(q, s, n); } catch (e: any) { s.status(400).json({ error: e.message }); }
};
const ok = <T>(r: { data: T; error: any }) => { if (r.error) throw r.error; return r.data; };
const Tx = z.object({
  id: z.string().uuid(), type: z.enum(["expense", "income"]), amount: z.number().positive(),
  category: z.string().min(1), description: z.string().max(200),
  date: z.string().regex(/^\d{4}-\d\d-\d\d$/), method: z.string(),
});

app.get("/data", h(async (_q, res) => {
  const tx: any[] = [];
  for (let from = 0; ; from += 1000) { // Supabase caps each page at 1000 rows
    const page = ok(await db.from("tx").select("*").order("date", { ascending: false }).order("id").range(from, from + 999))!;
    tx.push(...page);
    if (page.length < 1000) break;
  }
  res.json({ tx, budgets: ok(await db.from("budgets").select("*")) });
}));
app.put("/tx", h(async (q, res) => { ok(await db.from("tx").upsert(Tx.parse(q.body))); res.json({ ok: true }); }));
app.delete("/tx/:id", h(async (q, res) => { ok(await db.from("tx").delete().eq("id", q.params.id)); res.json({ ok: true }); }));
app.put("/budgets", h(async (q, res) => {
  const b = z.object({ category: z.string(), amount: z.number().min(0) }).parse(q.body);
  ok(b.amount ? await db.from("budgets").upsert(b) : await db.from("budgets").delete().eq("category", b.category));
  res.json({ ok: true });
}));
app.listen(Number(PORT));
