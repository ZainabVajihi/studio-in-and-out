"use client";
import { useState } from "react";
import { type Data, type Entry, sb, siteId, partyId, toPaise, fromPaise, today, tidy, nameKey, friendlyError } from "@/lib/admin/data";

const NEW = "__new__";

// A list to pick from, with "+ Add new…" for a name that isn't there yet.
function NamePicker({ id, what, names, value, onChange }: { id: string; what: string; names: string[]; value: string; onChange: (v: string) => void }) {
  const known = names.some((n) => n === value);
  const [adding, setAdding] = useState(!!value && !known);
  return (
    <>
      <select
        id={id}
        value={adding ? NEW : value}
        onChange={(e) => {
          if (e.target.value === NEW) { setAdding(true); onChange(""); }
          else { setAdding(false); onChange(e.target.value); }
        }}
      >
        <option value="">Select {what}…</option>
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
        <option value={NEW}>+ Add new {what}…</option>
      </select>
      {adding && (
        <input className="adm-new" aria-label={`New ${what} name`} placeholder={`Type new ${what} name`} autoComplete="off" autoFocus value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </>
  );
}

type Props = { kind: "pay" | "credit"; d: Data; entry?: Entry; onSaved: (msg: string) => void; onCancel?: () => void };

export function EntryForm({ kind, d, entry, onSaved, onCancel }: Props) {
  const pay = kind === "pay";
  const cur = d.settings.currency;
  const siteName = (id?: number) => d.sites.find((s) => s.id === id)?.name ?? "";
  const partyName = (id?: number | null) => d.parties.find((p) => p.id === id)?.name ?? "";

  const [site, setSite] = useState(siteName(entry?.site_id));
  const [amount, setAmount] = useState(entry ? fromPaise(entry.amount).replace(/\.00$/, "") : "");
  const [party, setParty] = useState(partyName(entry?.party_id));
  const [mode, setMode] = useState(entry?.mode ?? d.modes[0]?.name ?? "Cash");
  const [date, setDate] = useState(entry?.entry_date ?? today());
  const [refNo, setRefNo] = useState(entry?.ref_no ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [nonce, setNonce] = useState(0); // resets the pickers after a save

  const sites = d.sites.filter((s) => !s.archived || s.name === site).map((s) => s.name);
  const parties = d.parties.map((p) => p.name);
  const modes = d.modes.map((m) => m.name);
  if (mode && !modes.includes(mode)) modes.push(mode);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const paise = toPaise(amount);
    if (!tidy(site) || !(paise > 0) || (pay ? !tidy(party) : !mode) || !date) {
      setMsg(`Please fill in the site, amount${pay ? ", contractor" : ", mode"} and date.`);
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const row = {
        type: kind,
        site_id: await siteId(d, site),
        party_id: pay ? await partyId(d, party) : null,
        mode: pay ? null : mode,
        amount: fromPaise(paise),
        entry_date: date,
        ref_no: tidy(refNo) || null,
        note: note.trim() || null,
      };
      const { error } = entry ? await sb!.from("entries").update(row).eq("id", entry.id) : await sb!.from("entries").insert(row);
      if (error) throw error;
      if (!entry) { setAmount(""); setRefNo(""); setNote(""); if (pay) setParty(""); setNonce((n) => n + 1); }
      onSaved(entry ? "Changes saved ✓" : pay ? "Payment saved ✓" : "Credit saved ✓");
    } catch (err) {
      setMsg(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const sameSiteExists = !!tidy(site) && !sites.includes(site) && sites.some((s) => nameKey(s) === nameKey(site));
  const samePartyExists = pay && !!tidy(party) && !parties.includes(party) && parties.some((p) => nameKey(p) === nameKey(party));
  const p = entry ? "e" : kind;

  return (
    <form className="adm-card" onSubmit={save}>
      <h2>{entry ? "Edit entry" : pay ? "Enter a payment (money paid out)" : "Enter credit (money received)"}</h2>

      <label htmlFor={`${p}-site`}>Site name</label>
      <NamePicker key={`s${nonce}`} id={`${p}-site`} what="site" names={sites} value={site} onChange={setSite} />
      {sameSiteExists && <p className="adm-hint">This will be saved under the existing site with the same name.</p>}

      <label htmlFor={`${p}-amt`}>Amount ({cur})</label>
      <input id={`${p}-amt`} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />

      {pay ? (
        <>
          <label htmlFor={`${p}-party`}>Contractor</label>
          <NamePicker key={`p${nonce}`} id={`${p}-party`} what="contractor" names={parties} value={party} onChange={setParty} />
          {samePartyExists && <p className="adm-hint">This will be saved under the existing contractor with the same name.</p>}
        </>
      ) : (
        <>
          <label htmlFor={`${p}-mode`}>Mode of payment</label>
          <select id={`${p}-mode`} value={mode} onChange={(e) => setMode(e.target.value)}>
            {modes.map((m) => <option key={m}>{m}</option>)}
          </select>
        </>
      )}

      <div className="adm-two">
        <div>
          <label htmlFor={`${p}-date`}>Date</label>
          <input id={`${p}-date`} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`${p}-ref`}>Ref. no. <span>(optional)</span></label>
          <input id={`${p}-ref`} placeholder={pay ? "Bill / cheque no." : "UPI / cheque no."} value={refNo} onChange={(e) => setRefNo(e.target.value)} />
        </div>
      </div>

      <label htmlFor={`${p}-note`}>Note <span>(optional)</span></label>
      <input id={`${p}-note`} placeholder={pay ? "e.g. Bathroom tiles, 2nd instalment" : "e.g. Advance for kitchen"} value={note} onChange={(e) => setNote(e.target.value)} />

      <div className="adm-actions">
        {onCancel && <button type="button" className="adm-btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="adm-btn" disabled={busy}>{busy ? "Saving…" : entry ? "Save changes" : pay ? "Save payment" : "Save credit"}</button>
      </div>
      <p className="adm-err" role="alert">{msg}</p>
    </form>
  );
}
