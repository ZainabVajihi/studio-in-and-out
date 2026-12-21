"use client";
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, Calendar, HardHat, Hash, IndianRupee, StickyNote, Check } from "lucide-react";
import { type Data, type Entry, sb, siteId, partyId, toPaise, fromPaise, today, tidy, nameKey, friendlyError } from "@/lib/admin/data";
import { Field, Label, inWords } from "./ui";

const NEW = "__new__";

// A list to pick from, with "+ Add new…" for a name that isn't there yet.
function NamePicker({ id, what, names, value, onChange, icon }: { id: string; what: string; names: string[]; value: string; onChange: (v: string) => void; icon: typeof Building2 }) {
  const known = names.some((n) => n === value);
  const [adding, setAdding] = useState(!!value && !known);
  return (
    <>
      <Field icon={icon}>
        <select id={id} value={adding ? NEW : value}
          onChange={(e) => {
            if (e.target.value === NEW) { setAdding(true); onChange(""); }
            else { setAdding(false); onChange(e.target.value); }
          }}>
          <option value="">Select {what}…</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
          <option value={NEW}>+ Add new {what}…</option>
        </select>
      </Field>
      {adding && (
        <input className="adm-new" aria-label={`New ${what} name`} placeholder={`Type the new ${what} name`} autoComplete="off" autoFocus value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </>
  );
}

type Props = { kind: "pay" | "credit"; setKind?: (k: "pay" | "credit") => void; d: Data; entry?: Entry; preset?: { site?: string; note?: string }; onSaved: (msg: string) => void; onCancel?: () => void };

export function EntryForm({ kind, setKind, d, entry, preset, onSaved, onCancel }: Props) {
  const pay = kind === "pay";
  const cur = d.settings.currency;
  const siteName = (id?: number) => d.sites.find((s) => s.id === id)?.name ?? "";
  const partyName = (id?: number | null) => d.parties.find((p) => p.id === id)?.name ?? "";

  const [site, setSite] = useState(entry ? siteName(entry.site_id) : preset?.site ?? "");
  const [amount, setAmount] = useState(entry ? fromPaise(entry.amount).replace(/\.00$/, "") : "");
  const [party, setParty] = useState(partyName(entry?.party_id));
  const [mode, setMode] = useState(entry?.mode ?? d.modes[0]?.name ?? "Cash");
  const [date, setDate] = useState(entry?.entry_date ?? today());
  const [refNo, setRefNo] = useState(entry?.ref_no ?? "");
  const [note, setNote] = useState(entry?.note ?? preset?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [nonce, setNonce] = useState(0); // resets the pickers after a save

  const sites = d.sites.filter((s) => !s.archived || s.name === site).map((s) => s.name);
  const parties = d.parties.map((p) => p.name);
  const modes = d.modes.map((m) => m.name);
  if (mode && !modes.includes(mode)) modes.push(mode);
  const paise = toPaise(amount || "0");

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
      onSaved(entry ? "Changes saved" : pay ? "Payment saved" : "Credit saved");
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
    <form className={"adm-card adm-form " + (pay ? "is-pay" : "is-credit")} onSubmit={save}>
      {entry ? (
        <h2>Edit {pay ? "payment" : "credit"}</h2>
      ) : (
        setKind && (
          <div className="adm-kind" role="radiogroup" aria-label="Type of entry">
            <button type="button" role="radio" aria-checked={pay} className={pay ? "on pay" : ""} onClick={() => setKind("pay")}>
              <ArrowUpRight size={18} aria-hidden /> Paid out
            </button>
            <button type="button" role="radio" aria-checked={!pay} className={!pay ? "on credit" : ""} onClick={() => setKind("credit")}>
              <ArrowDownLeft size={18} aria-hidden /> Received
            </button>
          </div>
        )
      )}
      <p className="adm-form-lead">{pay ? "Money paid to a contractor or vendor for a site." : "Money received from a client for a site."}</p>

      <Label htmlFor={`${p}-site`} tip="The project this money belongs to. Pick one, or choose “+ Add new site” at the bottom of the list.">Site</Label>
      <NamePicker key={`s${nonce}`} id={`${p}-site`} what="site" names={sites} value={site} onChange={setSite} icon={Building2} />
      {sameSiteExists && <p className="adm-hint">Matches an existing site, so it will be saved under that one.</p>}

      <Label htmlFor={`${p}-amt`}>Amount</Label>
      <Field icon={IndianRupee} prefix={cur === "₹" ? undefined : cur}>
        <input id={`${p}-amt`} className="adm-amount" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <p className="adm-words" aria-live="polite">{paise > 0 ? inWords(paise) : "\u00a0"}</p>

      {pay ? (
        <>
          <Label htmlFor={`${p}-party`} tip="Who was paid. Names are matched, so “ramesh  tiles” is saved as the existing “Ramesh Tiles”.">Contractor / vendor</Label>
          <NamePicker key={`p${nonce}`} id={`${p}-party`} what="contractor" names={parties} value={party} onChange={setParty} icon={HardHat} />
          {samePartyExists && <p className="adm-hint">Matches an existing contractor, so it will be saved under that one.</p>}
        </>
      ) : (
        <>
          <Label htmlFor={`${p}-mode`} tip="How the money came in. Owners can add more modes in Settings.">Mode of payment</Label>
          <div className="adm-chips adm-modes" role="radiogroup" aria-label="Mode of payment">
            {modes.map((m) => (
              <button type="button" key={m} role="radio" aria-checked={mode === m} className={"adm-chip pick" + (mode === m ? " on" : "")} onClick={() => setMode(m)}>
                {mode === m && <Check size={14} aria-hidden />}{m}
              </button>
            ))}
          </div>
          <select id={`${p}-mode`} className="adm-sr" value={mode} onChange={(e) => setMode(e.target.value)} tabIndex={-1} aria-hidden>
            {modes.map((m) => <option key={m}>{m}</option>)}
          </select>
        </>
      )}

      <div className="adm-two">
        <div>
          <Label htmlFor={`${p}-date`} tip="Defaults to today. Change it when entering an older bill.">Date</Label>
          <Field icon={Calendar}>
            <input id={`${p}-date`} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div>
          <Label htmlFor={`${p}-ref`} optional tip={pay ? "Bill, invoice or cheque number, to find this payment later." : "UPI reference or cheque number, to match it with the bank statement."}>Ref. no.</Label>
          <Field icon={Hash}>
            <input id={`${p}-ref`} placeholder={pay ? "Bill no." : "UPI ref."} value={refNo} onChange={(e) => setRefNo(e.target.value)} />
          </Field>
        </div>
      </div>

      <Label htmlFor={`${p}-note`} optional>Note</Label>
      <Field icon={StickyNote}>
        <input id={`${p}-note`} placeholder={pay ? "e.g. Bathroom tiles, 2nd instalment" : "e.g. Advance for kitchen"} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      <div className="adm-actions">
        {onCancel && <button type="button" className="adm-btn ghost" onClick={onCancel}>Cancel</button>}
        <button className={"adm-btn " + (pay ? "pay" : "credit")} disabled={busy}>
          {!busy && (pay ? <ArrowUpRight size={18} aria-hidden /> : <ArrowDownLeft size={18} aria-hidden />)}
          {busy ? "Saving…" : entry ? "Save changes" : pay ? "Save payment" : "Save credit"}
        </button>
      </div>
      <p className="adm-err" role="alert">{msg}</p>
    </form>
  );
}
