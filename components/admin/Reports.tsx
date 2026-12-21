"use client";
import { useMemo, useState } from "react";
import { type Admin, type Data, type Entry, sb, money, fdate, fyOf, fyLabel, MONTHS, nameKey, friendlyError, downloadCsv, fromPaise } from "@/lib/admin/data";
import { EntryForm } from "./EntryForm";

type Common = { d: Data; me: Admin; flash: (m: string) => void };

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

// ---------------------------------------------------------------- Ledger
export function Ledger({ d, me, flash, siteId, setSiteId }: Common & { siteId: number | null; setSiteId: (id: number) => void }) {
  const sites = siteNames(d);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const owner = me.role === "owner";
  const cur = d.settings.currency;

  if (!sites.length) return <div className="adm-card adm-empty">No entries yet. Add a payment or credit first.</div>;
  const site = sites.find((s) => s.id === siteId) ?? sites[0];
  const rows = live(d).filter((e) => e.site_id === site.id).sort(byDate);
  const deleted = d.entries.filter((e) => e.deleted_at && e.site_id === site.id).sort(byDate);
  const party = (e: Entry) => (e.type === "pay" ? d.parties.find((p) => p.id === e.party_id)?.name ?? "?" : `Received · ${e.mode}`);

  let bal = 0, cr = 0, dr = 0;
  const lines = rows.map((e) => {
    if (e.type === "credit") { bal += e.amount; cr += e.amount; } else { bal -= e.amount; dr += e.amount; }
    return { e, bal };
  });

  async function setDeleted(e: Entry, del: boolean) {
    const { error } = await sb!.from("entries").update({ deleted_at: del ? new Date().toISOString() : null }).eq("id", e.id);
    setConfirmDel(null);
    flash(error ? friendlyError(error) : del ? "Entry deleted. You can restore it below." : "Entry restored ✓");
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

  const detail = (e: Entry) => (
    <div className="adm-detail">
      <span>
        {e.ref_no && <>Ref. {e.ref_no} · </>}
        Added by {who(d, e.created_by)} on {new Date(e.created_at).toLocaleDateString("en-IN")}
        {e.updated_by && <> · edited by {who(d, e.updated_by)}</>}
      </span>
      {owner && (confirmDel === e.id ? (
        <span className="adm-row-actions">
          <button className="adm-btn sm danger" onClick={() => setDeleted(e, true)}>Delete this entry?</button>
          <button className="adm-btn sm ghost" onClick={() => setConfirmDel(null)}>Cancel</button>
        </span>
      ) : (
        <span className="adm-row-actions">
          <button className="adm-btn sm ghost" onClick={() => setEditing(e)}>Edit</button>
          <button className="adm-btn sm ghost" onClick={() => setConfirmDel(e.id)}>Delete</button>
        </span>
      ))}
    </div>
  );
  const toggle = (id: string) => setOpen(open === id ? null : id);

  if (editing)
    return (
      <EntryForm kind={editing.type} d={d} entry={editing} onCancel={() => setEditing(null)} onSaved={(m) => { setEditing(null); flash(m); }} />
    );

  return (
    <div className="adm-card">
      <div className="adm-head">
        <h2>Account book</h2>
        <button className="adm-btn sm ghost" onClick={csv}>Download CSV</button>
      </div>
      <label htmlFor="lsite" className="adm-sr">Site</label>
      <select id="lsite" className="adm-sitepick" value={site.id} onChange={(e) => setSiteId(Number(e.target.value))}>
        {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>

      <div className="adm-stats">
        <div><span>Paid</span><b>{money(dr, cur)}</b></div>
        <div><span>Received</span><b>{money(cr, cur)}</b></div>
        <div className={cr - dr < 0 ? "neg" : ""}><span>Balance</span><b>{money(cr - dr, cur)}</b></div>
      </div>

      {/* phones: one entry per row, name and amount on top, date and balance below */}
      <ul className="adm-booklist">
        {lines.length === 0 && <li className="adm-empty">No entries for this site.</li>}
        {lines.map(({ e, bal }) => (
          <li key={e.id} className={open === e.id ? "open" : ""}>
            <button className="adm-bookrow" aria-expanded={open === e.id} onClick={() => toggle(e.id)}>
              <span className="who">{party(e)}</span>
              <span className={"amt " + (e.type === "pay" ? "out" : "in")}>{e.type === "pay" ? "−" : "+"}{money(e.amount, cur)}</span>
              <span className="sub">{fdate(e.entry_date)}{e.note ? ` · ${e.note}` : ""}</span>
              <span className={"bal" + (bal < 0 ? " neg" : "")}>Bal. {money(bal, cur)}</span>
            </button>
            {open === e.id && detail(e)}
          </li>
        ))}
      </ul>

      <div className="adm-tbl adm-book-wrap">
        <table className="adm-book">
          <thead>
            <tr><th>Date</th><th>Particulars</th><th className="n wide">Paid (Dr)</th><th className="n wide">Received (Cr)</th><th className="n narrow">Amount</th><th className="n">Balance</th></tr>
          </thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={6} className="adm-empty">No entries for this site.</td></tr>}
            {lines.map(({ e, bal }) => (
              <FragmentRow key={e.id}>
                <tr className={open === e.id ? "open" : ""} onClick={() => toggle(e.id)} aria-expanded={open === e.id} tabIndex={0}
                  onKeyDown={(k) => { if (k.key === "Enter") toggle(e.id); }}>
                  <td>{fdate(e.entry_date)}</td>
                  <td className="part">
                    {party(e)}
                    {e.note && <small>{e.note}</small>}
                  </td>
                  <td className="n wide">{e.type === "pay" ? money(e.amount, cur) : ""}</td>
                  <td className="n wide">{e.type === "credit" ? money(e.amount, cur) : ""}</td>
                  <td className={"n narrow " + (e.type === "pay" ? "out" : "in")}>{e.type === "pay" ? "−" : "+"}{money(e.amount, cur)}</td>
                  <td className={"n" + (bal < 0 ? " neg" : "")}>{money(bal, cur)}</td>
                </tr>
                {open === e.id && (
                  <tr className="detail">
                    <td colSpan={6}>{detail(e)}
                    </td>
                  </tr>
                )}
              </FragmentRow>
            ))}
          </tbody>
          <tfoot className="wide">
            <tr><td colSpan={2}>Total</td><td className="n">{money(dr, cur)}</td><td className="n">{money(cr, cur)}</td><td className={"n" + (cr - dr < 0 ? " neg" : "")}>{money(cr - dr, cur)}</td></tr>
          </tfoot>
        </table>
      </div>
      <p className="adm-hint">Tap an entry to see who added it{owner ? ", or to edit or delete it" : ""}.</p>

      {owner && deleted.length > 0 && (
        <div className="adm-deleted">
          <button className="adm-link" onClick={() => setShowDeleted(!showDeleted)}>
            {showDeleted ? "Hide" : "Show"} deleted entries ({deleted.length})
          </button>
          {showDeleted && (
            <ul>
              {deleted.map((e) => (
                <li key={e.id}>
                  <span>{fdate(e.entry_date)} · {party(e)} · {money(e.amount, cur)} <small>deleted by {who(d, e.deleted_by)}</small></span>
                  <button className="adm-btn sm ghost" onClick={() => setDeleted(e, false)}>Restore</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

// ---------------------------------------------------------------- Summary
export function Summary({ d, openSite }: { d: Data; openSite: (id: number) => void }) {
  const cur = d.settings.currency;
  const limit = Math.round(d.settings.green_limit * 100);
  const sites = siteNames(d);
  if (!sites.length) return <div className="adm-card adm-empty">No sites yet.</div>;
  let T = 0, U = 0;
  const rows = sites.map((s) => {
    let cr = 0, dr = 0;
    for (const e of live(d)) if (e.site_id === s.id) { if (e.type === "credit") cr += e.amount; else dr += e.amount; }
    T += cr; U += dr;
    return { s, cr, dr, b: cr - dr };
  });
  const tone = (b: number) => (b < 0 ? "red" : b >= limit ? "green" : "orange");
  return (
    <div className="adm-card">
      <h2>Account summary</h2>
      <div className="adm-legend">
        <span className="adm-tag red">Negative</span>
        <span className="adm-tag orange">Below {money(limit, cur)}</span>
        <span className="adm-tag green">{money(limit, cur)} and above</span>
      </div>
      <ul className="adm-sumlist">
        {rows.map((r) => (
          <li key={r.s.id}>
            <button className={"adm-sumrow " + tone(r.b)} onClick={() => openSite(r.s.id)}>
              <span className="who">{r.s.name}</span>
              <span className="amt">{money(r.b, cur)}</span>
              <span className="sub">Received {money(r.cr, cur)} · Used {money(r.dr, cur)}</span>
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
          <thead><tr><th>Site</th><th className="n">Received</th><th className="n">Used</th><th className="n">Balance left</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.s.id} className={"tone " + tone(r.b)} onClick={() => openSite(r.s.id)} tabIndex={0} onKeyDown={(k) => { if (k.key === "Enter") openSite(r.s.id); }}>
                <td><b>{r.s.name}</b></td>
                <td className="n">{money(r.cr, cur)}</td>
                <td className="n">{money(r.dr, cur)}</td>
                <td className="n"><b>{money(r.b, cur)}</b></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>All sites</td><td className="n">{money(T, cur)}</td><td className="n">{money(U, cur)}</td><td className="n">{money(T - U, cur)}</td></tr></tfoot>
        </table>
      </div>
      <p className="adm-hint">Tap a site to open its account book.</p>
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
  if (!pays.length) return <div className="adm-card adm-empty">No payments yet.</div>;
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

  return (
    <div className="adm-card">
      <div className="adm-head">
        <h2>Vendor-wise payments</h2>
        <button className="adm-btn sm ghost" onClick={() => downloadCsv(`Vendors ${per === "annual" ? "all years" : "FY " + fyLabel(fy, start)}.csv`, [
          ["Vendor", ...cols, "Total"],
          ...list.map((r) => [r.name, ...r.c.map(fromPaise), fromPaise(r.t)]),
          ["All vendors", ...tot.map(fromPaise), fromPaise(gt)],
        ])}>Download CSV</button>
      </div>
      <div className="adm-two">
        <select aria-label="Period" value={per} onChange={(e) => setPer(e.target.value as typeof per)}>
          <option value="month">Monthly</option>
          <option value="quarter">Quarterly</option>
          <option value="annual">Annual</option>
        </select>
        {per !== "annual" && (
          <select aria-label="Financial year" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>FY {fyLabel(y, start)}</option>)}
          </select>
        )}
      </div>
      <ul className="adm-sumlist adm-vendlist">
        {list.length === 0 && <li className="adm-empty">No payments in this period.</li>}
        {list.map((r) => (
          <li key={r.name} className="adm-sumtotal adm-vendrow">
            <span className="who">{r.name}</span>
            <span className="amt">{money(r.t, cur)}</span>
            <span className="sub">{r.c.map((v, i) => (v ? `${cols[i].replace(/ \(.*\)/, "")} ${money(v, cur)}` : "")).filter(Boolean).join(" · ")}</span>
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
