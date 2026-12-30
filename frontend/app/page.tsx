"use client";
import { useEffect, useState } from "react";

type Tx = { id: string; type: "expense" | "income"; amount: number; category: string; description: string; date: string; method: string };
type Data = { tx: Tx[]; budgets: { category: string; amount: number }[] };
const API = process.env.NEXT_PUBLIC_API_URL;
const CATS = ["Food", "Groceries", "Transport", "Rent", "Bills", "Shopping", "Health", "Fun", "Travel", "Investment", "Salary", "Freelance", "Other"];
const COLORS = ["#7c8cff", "#4fd6a8", "#ff7a90", "#ffc466", "#66d0ff", "#c58bff", "#ff9e66", "#a4e063"];
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const today = () => new Date().toLocaleDateString("en-CA");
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

function Bars({ rows, limits }: { rows: { k: string; total: number; n: number }[]; limits?: Record<string, number> }) {
  const max = Math.max(1, ...rows.map(r => r.total));
  return <>{rows.map(r => {
    const lim = limits?.[r.k];
    return <div key={r.k}><div className="row"><span>{r.k} <small>({r.n})</small></span><span>{inr(r.total)}{lim ? <small> of {inr(lim)}</small> : null}</span></div>
      <div className="track"><i style={{ width: `${Math.min(100, r.total / (lim || max) * 100)}%`, background: lim && r.total > lim ? "var(--bad)" : undefined }} /></div></div>;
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
  const [data, setData] = useState<Data>({ tx: [], budgets: [] });
  const [tab, setTab] = useState("Home");
  const [month, setMonth] = useState("");
  const [edit, setEdit] = useState<Tx | null>(null);
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ from: "", to: "", type: "expense", cat: "", by: "Category" });

  const call = async (path: string, method = "GET", body?: unknown, k = key) => {
    const r = await fetch(API + path, { method, headers: { "x-app-key": k, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error((await r.json()).error);
    return r.json();
  };
  const load = async (k = key) => {
    try { const d = await call("/data", "GET", undefined, k); setData(d); localStorage.setItem("data", JSON.stringify(d)); setMsg(""); }
    catch (e: any) { setMsg(`Couldn’t sync: ${e.message}`); if (e.message === "Wrong key") setKey(""); }
  };
  useEffect(() => {
    setMonth(today().slice(0, 7));
    const k = localStorage.getItem("key") || "";
    const c = localStorage.getItem("data");
    if (c) setData(JSON.parse(c)); // show cached data instantly
    if (k) { setKey(k); load(k); }
  }, []);
  // Optimistic: update the screen first, then sync.
  const mutate = async (next: Data, path: string, method: string, body?: unknown) => {
    setData(next); localStorage.setItem("data", JSON.stringify(next));
    try { await call(path, method, body); setMsg(""); }
    catch (e: any) { await load(); setMsg(`Not saved: ${e.message}`); }
  };
  const blank = (): Tx => ({ id: crypto.randomUUID(), type: "expense", amount: 0, category: "Food", description: "", date: today(), method: "UPI" });

  if (!key) return <main><form className="card sheet" onSubmit={e => { e.preventDefault(); const k = new FormData(e.currentTarget).get("k") as string; localStorage.setItem("key", k); setKey(k); load(k); }}>
    <h2>Unlock Ledger</h2><input name="k" type="password" placeholder="Your app key" required /><button className="primary">Unlock</button><small>{msg}</small></form></main>;

  const inMonth = data.tx.filter(t => t.date.startsWith(month));
  const spent = inMonth.filter(t => t.type === "expense");
  const out = sum(spent), inc = sum(inMonth) - out;
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const elapsed = month === today().slice(0, 7) ? new Date().getDate() : days;
  const cats = group(spent, t => t.category).sort((a, b) => b.total - a.total);
  let acc = 0;
  const donut = cats.map((c, i) => `${COLORS[i % 8]} ${acc / out * 360}deg ${(acc += c.total) / out * 360}deg`).join();
  const limits = Object.fromEntries(data.budgets.map(b => [b.category, Number(b.amount)]));
  const trend = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7))
    .map(k => ({ k, total: sum(data.tx.filter(t => t.type === "expense" && t.date.startsWith(k))), n: data.tx.filter(t => t.type === "expense" && t.date.startsWith(k)).length }));
  const found = data.tx.filter(t => (q ? true : t.date.startsWith(month)) && `${t.description} ${t.category} ${t.method} ${t.amount}`.toLowerCase().includes(q.toLowerCase()));
  const picked = data.tx.filter(t => (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.type || t.type === f.type) && (!f.cat || t.category === f.cat));
  const rows = group(picked, GROUPS[f.by]).sort((a, b) => f.by === "Month" || f.by === "Day" ? a.k.localeCompare(b.k) : b.total - a.total);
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
      <div className="row"><h2>{tab}</h2><input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} /></div>
      {msg && <div className="card" role="alert">{msg}</div>}
      {tab === "Home" && <>
        <div><small>Spent this month</small><h1>{inr(out)}</h1><small>Income {inr(inc)}. Net {inr(inc - out)}. Savings rate {inc ? Math.round((inc - out) / inc * 100) : 0}%.</small></div>
        <div className="cols">
          <div className="card"><h2>Where it went</h2>{out > 0 && <div className="donut" style={{ background: `conic-gradient(${donut})` }} />}<Bars rows={cats} limits={limits} /></div>
          <div className="card"><h2>Daily spending</h2><div className="bars">{Array.from({ length: days }, (_, i) => {
            const v = sum(spent.filter(t => Number(t.date.slice(8)) === i + 1));
            return <i key={i} title={`Day ${i + 1}: ${inr(v)}`} style={{ height: `${v / Math.max(1, ...group(spent, t => t.date).map(d => d.total)) * 100}%` }} />;
          })}</div><p><small>Average {inr(out / elapsed)} a day. On pace for {inr(out / elapsed * days)}.</small></p></div>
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
      {tab === "Budgets" && <section className="card budget-card">
        <div className="budget-intro"><h2>Monthly budgets</h2><p>Set a spending limit for each category. Changes save when you leave a field.</p></div>
        <div className="budget-list">{CATS.map(c => <label className="budget-row" key={c}>
          <span className="budget-category">{c}<small>Monthly limit</small></span>
          <span className="budget-input"><span aria-hidden="true">₹</span><input aria-label={`${c} monthly budget`} type="number" inputMode="decimal" min="0" placeholder="No limit" key={limits[c]} defaultValue={limits[c] || ""} onBlur={e => {
            const amount = Number(e.target.value);
            if (amount !== (limits[c] || 0)) mutate({ ...data, budgets: [...data.budgets.filter(b => b.category !== c), ...(amount ? [{ category: c, amount }] : [])] }, "/budgets", "PUT", { category: c, amount });
          }} /></span>
        </label>)}</div>
      </section>}
    </main>
    <nav aria-label="Main navigation">
      {(["Home", "History"] as const).map(t => <button type="button" key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
        <TabIcon name={t} /><span className="nav-label">{t}</span>
      </button>)}
      <button type="button" className="add-tab" aria-label="Add transaction" onClick={() => setEdit(blank())}>
        <span className="add-tab-icon"><TabIcon name="Add" /></span><span className="nav-label">Add</span>
      </button>
      {(["Analyze", "Budgets"] as const).map(t => <button type="button" key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
        <TabIcon name={t} /><span className="nav-label">{t}</span>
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
  </>;
}
