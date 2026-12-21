"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, Check, ChevronDown, Download, HardHat, Scale, Search, Table2, Wallet, X, ListOrdered } from "lucide-react";
import { type Data, type Entry, money, fdate, fyOf, fyLabel, MONTHS, today, downloadCsv, fromPaise } from "@/lib/admin/data";
import { Sheet, Tip, Field } from "./ui";

// Two series, colour-checked for colour-blind readers: earnings teal-green, expenses amber.
const EARN = "#00a17d";
const SPEND = "#f2a600";

type Bucket = { label: string; short: string; earn: number; spend: number; key: number };

/** Short money for chart axes: ₹1.2Cr, ₹3.4L, ₹25K */
function compact(p: number, cur: string) {
  const r = Math.abs(p / 100);
  const s = r >= 1e7 ? (r / 1e7).toFixed(r >= 1e8 ? 0 : 1) + "Cr" : r >= 1e5 ? (r / 1e5).toFixed(r >= 1e6 ? 0 : 1) + "L" : r >= 1e3 ? Math.round(r / 1e3) + "K" : String(Math.round(r));
  return (p < 0 ? "−" : "") + cur + s.replace(".0", "");
}
/** A round step for 4 gridlines, so the axis reads ₹1L, ₹2L, ₹3L… */
function niceStep(max: number) {
  const raw = Math.max(max, 100) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ---------------------------------------------------------------- bar chart
function Bars({ data, cur, selected, onPick }: { data: Bucket[]; cur: string; selected: number | null; onPick: (k: number | null) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 240, L = 52, B = 26, T = 12;
  const step = niceStep(Math.max(1, ...data.map((d) => Math.max(d.earn, d.spend))));
  const max = step * 4;
  const cw = (W - L) / data.length;
  const bw = Math.max(4, Math.min(28, (cw - 12) / 2));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const bar = (x: number, v: number, color: string) => {
    if (v <= 0) return null;
    const top = y(v), h = H - B - top, r = Math.min(4, h, bw / 2);
    // rounded top, square base on the axis
    return <path d={`M${x},${H - B} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - B} Z`} fill={color} />;
  };
  const tip = hover ?? null;
  const td = tip !== null ? data.find((d) => d.key === tip) : undefined;
  const ti = td ? data.indexOf(td) : 0;

  return (
    <div className="adm-chart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Earnings and expenses by period. The same numbers are in the table below.">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 8} y={y(t)} className="ytick" dominantBaseline="middle" textAnchor="end">{t ? compact(t, cur) : "0"}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = L + i * cw + (cw - (bw * 2 + 2)) / 2;
          const dim = selected !== null && selected !== d.key;
          return (
            <g key={d.key} opacity={dim ? 0.35 : 1}>
              {(hover === d.key || selected === d.key) && <rect x={L + i * cw + 1} y={T} width={cw - 2} height={H - T - B} className="hl" rx={6} />}
              {bar(x0, d.earn, EARN)}
              {bar(x0 + bw + 2, d.spend, SPEND)}
              <text x={L + i * cw + cw / 2} y={H - 8} className={"xtick" + (selected === d.key ? " on" : "")} textAnchor="middle">{d.short}</text>
              {/* hit target: the whole column */}
              <rect x={L + i * cw} y={0} width={cw} height={H} fill="transparent" style={{ cursor: "pointer" }}
                onMouseEnter={() => setHover(d.key)} onClick={() => { setHover(d.key); onPick(selected === d.key ? null : d.key); }}>
                <title>{`${d.label}: earned ${money(d.earn, cur)}, spent ${money(d.spend, cur)}`}</title>
              </rect>
            </g>
          );
        })}
        <line x1={L} x2={W} y1={H - B} y2={H - B} className="axis" />
      </svg>
      {td && (
        <div className="adm-chart-tip" style={{ left: `${((L + ti * cw + cw / 2) / W) * 100}%` }} role="status">
          <b>{td.label}</b>
          <span><i style={{ background: EARN }} />Earned <b>{money(td.earn, cur)}</b></span>
          <span><i style={{ background: SPEND }} />Spent <b>{money(td.spend, cur)}</b></span>
          <span className={td.earn - td.spend < 0 ? "neg" : ""}>Net <b>{money(td.earn - td.spend, cur)}</b></span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- searchable site picker
function SitePicker({ d, value, onChange }: { d: Data; value: number | null; onChange: (id: number | null) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const name = value === null ? "All sites" : d.sites.find((s) => s.id === value)?.name ?? "All sites";
  const list = d.sites.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <button className="adm-pickbtn" onClick={() => { setQ(""); setOpen(true); }} aria-haspopup="dialog">
        <Building2 size={18} aria-hidden /><span><small>Site</small>{name}</span><ChevronDown size={18} aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose a site">
        <Field icon={Search}>
          <input type="search" aria-label="Search sites" placeholder="Search sites" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </Field>
        <ul className="adm-menu adm-picklist">
          {!q && (
            <li><button onClick={() => { onChange(null); setOpen(false); }}><Building2 size={18} aria-hidden /><span>All sites</span>{value === null && <Check size={18} aria-hidden />}</button></li>
          )}
          {list.map((s) => (
            <li key={s.id}><button onClick={() => { onChange(s.id); setOpen(false); }}><Building2 size={18} aria-hidden /><span>{s.name}{s.archived && <small> (hidden)</small>}</span>{value === s.id && <Check size={18} aria-hidden />}</button></li>
          ))}
          {list.length === 0 && <li className="adm-empty">No site matches “{q}”.</li>}
        </ul>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- the dashboard
export function Dashboard({ d, openSite }: { d: Data; openSite: (id: number) => void }) {
  const cur = d.settings.currency;
  const start = d.settings.fy_start_month;
  const thisFy = fyOf(today(), start);
  const all = useMemo(() => d.entries.filter((e) => !e.deleted_at), [d]);
  const fys = useMemo(() => [...new Set([thisFy, ...all.map((e) => fyOf(e.entry_date, start))])].sort((a, b) => b - a), [all, start, thisFy]);

  const [site, setSite] = useState<number | null>(null);
  const [year, setYear] = useState<number | "all">(thisFy);
  const [month, setMonth] = useState<number | null>(null); // 0..11 within the financial year
  const [kind, setKind] = useState<"all" | "credit" | "pay">("all");
  const [q, setQ] = useState("");
  const [table, setTable] = useState(false);
  const [more, setMore] = useState(30);

  const party = (e: Entry) => (e.type === "pay" ? d.parties.find((p) => p.id === e.party_id)?.name ?? "?" : `Received · ${e.mode}`);
  const siteName = (id: number) => d.sites.find((s) => s.id === id)?.name ?? "?";
  const monthIdx = (e: Entry) => (Number(e.entry_date.slice(5, 7)) - start + 12) % 12;
  const needle = q.trim().toLowerCase();

  // site + search apply to everything; year/month choose the period
  const scoped = all.filter((e) =>
    (site === null || e.site_id === site) &&
    (!needle || [party(e), siteName(e.site_id), e.note, e.ref_no, e.mode].some((x) => x?.toLowerCase().includes(needle))));
  const inYear = year === "all" ? scoped : scoped.filter((e) => fyOf(e.entry_date, start) === year);
  const period = month === null || year === "all" ? inYear : inYear.filter((e) => monthIdx(e) === month);

  const sum = (list: Entry[], t: "pay" | "credit") => list.reduce((s, e) => s + (e.type === t ? e.amount : 0), 0);
  const earn = sum(period, "credit"), spend = sum(period, "pay"), net = earn - spend;

  // chart buckets: months of the chosen year, or one bar per year
  const buckets: Bucket[] = year === "all"
    ? [...fys].reverse().map((y) => {
        const l = scoped.filter((e) => fyOf(e.entry_date, start) === y);
        return { key: y, label: `FY ${fyLabel(y, start)}`, short: fyLabel(y, start), earn: sum(l, "credit"), spend: sum(l, "pay") };
      })
    : Array.from({ length: 12 }, (_, i) => {
        const l = inYear.filter((e) => monthIdx(e) === i);
        const m = MONTHS[(start - 1 + i) % 12];
        const calYear = (year as number) + ((start - 1 + i) >= 12 ? 1 : 0);
        return { key: i, label: `${m} ${calYear}`, short: m, earn: sum(l, "credit"), spend: sum(l, "pay") };
      });
  const activeMonths = buckets.filter((b) => b.earn || b.spend).length || 1;

  // breakdowns for the period
  const bySite = new Map<number, { earn: number; spend: number }>();
  for (const e of period) {
    const r = bySite.get(e.site_id) ?? { earn: 0, spend: 0 };
    if (e.type === "credit") r.earn += e.amount; else r.spend += e.amount;
    bySite.set(e.site_id, r);
  }
  const siteRows = [...bySite.entries()].map(([id, r]) => ({ id, name: siteName(id), ...r })).sort((a, b) => b.spend + b.earn - (a.spend + a.earn));
  const byParty = new Map<string, number>();
  for (const e of period) if (e.type === "pay") byParty.set(party(e), (byParty.get(party(e)) ?? 0) + e.amount);
  const partyRows = [...byParty.entries()].sort((a, b) => b[1] - a[1]);
  const topParty = partyRows[0]?.[1] || 1;
  const byMode = new Map<string, number>();
  for (const e of period) if (e.type === "credit") byMode.set(e.mode ?? "?", (byMode.get(e.mode ?? "?") ?? 0) + e.amount);
  const modeRows = [...byMode.entries()].sort((a, b) => b[1] - a[1]);

  const list = period.filter((e) => kind === "all" || e.type === kind).sort((a, b) => (a.entry_date === b.entry_date ? b.created_at.localeCompare(a.created_at) : a.entry_date < b.entry_date ? 1 : -1));

  const periodName =
    (year === "all" ? "All years" : month !== null ? buckets[month].label : `FY ${fyLabel(year, start)}`) +
    (site !== null ? ` · ${siteName(site)}` : "");

  function csv() {
    downloadCsv(`Report - ${periodName.replace(/[^\w\- ]+/g, " ")}.csv`, [
      ["Date", "Site", "Type", "Particulars", "Note", "Ref. no.", "Earned", "Spent"],
      ...list.map((e) => [fdate(e.entry_date), siteName(e.site_id), e.type === "pay" ? "Expense" : "Earning", party(e), e.note ?? "", e.ref_no ?? "", e.type === "credit" ? fromPaise(e.amount) : "", e.type === "pay" ? fromPaise(e.amount) : ""]),
      ["", "", "", "Total", "", "", fromPaise(kind === "pay" ? 0 : earn), fromPaise(kind === "credit" ? 0 : spend)],
    ]);
  }
  const clear = () => { setSite(null); setYear(thisFy); setMonth(null); setKind("all"); setQ(""); };
  const filtered = site !== null || year !== thisFy || month !== null || kind !== "all" || !!q;

  return (
    <div className="adm-dash">
      {/* filters, in one place above everything */}
      <section className="adm-card adm-filters">
        <div className="adm-head">
          <h2>Reports</h2>
          {filtered && <button className="adm-link" onClick={clear}><X size={15} aria-hidden /> Clear filters</button>}
        </div>
        <SitePicker d={d} value={site} onChange={(v) => { setSite(v); setMore(30); }} />
        <div className="adm-two">
          <div>
            <label htmlFor="ry">Year</label>
            <select id="ry" value={String(year)} onChange={(e) => { setYear(e.target.value === "all" ? "all" : Number(e.target.value)); setMonth(null); }}>
              {fys.map((y) => <option key={y} value={y}>FY {fyLabel(y, start)}</option>)}
              <option value="all">All years</option>
            </select>
          </div>
          <div>
            <label htmlFor="rm">Month</label>
            <select id="rm" value={month === null ? "" : String(month)} disabled={year === "all"} onChange={(e) => setMonth(e.target.value === "" ? null : Number(e.target.value))}>
              <option value="">All months</option>
              {year !== "all" && buckets.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
            </select>
          </div>
        </div>
        <div className="adm-search" style={{ marginTop: 10 }}>
          <Field icon={Search}>
            <input type="search" aria-label="Search entries" placeholder="Search contractor, note, ref. no." value={q} onChange={(e) => setQ(e.target.value)} />
          </Field>
          {q && <button className="adm-iconbtn adm-clear" aria-label="Clear search" onClick={() => setQ("")}><X size={18} aria-hidden /></button>}
        </div>
      </section>

      <p className="adm-period">{periodName}</p>

      <div className="adm-kpis four">
        <div className="adm-kpi"><span className="lbl"><ArrowDownLeft size={15} aria-hidden style={{ color: EARN }} /> Earnings</span><b>{money(earn, cur)}</b><small>Money received</small></div>
        <div className="adm-kpi"><span className="lbl"><ArrowUpRight size={15} aria-hidden style={{ color: "#b07a00" }} /> Expenses</span><b>{money(spend, cur)}</b><small>Money paid out</small></div>
        <div className={"adm-kpi" + (net < 0 ? " neg" : "")}><span className="lbl"><Scale size={15} aria-hidden /> Net</span><b className="net">{money(net, cur)}</b><small>{earn ? `${Math.round((spend / earn) * 100)}% of earnings spent` : "Earnings minus expenses"}</small></div>
        <div className="adm-kpi"><span className="lbl"><ListOrdered size={15} aria-hidden /> Entries</span><b>{period.length}</b>
          <small>{year !== "all" && month === null ? `Avg. spend ${compact(Math.round(spend / activeMonths), cur)} a month` : `${plural(period.filter((e) => e.type === "pay").length, "payment")} · ${plural(period.filter((e) => e.type === "credit").length, "credit")}`}</small>
        </div>
      </div>

      <section className="adm-card">
        <div className="adm-head">
          <h2>{year === "all" ? "Year by year" : "Month by month"}</h2>
          <button className="adm-btn sm ghost" onClick={() => setTable(!table)} aria-pressed={table}><Table2 size={16} aria-hidden /> {table ? "Chart" : "Table"}</button>
        </div>
        <div className="adm-chart-legend">
          <span><i style={{ background: EARN }} /> Earnings</span>
          <span><i style={{ background: SPEND }} /> Expenses</span>
          <Tip>{year === "all" ? "Each pair of bars is one financial year." : "Tap a month to filter the whole report to it. Tap it again to show the full year."}</Tip>
        </div>
        {table ? (
          <div className="adm-tbl">
            <table className="adm-plain">
              <thead><tr><th>{year === "all" ? "Year" : "Month"}</th><th className="n">Earnings</th><th className="n">Expenses</th><th className="n">Net</th></tr></thead>
              <tbody>
                {buckets.map((b) => (
                  <tr key={b.key} className={month === b.key ? "sel" : ""}>
                    <td>{b.label}</td><td className="n">{money(b.earn, cur)}</td><td className="n">{money(b.spend, cur)}</td>
                    <td className={"n" + (b.earn - b.spend < 0 ? " neg" : "")}>{money(b.earn - b.spend, cur)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total</td><td className="n">{money(buckets.reduce((s, b) => s + b.earn, 0), cur)}</td><td className="n">{money(buckets.reduce((s, b) => s + b.spend, 0), cur)}</td><td className="n">{money(buckets.reduce((s, b) => s + b.earn - b.spend, 0), cur)}</td></tr></tfoot>
            </table>
          </div>
        ) : (
          <Bars data={buckets} cur={cur} selected={year === "all" ? null : month} onPick={(k) => { if (year === "all") { if (k !== null) setYear(k); } else setMonth(k); }} />
        )}
      </section>

      <div className="adm-dash-grid">
        <section className="adm-card">
          <h2><Building2 size={18} aria-hidden /> By site</h2>
          {siteRows.length === 0 ? <p className="adm-empty">No entries in this period.</p> : (
            <ul className="adm-list">
              {siteRows.map((r) => (
                <li key={r.id}>
                  <button className="adm-listrow" onClick={() => openSite(r.id)}>
                    <span className="main">{r.name}<small>Earned {money(r.earn, cur)} · Spent {money(r.spend, cur)}</small></span>
                    <span className={"amt " + (r.earn - r.spend < 0 ? "out" : "")}>{money(r.earn - r.spend, cur)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-card">
          <h2><HardHat size={18} aria-hidden /> Top contractors</h2>
          {partyRows.length === 0 ? <p className="adm-empty">No payments in this period.</p> : (
            <ul className="adm-hbars">
              {partyRows.slice(0, 8).map(([n, v]) => (
                <li key={n}><span className="n1">{n}</span><b>{money(v, cur)}</b><span className="bar"><i style={{ width: `${(v / topParty) * 100}%`, background: SPEND }} /></span></li>
              ))}
              {partyRows.length > 8 && <li className="adm-hint">+ {partyRows.length - 8} more in the Vendors report</li>}
            </ul>
          )}
        </section>

        <section className="adm-card">
          <h2><Wallet size={18} aria-hidden /> Earnings by mode</h2>
          {modeRows.length === 0 ? <p className="adm-empty">No earnings in this period.</p> : (
            <ul className="adm-hbars">
              {modeRows.map(([n, v]) => (
                <li key={n}><span className="n1">{n}</span><b>{money(v, cur)}</b><span className="bar"><i style={{ width: `${(v / (modeRows[0][1] || 1)) * 100}%`, background: EARN }} /></span></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="adm-card">
        <div className="adm-head">
          <h2>Entries</h2>
          <button className="adm-btn sm ghost" onClick={csv} title="Download these entries for Excel"><Download size={16} aria-hidden /> CSV</button>
        </div>
        <div className="adm-seg small" role="radiogroup" aria-label="Show">
          {([["all", "All"], ["credit", "Earnings"], ["pay", "Expenses"]] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
        {list.length === 0 ? <p className="adm-empty">No entries match these filters.</p> : (
          <ul className="adm-list" style={{ marginTop: 6 }}>
            {list.slice(0, more).map((e) => (
              <li key={e.id}>
                <button className="adm-listrow" onClick={() => openSite(e.site_id)}>
                  <span className={"adm-dot " + (e.type === "pay" ? "amber" : "teal")}>{e.type === "pay" ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownLeft size={16} aria-hidden />}</span>
                  <span className="main">{party(e)}<small>{siteName(e.site_id)} · {fdate(e.entry_date)}{e.note ? ` · ${e.note}` : ""}</small></span>
                  <span className="amt">{e.type === "pay" ? "−" : "+"}{money(e.amount, cur)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {list.length > more && <button className="adm-btn ghost" onClick={() => setMore(more + 50)}>Show more ({list.length - more} left)</button>}
      </section>
    </div>
  );
}
