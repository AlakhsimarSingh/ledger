"use client";
import { useEffect, useRef, useState } from "react";

type Tx = { id: string; type: "expense" | "income"; amount: number; category: string; description: string; date: string; method: string };
type Goal = { id: string; name: string; target_amount: number; target_date: string | null; starting_amount: number; saved_amount: number };
type Bill = { id: string; name: string; amount: number; category: string; method: string; frequency: "weekly" | "monthly" | "yearly"; next_due: string };
type Data = { tx: Tx[]; budgets: { category: string; amount: number }[]; goals: Goal[]; bills: Bill[]; paydayOverrides: Record<string, string> };
type GoalDraft = { id?: string; isNew?: boolean; name: string; target_amount: number; target_date: string; starting_amount: number };
type BillDraft = { id?: string; isNew?: boolean; name: string; amount: number; category: string; method: string; frequency: Bill["frequency"]; next_due: string };
const API = process.env.NEXT_PUBLIC_API_URL;
const CATS = ["Food", "Groceries", "Transport", "Rent", "Bills", "Shopping", "Health", "Fun", "Travel", "Investment", "Salary", "Freelance", "Other"];
const COLORS = ["#7c8cff", "#4fd6a8", "#ff7a90", "#ffc466", "#66d0ff", "#c58bff", "#ff9e66", "#a4e063"];
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const today = () => new Date().toLocaleDateString("en-CA");
const dateOffset = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return date.toLocaleDateString("en-CA"); };
const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
const shiftMonth = (month: string, offset: number) => {
  const [year, value] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, value - 1 + offset, 1));
  return monthKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1);
};
const lastWeekdayOfMonth = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, value, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};
const lastDateOfMonth = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 0)).toISOString().slice(0, 10);
};
const paydayFor = (month: string, overrides: Record<string, string>) => overrides[month] || lastWeekdayOfMonth(month);
const activePayrollMonth = (overrides: Record<string, string>) => {
  const now = new Date();
  const current = monthKey(now.getFullYear(), now.getMonth() + 1);
  return today() < paydayFor(current, overrides) ? shiftMonth(current, -1) : current;
};
const daysBetween = (start: string, end: string) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
const addDateDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const dateAfterMonths = (months: number) => {
  const date = new Date();
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return date.toLocaleDateString("en-CA");
};
const daysUntil = (date: string) => Math.round((Date.parse(`${date}T00:00:00`) - Date.parse(`${today()}T00:00:00`)) / 86400000);
const displayDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const sum = (a: Tx[]) => a.reduce((s, t) => s + Number(t.amount), 0);
const group = (a: Tx[], key: (t: Tx) => string) => {
  const m: Record<string, Tx[]> = {};
  a.forEach(t => (m[key(t)] ||= []).push(t));
  return Object.entries(m).map(([k, v]) => ({ k, total: sum(v), n: v.length }));
};
const GROUPS: Record<string, (t: Tx) => string> = {
  Category: t => t.category, Month: t => t.date.slice(0, 7), Day: t => t.date,
  Weekday: t => new Date(t.date).toLocaleDateString("en", { weekday: "long", timeZone: "UTC" }),
  Method: t => t.method, Description: t => t.description || "(none)",
};

function Bars({ rows, limits, colors }: { rows: { k: string; total: number; n: number }[]; limits?: Record<string, number>; colors?: Record<string, string> }) {
  const max = Math.max(1, ...rows.map(r => r.total));
  return <>{rows.map(r => {
    const lim = limits?.[r.k];
    return <div key={r.k}><div className="row"><span>{r.k} <small>({r.n})</small></span><span>{inr(r.total)}{lim ? <small> of {inr(lim)}</small> : null}</span></div>
      <div className="track"><i style={{ width: `${Math.min(100, r.total / (lim || max) * 100)}%`, background: colors?.[r.k] || (lim && r.total > lim ? "var(--bad)" : undefined) }} /></div></div>;
  })}{!rows.length && <small>Nothing here yet. Tap Add to record an entry.</small>}</>;
}

function TabIcon({ name }: { name: "Home" | "History" | "Add" | "Analyze" | "Budgets" }) {
  const paths = {
    Home: ["M3 10.5 12 3l9 7.5", "M5.5 9.5V21h13V9.5", "M9.5 21v-7h5v7"],
    History: ["M3 12a9 9 0 1 0 2.64-6.36", "M3 4v5h5", "M12 7v5l3 2"],
    Add: ["M12 5v14", "M5 12h14"],
    Analyze: ["M3 3v18h18", "m7 14 4-4 3 3 6-7"],
    Budgets: ["M4 7h16v14H4z", "M4 11h16", "M8 7V5h8v2", "M8 16h3"],
  }[name];

  return <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths.map(d => <path key={d} d={d} />)}
  </svg>;
}

export default function App() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<Data>({ tx: [], budgets: [], goals: [], bills: [], paydayOverrides: {} });
  const [tab, setTab] = useState("Home");
  const [planView, setPlanView] = useState<"Budgets" | "Goals" | "Bills">("Budgets");
  const [month, setMonth] = useState(() => activePayrollMonth({}));
  const monthTouched = useRef(false);
  const [edit, setEdit] = useState<Tx | null>(null);
  const [goalDraft, setGoalDraft] = useState<GoalDraft | null>(null);
  const [goalStarter, setGoalStarter] = useState(false);
  const [starterValues, setStarterValues] = useState({ essentials: "", alreadySaved: "", monthlySaving: "" });
  const [contributionGoal, setContributionGoal] = useState<Goal | null>(null);
  const [contributionId, setContributionId] = useState("");
  const [billDraft, setBillDraft] = useState<BillDraft | null>(null);
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ from: "", to: "", type: "expense", cat: "", by: "Category" });

  const call = async (path: string, method = "GET", body?: unknown, k = key) => {
    const r = await fetch(API + path, { method, headers: { "x-app-key": k, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  };
  const load = async (k = key) => {
    try {
      const d = await call("/data", "GET", undefined, k);
      const loaded = { ...d, goals: d.goals || [], bills: d.bills || [], paydayOverrides: d.paydayOverrides || {} };
      setData(loaded); localStorage.setItem("data", JSON.stringify(loaded)); setMsg("");
      if (!monthTouched.current) setMonth(activePayrollMonth(loaded.paydayOverrides));
      return true;
    } catch (e: any) { setMsg(`Couldn’t sync: ${e.message}`); if (e.message === "Wrong key") setKey(""); return false; }
  };
  useEffect(() => {
    const k = localStorage.getItem("key") || "";
    const c = localStorage.getItem("data");
    if (c) {
      const cached = JSON.parse(c);
      const cachedData = { goals: [], bills: [], paydayOverrides: {}, ...cached };
      setData(cachedData); // show cached data instantly
      setMonth(activePayrollMonth(cachedData.paydayOverrides));
    }
    if (k) { setKey(k); load(k); }
  }, []);
  const saveResource = async (path: string, method: string, body?: unknown) => {
    try {
      await call(path, method, body);
      const synced = await load();
      if (!synced) setMsg("Saved, but couldn’t refresh from the server. Try reloading.");
      return true;
    } catch (e: any) { setMsg(`Not saved: ${e.message}`); return false; }
  };
  // Optimistic: update the screen first, then sync.
  const mutate = async (next: Data, path: string, method: string, body?: unknown) => {
    setData(next); localStorage.setItem("data", JSON.stringify(next));
    try { await call(path, method, body); setMsg(""); }
    catch (e: any) { await load(); setMsg(`Not saved: ${e.message}`); }
  };
  const blank = (): Tx => ({ id: crypto.randomUUID(), type: "expense", amount: 0, category: "Food", description: "", date: today(), method: "UPI" });

  if (!key) return <main><form className="card sheet" onSubmit={e => { e.preventDefault(); const k = new FormData(e.currentTarget).get("k") as string; localStorage.setItem("key", k); setKey(k); load(k); }}>
    <h2>Unlock Ledger</h2><input name="k" type="password" placeholder="Your app key" required /><button className="primary">Unlock</button><small>{msg}</small></form></main>;

  const periodStart = paydayFor(month, data.paydayOverrides);
  const periodEnd = paydayFor(shiftMonth(month, 1), data.paydayOverrides);
  const periodEndDate = addDateDays(periodEnd, -1);
  const inPeriod = data.tx.filter(t => t.date >= periodStart && t.date < periodEnd);
  const spent = inPeriod.filter(t => t.type === "expense");
  const out = sum(spent), inc = sum(inPeriod) - out;
  const days = daysBetween(periodStart, periodEnd);
  const elapsed = Math.max(0, Math.min(days, daysBetween(periodStart, today()) + 1));
  const cats = group(spent, t => t.category).sort((a, b) => b.total - a.total);
  let acc = 0;
  const categoryColors = Object.fromEntries(cats.map((c, i) => [c.k, COLORS[i % COLORS.length]]));
  const donut = cats.map(c => {
    const start = acc / out * 360;
    acc += c.total;
    return `${categoryColors[c.k]} ${start}deg ${acc / out * 360}deg`;
  }).join();
  const limits = Object.fromEntries(data.budgets.map(b => [b.category, Number(b.amount)]));
  const starterTarget = Number(starterValues.essentials) || 0;
  const starterSaved = Number(starterValues.alreadySaved) || 0;
  const starterMonthly = Number(starterValues.monthlySaving) || 0;
  const starterRemaining = Math.max(0, starterTarget - starterSaved);
  const starterMonths = starterRemaining > 0 && starterMonthly > 0 ? Math.ceil(starterRemaining / starterMonthly) : 0;
  const starterTargetDate = starterMonths ? dateAfterMonths(starterMonths) : null;
  const weeklyStart = dateOffset(-6), previousStart = dateOffset(-13), previousEnd = dateOffset(-7);
  const thisWeekTx = data.tx.filter(t => t.type === "expense" && t.date >= weeklyStart && t.date <= today());
  const previousWeekTx = data.tx.filter(t => t.type === "expense" && t.date >= previousStart && t.date <= previousEnd);
  const thisWeekSpend = sum(thisWeekTx), previousWeekSpend = sum(previousWeekTx);
  const weeklyCategories = group(thisWeekTx, t => t.category).sort((a, b) => b.total - a.total);
  const budgetPace = data.budgets.map(b => {
    const categorySpend = sum(spent.filter(t => t.category === b.category));
    const projected = categorySpend / Math.max(1, elapsed) * days;
    return { category: b.category, limit: Number(b.amount), spent: categorySpend, projected };
  }).sort((a, b) => b.spent / b.limit - a.spent / a.limit);
  const trend = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5))
    .map(k => {
      const start = paydayFor(k, data.paydayOverrides), end = paydayFor(shiftMonth(k, 1), data.paydayOverrides);
      const entries = data.tx.filter(t => t.type === "expense" && t.date >= start && t.date < end);
      return { k, total: sum(entries), n: entries.length };
    });
  const found = data.tx.filter(t => (q ? true : t.date >= periodStart && t.date < periodEnd) && `${t.description} ${t.category} ${t.method} ${t.amount}`.toLowerCase().includes(q.toLowerCase()));
  const picked = data.tx.filter(t => (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.type || t.type === f.type) && (!f.cat || t.category === f.cat));
  const rows = group(picked, GROUPS[f.by]).sort((a, b) => f.by === "Month" || f.by === "Day" ? a.k.localeCompare(b.k) : b.total - a.total);
  const showPayrollControls = tab === "Home" || tab === "History" || (tab === "Budgets" && planView === "Budgets");
  const lastDateOfSelectedMonth = lastDateOfMonth(month);
  const csv = () => {
    const cols = ["date", "type", "amount", "category", "description", "method"] as const;
    const text = [cols.join(), ...picked.map(t => cols.map(c => `"${String(t[c]).replace(/"/g, '""')}"`).join())].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = "ledger.csv"; a.click();
  };
  const sel = (k: keyof typeof f, opts: string[], all?: string) => <select value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}>
    {all && <option value="">{all}</option>}{opts.map(o => <option key={o}>{o}</option>)}</select>;

  return <>
    <main key={tab}>
      <div className="page-heading">
        <h2>{tab === "Budgets" ? "Plan" : tab}</h2>
        {showPayrollControls && <div className="payroll-period-control">
          <div className="payroll-period-fields">
            <label className="form-field">Salary month<input type="month" value={month} onChange={e => {
              if (e.target.value) { monthTouched.current = true; setMonth(e.target.value); }
            }} /></label>
            <label className="form-field">Payday<input type="date" aria-label="Actual payday for selected salary month" min={`${month}-01`} max={lastDateOfSelectedMonth} value={periodStart} onChange={e => {
              if (e.target.value) {
                monthTouched.current = true;
                void saveResource("/paydays", "PUT", { month, payday: e.target.value });
              }
            }} /></label>
          </div>
          <small className="payroll-range">Cycle: {displayDate(periodStart)} – {displayDate(periodEndDate)}{data.paydayOverrides[month] ? " · payday adjusted" : ""}</small>
          {data.paydayOverrides[month] && <button type="button" className="reset-payday" onClick={() => { void saveResource(`/paydays/${month}`, "DELETE"); }}>Use last weekday</button>}
        </div>}
      </div>
      {msg && <div className="card" role="alert">{msg}</div>}
      {tab === "Home" && <>
        <section className="card recap-card">
          <div className="recap-heading"><div><h2>Weekly recap</h2><small>Last 7 days</small></div><strong>{inr(thisWeekSpend)}</strong></div>
          <p>{thisWeekSpend === 0 ? "A fresh week. Add entries to see how your spending is going." :
            previousWeekSpend === 0 ? `Your top category was ${weeklyCategories[0]?.k || "spending"}. Keep building your picture, one entry at a time.` :
              thisWeekSpend < previousWeekSpend ? `You spent ${inr(previousWeekSpend - thisWeekSpend)} less than the previous 7 days.` :
                thisWeekSpend > previousWeekSpend ? `Spending was ${inr(thisWeekSpend - previousWeekSpend)} higher than the previous 7 days.` : "Your spending matched the previous 7 days."}</p>
          {weeklyCategories[0] && <small>Top category: {weeklyCategories[0].k} · {inr(weeklyCategories[0].total)}</small>}
        </section>
        <section className="card pace-card">
          <div className="section-heading"><div><h2>Budget pace</h2><small>{month}</small></div></div>
          {budgetPace.length ? budgetPace.map(b => {
            const overLimit = b.spent > b.limit;
            const overPace = b.projected > b.limit;
            return <div className="pace-item" key={b.category}>
              <div className="pace-label"><span>{b.category}</span><span>{inr(b.spent)} <small>of {inr(b.limit)}</small></span></div>
              <div className="track pace-track"><i style={{ width: `${Math.min(100, b.spent / b.limit * 100)}%`, background: overPace ? "var(--bad)" : "var(--good)" }} /></div>
              <small>{overLimit ? `Over limit by ${inr(b.spent - b.limit)}` : overPace ? `At this pace, may exceed by ${inr(b.projected - b.limit)}` : `${inr(b.limit - b.spent)} left · projected within limit`}</small>
            </div>;
          }) : <small>Set a category limit in Plan to see your spending pace.</small>}
        </section>
        <div><small>Spent this pay cycle</small><h1>{inr(out)}</h1><small>Income {inr(inc)}. Net {inr(inc - out)}. Savings rate {inc ? Math.round((inc - out) / inc * 100) : 0}%.</small></div>
        <div className="cols">
          <div className="card"><h2>Where it went</h2>{out > 0 && <div className="donut" style={{ background: `conic-gradient(${donut})` }} />}<Bars rows={cats} limits={limits} colors={categoryColors} /></div>
          <div className="card"><h2>Daily spending</h2><div className="bars">{Array.from({ length: days }, (_, i) => {
            const date = addDateDays(periodStart, i);
            const v = sum(spent.filter(t => t.date === date));
            return <i key={date} title={`${displayDate(date)}: ${inr(v)}`} style={{ height: `${v / Math.max(1, ...group(spent, t => t.date).map(d => d.total)) * 100}%` }} />;
          })}</div><p><small>Average {inr(out / Math.max(1, elapsed))} a day. On pace for {inr(out / Math.max(1, elapsed) * days)}.</small></p></div>
          <div className="card"><h2>Six-month trend</h2><Bars rows={trend} /></div>
        </div></>}
      {tab === "History" && <div className="card"><input style={{ width: "100%" }} placeholder="Search all entries" value={q} onChange={e => setQ(e.target.value)} />
        {found.map(t => <button className="item" key={t.id} onClick={() => setEdit(t)}><span>{t.description || t.category}<br /><small>{t.category}, {t.date}, {t.method}</small></span>
          <b style={{ color: t.type === "income" ? "var(--good)" : undefined }}>{t.type === "income" ? "+" : ""}{inr(t.amount)}</b></button>)}</div>}
      {tab === "Analyze" && <>
        <div className="card row">
          <input type="date" aria-label="From" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} />
          <input type="date" aria-label="To" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} />
          {sel("type", ["expense", "income"], "Both types")}{sel("cat", CATS, "All categories")}{sel("by", Object.keys(GROUPS))}
          <button onClick={csv}>Export CSV</button></div>
        <div className="card"><h2>{inr(sum(picked))} across {picked.length} entries</h2>
          <p><small>Average {inr(sum(picked) / (picked.length || 1))}, largest {inr(Math.max(0, ...picked.map(t => Number(t.amount))))}</small></p><br /><Bars rows={rows} /></div></>}
      {tab === "Budgets" && <>
        <div className="plan-segments" role="tablist" aria-label="Plan sections">
          {(["Budgets", "Goals", "Bills"] as const).map(section => <button type="button" role="tab" aria-selected={planView === section} className={planView === section ? "selected" : ""} key={section} onClick={() => setPlanView(section)}>{section}</button>)}
        </div>
        {planView === "Budgets" && <section className="card budget-card">
          <div className="budget-intro"><h2>Monthly budgets</h2><p>Set a spending limit for each category. Changes save when you leave a field.</p></div>
          <div className="budget-list">{CATS.map(c => <label className="budget-row" key={c}>
            <span className="budget-category">{c}<small>Monthly limit</small></span>
            <span className="budget-input"><span aria-hidden="true">₹</span><input aria-label={`${c} monthly budget`} type="number" inputMode="decimal" min="0" placeholder="No limit" key={limits[c]} defaultValue={limits[c] || ""} onBlur={e => {
              const amount = Number(e.target.value);
              if (amount !== (limits[c] || 0)) mutate({ ...data, budgets: [...data.budgets.filter(b => b.category !== c), ...(amount ? [{ category: c, amount }] : [])] }, "/budgets", "PUT", { category: c, amount });
            }} /></span>
          </label>)}</div>
        </section>}
        {planView === "Goals" && <section className="card plan-card">
          <div className="plan-section-heading"><div><h2>Savings goals</h2><p>Build progress with contributions you log.</p></div>
            <div className="goal-header-actions">
              <button type="button" onClick={() => { setStarterValues({ essentials: "", alreadySaved: "", monthlySaving: "" }); setGoalStarter(true); }}>Help me choose</button>
              <button type="button" className="primary" onClick={() => setGoalDraft({ id: crypto.randomUUID(), isNew: true, name: "", target_amount: 0, target_date: "", starting_amount: 0 })}>New goal</button>
            </div>
          </div>
          <div className="plan-list">{data.goals.map(goal => {
            const target = Number(goal.target_amount), savedAmount = Number(goal.saved_amount);
            const remaining = Math.max(0, target - savedAmount);
            const daysLeft = goal.target_date ? daysUntil(goal.target_date) : null;
            const monthlyAmount = daysLeft !== null && daysLeft >= 0 ? remaining / Math.max(1, daysLeft / 30.44) : 0;
            const progress = Math.min(100, savedAmount / target * 100);
            return <article className="goal-item" key={goal.id}>
              <div className="plan-item-heading"><div><h3>{goal.name}</h3><small>{inr(savedAmount)} saved of {inr(target)}</small></div>
                <strong>{Math.round(progress)}%</strong></div>
              <div className="track goal-track"><i style={{ width: `${progress}%` }} /></div>
              <p className="goal-note">{savedAmount >= target ? "Goal reached — nice work!" : goal.target_date ? daysLeft !== null && daysLeft < 0 ? `Target date passed · ${inr(remaining)} to go` : `Save about ${inr(monthlyAmount)} per month to stay on track · ${displayDate(goal.target_date)}` : `${inr(remaining)} left · no target date set`}</p>
              <div className="plan-actions">
                <button type="button" className="primary" onClick={() => { setContributionGoal(goal); setContributionId(crypto.randomUUID()); }}>Add contribution</button>
                <button type="button" onClick={() => setGoalDraft({ id: goal.id, name: goal.name, target_amount: target, target_date: goal.target_date || "", starting_amount: Number(goal.starting_amount) || 0 })}>Edit</button>
                <button type="button" className="quiet-danger" onClick={async () => { if (window.confirm(`Delete “${goal.name}” and its contribution history?`)) await saveResource(`/goals/${goal.id}`, "DELETE"); }}>Delete</button>
              </div>
            </article>;
          })}{!data.goals.length && <div className="empty-plan"><p>No savings goals yet.</p><small>Create a goal and track each contribution as you save.</small></div>}</div>
        </section>}
        {planView === "Bills" && <section className="card plan-card">
          <div className="plan-section-heading"><div><h2>Recurring bills</h2><p>Upcoming payments, without automatic charges.</p></div>
            <button type="button" className="primary" onClick={() => setBillDraft({ id: crypto.randomUUID(), isNew: true, name: "", amount: 0, category: "Bills", method: "UPI", frequency: "monthly", next_due: today() })}>Add bill</button></div>
          <div className="plan-list">{data.bills.map(bill => {
            const dueIn = daysUntil(bill.next_due);
            const dueLabel = dueIn < 0 ? `Overdue by ${Math.abs(dueIn)} days` : dueIn === 0 ? "Due today" : `Due in ${dueIn} days`;
            return <article className="bill-item" key={bill.id}>
              <div className="plan-item-heading"><div><h3>{bill.name}</h3><small>{bill.category} · {bill.frequency} · {bill.method}</small></div><strong>{inr(Number(bill.amount))}</strong></div>
              <p className={dueIn <= 0 ? "bill-due overdue" : "bill-due"}>{dueLabel} · {displayDate(bill.next_due)}</p>
              <div className="plan-actions">
                <button type="button" className="primary" onClick={() => setPayBill(bill)}>Mark paid</button>
                <button type="button" onClick={() => setBillDraft({ id: bill.id, name: bill.name, amount: Number(bill.amount), category: bill.category, method: bill.method, frequency: bill.frequency, next_due: bill.next_due })}>Edit</button>
                <button type="button" className="quiet-danger" onClick={async () => { if (window.confirm(`Delete “${bill.name}”? Existing transactions will remain.`)) await saveResource(`/bills/${bill.id}`, "DELETE"); }}>Delete</button>
              </div>
            </article>;
          })}{!data.bills.length && <div className="empty-plan"><p>No recurring bills yet.</p><small>Add rent, utilities, subscriptions, or other repeating payments.</small></div>}</div>
        </section>}
      </>}
    </main>
    <nav aria-label="Main navigation">
      {(["Home", "History"] as const).map(t => <button type="button" key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
        <TabIcon name={t} /><span className="nav-label">{t}</span>
      </button>)}
      <button type="button" className="add-tab" aria-label="Add transaction" onClick={() => setEdit(blank())}>
        <span className="add-tab-icon"><TabIcon name="Add" /></span><span className="nav-label">Add</span>
      </button>
      {(["Analyze", "Budgets"] as const).map(t => <button type="button" key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
        <TabIcon name={t} /><span className="nav-label">{t === "Budgets" ? "Plan" : t}</span>
      </button>)}
    </nav>
    {edit && <div className="shade" onClick={() => setEdit(null)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={e => {
      e.preventDefault();
      mutate({ ...data, tx: [edit, ...data.tx.filter(t => t.id !== edit.id)].sort((a, b) => b.date.localeCompare(a.date)) }, "/tx", "PUT", edit);
      setEdit(null);
    }}>
      <div className="row">{(["expense", "income"] as const).map(x => <button type="button" key={x} className={edit.type === x ? "on" : ""} onClick={() => setEdit({ ...edit, type: x })}>{x === "expense" ? "Expense" : "Income"}</button>)}</div>
      <input autoFocus required type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="Amount (₹)" value={edit.amount || ""} onChange={e => setEdit({ ...edit, amount: Number(e.target.value) })} />
      <input placeholder="Description" maxLength={200} value={edit.description} onChange={e => setEdit({ ...edit, description: e.target.value })} />
      <select value={edit.category} onChange={e => setEdit({ ...edit, category: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select>
      <select value={edit.method} onChange={e => setEdit({ ...edit, method: e.target.value })}>{["UPI", "Card", "Cash", "Bank"].map(c => <option key={c}>{c}</option>)}</select>
      <input type="date" required value={edit.date} onChange={e => setEdit({ ...edit, date: e.target.value })} />
      <button className="primary">Save entry</button>
      {data.tx.some(t => t.id === edit.id) && <button type="button" style={{ color: "var(--bad)" }} onClick={() => { mutate({ ...data, tx: data.tx.filter(t => t.id !== edit.id) }, `/tx/${edit.id}`, "DELETE"); setEdit(null); }}>Delete entry</button>}
    </form></div>}
    {goalDraft && <div className="shade" onClick={() => setGoalDraft(null)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      const body = {
        name: String(fields.get("name") || "").trim(),
        target_amount: Number(fields.get("target_amount")),
        target_date: String(fields.get("target_date") || "") || null,
        starting_amount: goalDraft.starting_amount,
        ...(goalDraft.isNew ? { id: goalDraft.id } : {}),
      };
      if (await saveResource(goalDraft.isNew ? "/goals" : `/goals/${goalDraft.id}`, goalDraft.isNew ? "POST" : "PUT", body)) setGoalDraft(null);
    }}>
      <div><h2>{goalDraft.id ? "Edit savings goal" : "New savings goal"}</h2><p className="form-hint">Choose a target that feels achievable. Add contributions as you save.</p></div>
      <label className="form-field">Goal name<input name="name" required maxLength={80} placeholder="Emergency fund" defaultValue={goalDraft.name} /></label>
      <label className="form-field">Target amount<input name="target_amount" required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="₹" defaultValue={goalDraft.target_amount || ""} /></label>
      <label className="form-field">Target date <small>Optional</small><input name="target_date" type="date" defaultValue={goalDraft.target_date} /></label>
      <div className="form-actions"><button type="button" onClick={() => setGoalDraft(null)}>Cancel</button><button className="primary">{goalDraft.id ? "Save changes" : "Create goal"}</button></div>
    </form></div>}
    {goalStarter && <div className="shade" onClick={() => setGoalStarter(false)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      const id = crypto.randomUUID();
      const body = {
        id,
        name: "Emergency fund",
        target_amount: starterTarget,
        target_date: starterTargetDate,
        starting_amount: starterSaved,
      };
      if (await saveResource("/goals", "POST", body)) setGoalStarter(false);
    }}>
      <div><h2>Build your first savings goal</h2><p className="form-hint">A simple starting point: save one month of essential expenses. Adjust the numbers to fit you.</p></div>
      <label className="form-field">Essential monthly expenses<input required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="₹" value={starterValues.essentials} onChange={e => setStarterValues({ ...starterValues, essentials: e.target.value })} /></label>
      <label className="form-field">Already saved toward this goal<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="₹0" value={starterValues.alreadySaved} onChange={e => setStarterValues({ ...starterValues, alreadySaved: e.target.value })} /></label>
      <label className="form-field">Comfortable monthly saving<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="₹" value={starterValues.monthlySaving} onChange={e => setStarterValues({ ...starterValues, monthlySaving: e.target.value })} /></label>
      {starterTarget > 0 && <div className="goal-starter-preview" aria-live="polite">
        <strong>Suggested first milestone: {inr(starterTarget)}</strong>
        <p>{starterRemaining === 0 ? "Your amount already set aside meets this milestone." :
          starterMonths ? `With ${inr(starterMonthly)} per month, you could reach it in about ${starterMonths} ${starterMonths === 1 ? "month" : "months"} (${displayDate(starterTargetDate!)}).` :
            "Add a monthly saving amount to estimate a target date."}</p>
        <small>Only the amount you say is already set aside will count as saved progress. You can edit this goal later.</small>
      </div>}
      <div className="form-actions"><button type="button" onClick={() => setGoalStarter(false)}>Cancel</button><button className="primary" disabled={starterTarget <= 0}>Create goal</button></div>
    </form></div>}
    {contributionGoal && <div className="shade" onClick={() => setContributionGoal(null)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      if (await saveResource(`/goals/${contributionGoal.id}/contributions`, "POST", { id: contributionId, amount: Number(fields.get("amount")), date: fields.get("date") })) setContributionGoal(null);
    }}>
      <div><h2>Add to {contributionGoal.name}</h2><p className="form-hint">This contribution will update your goal progress.</p></div>
      <label className="form-field">Amount<input name="amount" autoFocus required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="₹" /></label>
      <label className="form-field">Contribution date<input name="date" required type="date" max={today()} defaultValue={today()} /></label>
      <div className="form-actions"><button type="button" onClick={() => setContributionGoal(null)}>Cancel</button><button className="primary">Save contribution</button></div>
    </form></div>}
    {billDraft && <div className="shade" onClick={() => setBillDraft(null)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      const body = {
        name: String(fields.get("name") || "").trim(),
        amount: Number(fields.get("amount")),
        category: String(fields.get("category") || "Bills"),
        method: String(fields.get("method") || "UPI"),
        frequency: String(fields.get("frequency") || "monthly"),
        next_due: String(fields.get("next_due") || ""),
        ...(billDraft.isNew ? { id: billDraft.id } : {}),
      };
      if (await saveResource(billDraft.isNew ? "/bills" : `/bills/${billDraft.id}`, billDraft.isNew ? "POST" : "PUT", body)) setBillDraft(null);
    }}>
      <div><h2>{billDraft.id ? "Edit recurring bill" : "Add recurring bill"}</h2><p className="form-hint">Ledger will remind you in the app; it will never charge automatically.</p></div>
      <label className="form-field">Bill name<input name="name" required maxLength={80} placeholder="Internet" defaultValue={billDraft.name} /></label>
      <label className="form-field">Amount<input name="amount" required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="₹" defaultValue={billDraft.amount || ""} /></label>
      <div className="form-grid">
        <label className="form-field">Category<select name="category" defaultValue={billDraft.category}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="form-field">Payment method<select name="method" defaultValue={billDraft.method}>{["UPI", "Card", "Cash", "Bank"].map(c => <option key={c}>{c}</option>)}</select></label>
      </div>
      <div className="form-grid">
        <label className="form-field">Repeats<select name="frequency" defaultValue={billDraft.frequency}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
        <label className="form-field">Next due<input name="next_due" required type="date" defaultValue={billDraft.next_due} /></label>
      </div>
      <div className="form-actions"><button type="button" onClick={() => setBillDraft(null)}>Cancel</button><button className="primary">{billDraft.id ? "Save changes" : "Add bill"}</button></div>
    </form></div>}
    {payBill && <div className="shade" onClick={() => setPayBill(null)}><form className="sheet" onClick={e => e.stopPropagation()} onSubmit={async e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      if (await saveResource(`/bills/${payBill.id}/pay`, "POST", { due_date: payBill.next_due, paid_date: fields.get("paid_date") })) setPayBill(null);
    }}>
      <div><h2>Confirm {payBill.name} payment</h2><p className="form-hint">This records a {inr(Number(payBill.amount))} expense and advances the next due date.</p></div>
      <label className="form-field">Paid on<input name="paid_date" required type="date" max={today()} defaultValue={today()} /></label>
      <div className="form-actions"><button type="button" onClick={() => setPayBill(null)}>Cancel</button><button className="primary">Confirm payment</button></div>
    </form></div>}
  </>;
}
