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
const DateOnly = z.string().regex(/^\d{4}-\d\d-\d\d$/);
const PaydayOverride = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  payday: DateOnly,
});
const GoalFields = z.object({
  name: z.string().trim().min(1).max(80), target_amount: z.number().positive(),
  target_date: DateOnly.nullable(), starting_amount: z.number().min(0).default(0),
});
const Goal = GoalFields.extend({ id: z.string().uuid().optional() });
const Contribution = z.object({ id: z.string().uuid().optional(), amount: z.number().positive(), date: DateOnly });
const BillFields = z.object({
  name: z.string().trim().min(1).max(80), amount: z.number().positive(),
  category: z.string().min(1), method: z.string().min(1),
  frequency: z.enum(["weekly", "monthly", "yearly"]), next_due: DateOnly,
});
const Bill = BillFields.extend({ id: z.string().uuid().optional() });

app.get("/data", h(async (_q, res) => {
  const tx: any[] = [];
  for (let from = 0; ; from += 1000) { // Supabase caps each page at 1000 rows
    const page = ok(await db.from("tx").select("*").order("date", { ascending: false }).order("id").range(from, from + 999))!;
    tx.push(...page);
    if (page.length < 1000) break;
  }
  const goals = ok(await db.from("savings_goals").select("id,name,target_amount,target_date,starting_amount").order("created_at"))!;
  const contributions: any[] = [];
  for (let from = 0; ; from += 1000) {
    const page = ok(await db.from("goal_contributions").select("id,goal_id,amount,date").order("date", { ascending: false }).order("id").range(from, from + 999))!;
    contributions.push(...page);
    if (page.length < 1000) break;
  }
  const saved = new Map<string, number>();
  for (const contribution of contributions) saved.set(contribution.goal_id, (saved.get(contribution.goal_id) || 0) + Number(contribution.amount));
  const bills = ok(await db.from("recurring_bills").select("id,name,amount,category,method,frequency,next_due").eq("active", true).order("next_due"))!;
  const paydayRows = ok(await db.from("payroll_payday_overrides").select("pay_month,payday"))!;
  res.json({
    tx,
    budgets: ok(await db.from("budgets").select("*")),
    goals: goals.map((goal: any) => ({
      ...goal,
      target_amount: Number(goal.target_amount),
      starting_amount: Number(goal.starting_amount),
      saved_amount: Number(goal.starting_amount) + (saved.get(goal.id) || 0),
    })),
    bills: bills.map((bill: any) => ({ ...bill, amount: Number(bill.amount) })),
    paydayOverrides: Object.fromEntries(paydayRows.map((row: { pay_month: string; payday: string }) => [row.pay_month.slice(0, 7), row.payday])),
  });
}));
app.put("/tx", h(async (q, res) => { ok(await db.from("tx").upsert(Tx.parse(q.body))); res.json({ ok: true }); }));
app.delete("/tx/:id", h(async (q, res) => { ok(await db.from("tx").delete().eq("id", q.params.id)); res.json({ ok: true }); }));
app.put("/budgets", h(async (q, res) => {
  const b = z.object({ category: z.string(), amount: z.number().min(0) }).parse(q.body);
  ok(b.amount ? await db.from("budgets").upsert(b) : await db.from("budgets").delete().eq("category", b.category));
  res.json({ ok: true });
}));
app.post("/goals", h(async (q, res) => {
  ok(await db.from("savings_goals").upsert(Goal.parse(q.body)).select("id").single());
  res.json({ ok: true });
}));
app.put("/goals/:id", h(async (q, res) => {
  ok(await db.from("savings_goals").update(GoalFields.parse(q.body)).eq("id", q.params.id).select("id").single());
  res.json({ ok: true });
}));
app.delete("/goals/:id", h(async (q, res) => {
  ok(await db.from("savings_goals").delete().eq("id", q.params.id));
  res.json({ ok: true });
}));
app.post("/goals/:id/contributions", h(async (q, res) => {
  ok(await db.from("goal_contributions").upsert({ goal_id: q.params.id, ...Contribution.parse(q.body) }).select("id").single());
  res.json({ ok: true });
}));
app.put("/paydays", h(async (q, res) => {
  const { month, payday } = PaydayOverride.parse(q.body);
  if (payday.slice(0, 7) !== month) throw new Error("Payday must fall within the selected month");
  ok(await db.from("payroll_payday_overrides").upsert({ pay_month: `${month}-01`, payday }).select("pay_month").single());
  res.json({ ok: true });
}));
app.delete("/paydays/:month", h(async (q, res) => {
  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(q.params.month);
  ok(await db.from("payroll_payday_overrides").delete().eq("pay_month", `${month}-01`));
  res.json({ ok: true });
}));
app.post("/bills", h(async (q, res) => {
  const bill = Bill.parse(q.body);
  ok(await db.from("recurring_bills").upsert({
    ...bill,
    schedule_day: Number(bill.next_due.slice(8, 10)),
    schedule_month: Number(bill.next_due.slice(5, 7)),
  }).select("id").single());
  res.json({ ok: true });
}));
app.put("/bills/:id", h(async (q, res) => {
  const bill = BillFields.parse(q.body);
  const current = ok(await db.from("recurring_bills").select("next_due,schedule_day,schedule_month").eq("id", q.params.id).single())!;
  const scheduleChanged = bill.next_due !== current.next_due;
  ok(await db.from("recurring_bills").update({
    ...bill,
    schedule_day: scheduleChanged ? Number(bill.next_due.slice(8, 10)) : current.schedule_day,
    schedule_month: scheduleChanged ? Number(bill.next_due.slice(5, 7)) : current.schedule_month,
  }).eq("id", q.params.id).select("id").single());
  res.json({ ok: true });
}));
app.delete("/bills/:id", h(async (q, res) => {
  ok(await db.from("recurring_bills").delete().eq("id", q.params.id));
  res.json({ ok: true });
}));
app.post("/bills/:id/pay", h(async (q, res) => {
  const payment = z.object({ due_date: DateOnly, paid_date: DateOnly }).parse(q.body);
  ok(await db.rpc("pay_recurring_bill", {
    p_bill_id: q.params.id,
    p_due_date: payment.due_date,
    p_paid_date: payment.paid_date,
  }));
  res.json({ ok: true });
}));
app.listen(Number(PORT));
