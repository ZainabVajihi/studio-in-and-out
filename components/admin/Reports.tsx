"use client";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, ChevronRight, Download, Inbox, Pencil, Plus, RotateCcw, Search, Trash2, X, Hash, UserRound } from "lucide-react";
import { type Admin, type Data, type Entry, sb, money, fdate, fyOf, fyLabel, MONTHS, nameKey, friendlyError, downloadCsv, fromPaise } from "@/lib/admin/data";
import { EntryForm } from "./EntryForm";
import { Tip, Sheet, Field } from "./ui";

const live = (d: Data) => d.entries.filter((e) => !e.deleted_at);
const byDate = (a: Entry, b: Entry) => (a.entry_date === b.entry_date ? a.created_at.localeCompare(b.created_at) : a.entry_date < b.entry_date ? -1 : 1);

/** Sites that have entries or were added in Settings, A to Z. */
function siteNames(d: Data) {
  const used = new Set(live(d).map((e) => e.site_id));
  return d.sites.filter((s) => used.has(s.id) || !s.archived).sort((a, b) => a.name.localeCompare(b.name));
}
function who(d: Data, email: string | null) {
  if (!email) return "";
  return d.admins.find((a) => a.email === email)?.name ?? email;
}
function Empty({ text, action }: { text: string; action?: React.ReactNode }) {
  return <div className="adm-card adm-emptystate"><Inbox size={36} aria-hidden /><p>{text}</p>{action}</div>;
}

// ---------------------------------------------------------------- Ledger
type LedgerProps = {
  d: Data; me: Admin; flash: (m: string) => void;
  siteId: number | null; setSiteId: (id: number) => void;
  addEntry: (k: "pay" | "credit") => void; avatars: Record<string, string>;
};

export function Ledger({ d, me, flash, siteId, setSiteId, addEntry, avatars }: LedgerProps) {
  const sites = siteNames(d);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [picked, setPicked] = useState<Entry | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "pay" | "credit">("all");
  const owner = me.role === "owner";
  const cur = d.settings.currency;

  if (!sites.length)
    return <Empty text="No entries yet. Add a payment or credit to start a site's account book." action={<button className="adm-btn sm" onClick={() => addEntry("pay")}><Plus size={16} aria-hidden /> New entry</button>} />;
  const site = sites.find((s) => s.id === siteId) ?? sites[0];
  const rows = live(d).filter((e) => e.site_id === site.id).sort(byDate);
  const deleted = d.entries.filter((e) => e.deleted_at && e.site_id === site.id).sort(byDate);
  const party = (e: Entry) => (e.type === "pay" ? d.parties.find((p) => p.id === e.party_id)?.name ?? "?" : `Received · ${e.mode}`);

  let bal = 0, cr = 0, dr = 0;
  const lines = rows.map((e) => {
    if (e.type === "credit") { bal += e.amount; cr += e.amount; } else { bal -= e.amount; dr += e.amount; }
    return { e, bal };
  });
  const needle = q.trim().toLowerCase();
  const shown = lines.filter(({ e }) =>
    (only === "all" || e.type === only) &&
    (!needle || [party(e), e.note, e.ref_no, fdate(e.entry_date), String(e.amount / 100)].some((x) => x?.toLowerCase().includes(needle))),
  );
  const filtered = only !== "all" || !!needle;

  async function setDeleted(e: Entry, del: boolean) {
    const { error } = await sb!.from("entries").update({ deleted_at: del ? new Date().toISOString() : null }).eq("id", e.id);
    setConfirmDel(false);
    setPicked(null);
    flash(error ? friendlyError(error) : del ? "Entry deleted. You can restore it at the bottom of the ledger." : "Entry restored");
  }

  function csv() {
    let b = 0;
    downloadCsv(`Ledger - ${site.name}.csv`, [
      ["Date", "Particulars", "Note", "Ref. no.", "Paid (Dr)", "Received (Cr)", "Balance", "Entered by"],
      ...rows.map((e) => {
        b += e.type === "credit" ? e.amount : -e.amount;
        return [fdate(e.entry_date), party(e), e.note ?? "", e.ref_no ?? "", e.type === "pay" ? fromPaise(e.amount) : "", e.type === "credit" ? fromPaise(e.amount) : "", fromPaise(b), who(d, e.created_by)];
      }),
      ["", "Total", "", "", fromPaise(dr), fromPaise(cr), fromPaise(cr - dr), ""],
    ]);
  }

  if (editing)
    return <EntryForm kind={editing.type} d={d} entry={editing} onCancel={() => setEditing(null)} onSaved={(m) => { setEditing(null); flash(m); }} />;

  const AddedBy = ({ e }: { e: Entry }) => {
    const a = d.admins.find((x) => x.email === e.created_by);
    if (!a) return null;
    return avatars[a.email]
      ? <img className="adm-mini-av" src={avatars[a.email]} alt="" title={`Added by ${a.name}`} />
      : <span className="adm-mini-av" title={`Added by ${a.name}`} aria-hidden>{a.name[0]}</span>;
  };

  return (
    <div className="adm-card">
      <div className="adm-head">
        <h2>Account book</h2>
        <button className="adm-btn sm ghost" onClick={csv} title="Download this site's ledger for Excel"><Download size={16} aria-hidden /> CSV</button>
      </div>
      <label htmlFor="lsite" className="adm-sr">Site</label>
      <Field icon={Building2}>
        <select id="lsite" className="adm-sitepick" value={site.id} onChange={(e) => { setSiteId(Number(e.target.value)); setQ(""); }}>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>

      <div className="adm-stats">
        <div><span><ArrowUpRight size={13} aria-hidden /> Paid</span><b>{money(dr, cur)}</b></div>
        <div><span><ArrowDownLeft size={13} aria-hidden /> Received</span><b>{money(cr, cur)}</b></div>
        <div className={cr - dr < 0 ? "neg" : ""}><span>Balance</span><b>{money(cr - dr, cur)}</b></div>
      </div>

      {rows.length > 0 && (
        <div className="adm-filter">
          <div className="adm-search">
            <Field icon={Search}>
              <input type="search" aria-label="Search this ledger" placeholder="Search name, note, ref. or amount" value={q} onChange={(e) => setQ(e.target.value)} />
            </Field>
            {q && <button className="adm-iconbtn adm-clear" aria-label="Clear search" onClick={() => setQ("")}><X size={18} aria-hidden /></button>}
          </div>
          <div className="adm-seg small" role="radiogroup" aria-label="Show">
            {([["all", "All"], ["pay", "Paid"], ["credit", "Received"]] as const).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={only === k} className={only === k ? "on" : ""} onClick={() => setOnly(k)}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {/* phones: one entry per row */}
      <ul className="adm-booklist">
        {rows.length === 0 && <li className="adm-empty">No entries for this site yet.</li>}
        {rows.length > 0 && shown.length === 0 && <li className="adm-empty">Nothing matches. <button className="adm-link" onClick={() => { setQ(""); setOnly("all"); }}>Clear filters</button></li>}
        {shown.map(({ e, bal }) => (
          <li key={e.id}>
            <button className="adm-bookrow" onClick={() => { setPicked(e); setConfirmDel(false); }}>
              <span className={"adm-dot " + (e.type === "pay" ? "red" : "green")}>{e.type === "pay" ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownLeft size={16} aria-hidden />}</span>
              <span className="who">{party(e)}<small>{fdate(e.entry_date)}{e.note ? ` · ${e.note}` : ""}</small></span>
              <span className="nums">
                <span className={"amt " + (e.type === "pay" ? "out" : "in")}>{e.type === "pay" ? "−" : "+"}{money(e.amount, cur)}</span>
                {!filtered && <span className={"bal" + (bal < 0 ? " neg" : "")}>Bal. {money(bal, cur)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {/* laptop: the account-book table */}
      <div className="adm-tbl adm-book-wrap">
        <table className="adm-book">
          <thead>
            <tr><th>Date</th><th>Particulars</th><th>Ref. no.</th><th className="n">Paid (Dr)</th><th className="n">Received (Cr)</th>{!filtered && <th className="n">Balance</th>}<th aria-label="Added by" /></tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={7} className="adm-empty">{rows.length ? "Nothing matches." : "No entries for this site yet."}</td></tr>}
            {shown.map(({ e, bal }) => (
              <tr key={e.id} tabIndex={0} onClick={() => { setPicked(e); setConfirmDel(false); }} onKeyDown={(k) => { if (k.key === "Enter") { setPicked(e); setConfirmDel(false); } }}>
                <td>{fdate(e.entry_date)}</td>
                <td className="part">{party(e)}{e.note && <small>{e.note}</small>}</td>
                <td className="ref">{e.ref_no}</td>
                <td className="n out">{e.type === "pay" ? money(e.amount, cur) : ""}</td>
                <td className="n in">{e.type === "credit" ? money(e.amount, cur) : ""}</td>
                {!filtered && <td className={"n" + (bal < 0 ? " neg" : "")}>{money(bal, cur)}</td>}
                <td><AddedBy e={e} /></td>
              </tr>
            ))}
          </tbody>
          {!filtered && (
            <tfoot>
              <tr><td colSpan={3}>Total</td><td className="n">{money(dr, cur)}</td><td className="n">{money(cr, cur)}</td><td className={"n" + (cr - dr < 0 ? " neg" : "")}>{money(cr - dr, cur)}</td><td /></tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="adm-hint">{filtered ? "Running balance is hidden while filtering." : `Tap an entry to see its details${owner ? ", edit or delete it" : ""}.`}</p>

      {owner && deleted.length > 0 && (
        <div className="adm-deleted">
          <button className="adm-link" onClick={() => setShowDeleted(!showDeleted)}>
            <Trash2 size={15} aria-hidden /> {showDeleted ? "Hide" : "Show"} deleted entries ({deleted.length})
          </button>
          {showDeleted && (
            <ul>
              {deleted.map((e) => (
                <li key={e.id}>
                  <span>{fdate(e.entry_date)} · {party(e)} · {money(e.amount, cur)} <small>deleted by {who(d, e.deleted_by)}</small></span>
                  <button className="adm-btn sm ghost" onClick={() => setDeleted(e, false)}><RotateCcw size={15} aria-hidden /> Restore</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.type === "pay" ? "Payment" : "Credit"}>
        {picked && (
          <div className="adm-entry">
            <div className={"adm-entry-amt " + (picked.type === "pay" ? "out" : "in")}>
              {picked.type === "pay" ? <ArrowUpRight size={22} aria-hidden /> : <ArrowDownLeft size={22} aria-hidden />}
              {money(picked.amount, cur)}
            </div>
            <dl>
              <dt>{picked.type === "pay" ? "Paid to" : "Received by"}</dt><dd>{picked.type === "pay" ? party(picked) : picked.mode}</dd>
              <dt>Site</dt><dd>{site.name}</dd>
              <dt>Date</dt><dd>{fdate(picked.entry_date)}</dd>
              {picked.ref_no && <><dt><Hash size={14} aria-hidden /> Ref. no.</dt><dd>{picked.ref_no}</dd></>}
              {picked.note && <><dt>Note</dt><dd>{picked.note}</dd></>}
              <dt><UserRound size={14} aria-hidden /> Added by</dt><dd>{who(d, picked.created_by)}, {new Date(picked.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</dd>
              {picked.updated_by && <><dt>Last edited</dt><dd>{who(d, picked.updated_by)}, {new Date(picked.updated_at!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</dd></>}
            </dl>
            {owner ? (
              confirmDel ? (
                <div className="adm-confirm">
                  <p>Delete this entry? It will move to “deleted entries”, where an owner can restore it.</p>
                  <div className="adm-actions">
                    <button className="adm-btn ghost" onClick={() => setConfirmDel(false)}>Cancel</button>
                    <button className="adm-btn danger" onClick={() => setDeleted(picked, true)}><Trash2 size={18} aria-hidden /> Delete</button>
                  </div>
                </div>
              ) : (
                <div className="adm-actions">
                  <button className="adm-btn ghost" onClick={() => setConfirmDel(true)}><Trash2 size={18} aria-hidden /> Delete</button>
                  <button className="adm-btn" onClick={() => { setEditing(picked); setPicked(null); }}><Pencil size={18} aria-hidden /> Edit</button>
                </div>
              )
            ) : (
              <p className="adm-hint">Only owners can edit or delete entries.</p>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------- Summary
export function Summary({ d, openSite }: { d: Data; openSite: (id: number) => void }) {
  const cur = d.settings.currency;
  const limit = Math.round(d.settings.green_limit * 100);
  const sites = siteNames(d);
  if (!sites.length) return <Empty text="No sites yet." />;
  let T = 0, U = 0;
  const rows = sites.map((s) => {
    let cr = 0, dr = 0;
    for (const e of live(d)) if (e.site_id === s.id) { if (e.type === "credit") cr += e.amount; else dr += e.amount; }
    T += cr; U += dr;
    return { s, cr, dr, b: cr - dr };
  });
  const tone = (b: number) => (b < 0 ? "red" : b >= limit ? "green" : "orange");
  const count = (t: string) => rows.filter((r) => tone(r.b) === t).length;
  return (
    <div className="adm-card">
      <div className="adm-head">
        <h2>Account summary</h2>
        <Tip>Each site&apos;s money received, money used and what&apos;s left. Colours use the green limit of {money(limit, cur)}, which owners can change in Settings.</Tip>
      </div>
      <div className="adm-legend">
        <span className="adm-tag red">{count("red")} negative</span>
        <span className="adm-tag orange">{count("orange")} below {money(limit, cur)}</span>
        <span className="adm-tag green">{count("green")} healthy</span>
      </div>
      <ul className="adm-sumlist">
        {rows.map((r) => (
          <li key={r.s.id}>
            <button className={"adm-sumrow " + tone(r.b)} onClick={() => openSite(r.s.id)}>
              <span className="who"><Building2 size={16} aria-hidden /> {r.s.name}</span>
              <span className="amt">{money(r.b, cur)} <ChevronRight size={16} aria-hidden /></span>
              <span className="sub">Received {money(r.cr, cur)} · Used {money(r.dr, cur)}</span>
              {r.cr > 0 && <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, Math.max(0, (r.dr / r.cr) * 100))}%` }} /></span>}
            </button>
          </li>
        ))}
        <li className="adm-sumtotal">
          <span className="who">All sites</span>
          <span className="amt">{money(T - U, cur)}</span>
          <span className="sub">Received {money(T, cur)} · Used {money(U, cur)}</span>
        </li>
      </ul>
      <div className="adm-tbl adm-sum-wrap">
        <table>
          <thead><tr><th>Site</th><th className="n">Received</th><th className="n">Used</th><th className="n">Balance left</th><th>Used so far</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.s.id} className={"tone " + tone(r.b)} onClick={() => openSite(r.s.id)} tabIndex={0} onKeyDown={(k) => { if (k.key === "Enter") openSite(r.s.id); }}>
                <td><b>{r.s.name}</b></td>
                <td className="n">{money(r.cr, cur)}</td>
                <td className="n">{money(r.dr, cur)}</td>
                <td className="n"><b>{money(r.b, cur)}</b></td>
                <td>{r.cr > 0 ? <span className="bar" title={`${Math.round((r.dr / r.cr) * 100)}% of money received is used`}><i style={{ width: `${Math.min(100, (r.dr / r.cr) * 100)}%` }} /></span> : "–"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>All sites</td><td className="n">{money(T, cur)}</td><td className="n">{money(U, cur)}</td><td className="n">{money(T - U, cur)}</td><td /></tr></tfoot>
        </table>
      </div>
      <p className="adm-hint">Tap a site to open its account book. The bar shows how much of the money received has been used.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Vendors
export function Vendors({ d }: { d: Data }) {
  const cur = d.settings.currency;
  const start = d.settings.fy_start_month;
  const pays = useMemo(() => live(d).filter((e) => e.type === "pay"), [d]);
  const fys = useMemo(() => [...new Set(pays.map((e) => fyOf(e.entry_date, start)))].sort(), [pays, start]);
  const [per, setPer] = useState<"month" | "quarter" | "annual">("month");
  const [fyPick, setFy] = useState<number | null>(null);
  if (!pays.length) return <Empty text="No payments yet. Vendor totals appear here once payments are entered." />;
  const fy = fyPick !== null && fys.includes(fyPick) ? fyPick : fys[fys.length - 1];

  const cols =
    per === "month" ? Array.from({ length: 12 }, (_, i) => MONTHS[(start - 1 + i) % 12])
    : per === "quarter" ? Array.from({ length: 4 }, (_, q) => `Q${q + 1} (${MONTHS[(start - 1 + q * 3) % 12]}–${MONTHS[(start - 1 + q * 3 + 2) % 12]})`)
    : fys.map((y) => fyLabel(y, start));

  const map = new Map<string, { name: string; c: number[]; t: number }>();
  for (const e of pays) {
    const name = d.parties.find((p) => p.id === e.party_id)?.name ?? "?";
    const y = fyOf(e.entry_date, start);
    let idx: number;
    if (per === "annual") idx = fys.indexOf(y);
    else {
      if (y !== fy) continue;
      const off = (Number(e.entry_date.split("-")[1]) - start + 12) % 12;
      idx = per === "month" ? off : Math.floor(off / 3);
    }
    const k = nameKey(name);
    const r = map.get(k) ?? { name, c: cols.map(() => 0), t: 0 };
    r.c[idx] += e.amount; r.t += e.amount;
    map.set(k, r);
  }
  const list = [...map.values()].sort((a, b) => b.t - a.t);
  const tot = cols.map((_, i) => list.reduce((s, r) => s + r.c[i], 0));
  const gt = list.reduce((s, r) => s + r.t, 0);
  const top = list[0]?.t || 1;

  return (
    <div className="adm-card">
      <div className="adm-head">
        <h2>Vendor-wise payments</h2>
        <button className="adm-btn sm ghost" title="Download for Excel" onClick={() => downloadCsv(`Vendors ${per === "annual" ? "all years" : "FY " + fyLabel(fy, start)}.csv`, [
          ["Vendor", ...cols, "Total"],
          ...list.map((r) => [r.name, ...r.c.map(fromPaise), fromPaise(r.t)]),
          ["All vendors", ...tot.map(fromPaise), fromPaise(gt)],
        ])}><Download size={16} aria-hidden /> CSV</button>
      </div>
      <div className="adm-seg small" role="radiogroup" aria-label="Period">
        {([["month", "Monthly"], ["quarter", "Quarterly"], ["annual", "Annual"]] as const).map(([k, l]) => (
          <button key={k} role="radio" aria-checked={per === k} className={per === k ? "on" : ""} onClick={() => setPer(k)}>{l}</button>
        ))}
      </div>
      {per !== "annual" && (
        <div className="adm-fy">
          <label htmlFor="vfy">Financial year</label>
          <select id="vfy" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>FY {fyLabel(y, start)}</option>)}
          </select>
          <Tip>The financial year runs {MONTHS[start - 1]} to {MONTHS[(start + 10) % 12]}. Owners can change this in Settings.</Tip>
        </div>
      )}
      <ul className="adm-sumlist adm-vendlist">
        {list.length === 0 && <li className="adm-empty">No payments in this period.</li>}
        {list.map((r) => (
          <li key={r.name} className="adm-sumtotal adm-vendrow">
            <span className="who">{r.name}</span>
            <span className="amt">{money(r.t, cur)}</span>
            <span className="sub">{r.c.map((v, i) => (v ? `${cols[i].replace(/ \(.*\)/, "")} ${money(v, cur)}` : "")).filter(Boolean).join(" · ")}</span>
            <span className="bar" aria-hidden><i style={{ width: `${(r.t / top) * 100}%` }} /></span>
          </li>
        ))}
        {list.length > 0 && (
          <li className="adm-sumtotal"><span className="who">All vendors</span><span className="amt">{money(gt, cur)}</span></li>
        )}
      </ul>
      <div className="adm-tbl adm-sum-wrap">
        <table style={{ minWidth: 160 + cols.length * 95 }}>
          <thead><tr><th>Vendor</th>{cols.map((c) => <th key={c} className="n">{c}</th>)}<th className="n">Total</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={cols.length + 2} className="adm-empty">No payments in this period.</td></tr>}
            {list.map((r) => (
              <tr key={r.name}><td><b>{r.name}</b></td>{r.c.map((v, i) => <td key={i} className="n">{v ? money(v, cur) : "–"}</td>)}<td className="n"><b>{money(r.t, cur)}</b></td></tr>
            ))}
          </tbody>
          <tfoot><tr><td>All vendors</td>{tot.map((v, i) => <td key={i} className="n">{v ? money(v, cur) : "–"}</td>)}<td className="n">{money(gt, cur)}</td></tr></tfoot>
        </table>
      </div>
    </div>
  );
}
