"use client";
import { useState } from "react";
import { type Admin, type Data, sb, tidy, nameKey, friendlyError } from "@/lib/admin/data";
import { InstallButton } from "./Install";

type Props = { d: Data; me: Admin; flash: (m: string) => void; signOut: () => void };

export function SettingsView({ d, me, flash, signOut }: Props) {
  const owner = me.role === "owner";
  const [limit, setLimit] = useState(String(d.settings.green_limit));
  const [cur, setCur] = useState(d.settings.currency);
  const [newMode, setNewMode] = useState("");
  const [newSite, setNewSite] = useState("");
  const [newParty, setNewParty] = useState("");
  const [pw, setPw] = useState("");
  const [adm, setAdm] = useState({ name: "", email: "", role: "staff" });

  async function act(fn: () => PromiseLike<{ error: unknown }>, ok: string, after?: () => void) {
    try {
      const { error } = await fn();
      if (error) throw error;
      after?.();
      flash(ok);
    } catch (e) {
      flash(friendlyError(e));
    }
  }

  const add = (table: "sites" | "parties", list: { name: string }[], value: string, clear: () => void) => {
    const v = tidy(value);
    if (!v) return;
    if (list.some((x) => nameKey(x.name) === nameKey(v))) { flash(`"${v}" is already in the list.`); return; }
    act(() => sb!.from(table).insert({ name: v }), "Added ✓", clear);
  };

  return (
    <>
      {owner && (
        <div className="adm-card">
          <h2>Settings</h2>
          <label htmlFor="lim">Green balance limit (balances at or above this are green)</label>
          <input id="lim" type="number" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <label htmlFor="cur">Currency symbol</label>
          <input id="cur" value={cur} onChange={(e) => setCur(e.target.value)} />
          <label htmlFor="fy">Financial year starts in (used by the Vendors tab)</label>
          <select id="fy" value={d.settings.fy_start_month}
            onChange={(e) => act(() => sb!.from("settings").update({ fy_start_month: Number(e.target.value), updated_at: new Date().toISOString() }).eq("id", 1), "Saved ✓")}>
            <option value={4}>April (Apr–Mar)</option>
            <option value={1}>January (Jan–Dec)</option>
          </select>
          <button className="adm-btn sm" onClick={() => act(() => sb!.from("settings").update({ green_limit: Number(limit) || 0, currency: cur.trim() || "₹", updated_at: new Date().toISOString() }).eq("id", 1), "Saved ✓")}>Save</button>
        </div>
      )}

      <div className="adm-card">
        <h2>Modes of payment</h2>
        <div className="adm-chips">
          {d.modes.map((m) => (
            <span key={m.id} className="adm-chip">{m.name}
              {owner && <button aria-label={`Remove ${m.name}`} onClick={() => act(() => sb!.from("payment_modes").delete().eq("id", m.id), "Removed ✓")}>✕</button>}
            </span>
          ))}
        </div>
        {owner && (
          <form onSubmit={(e) => { e.preventDefault(); const v = tidy(newMode); if (v) act(() => sb!.from("payment_modes").insert({ name: v, sort_order: 100 }), "Added ✓", () => setNewMode("")); }}>
            <label htmlFor="nm">Add a mode</label>
            <input id="nm" placeholder="e.g. Demand draft" value={newMode} onChange={(e) => setNewMode(e.target.value)} />
            <button className="adm-btn sm">Add mode</button>
          </form>
        )}
      </div>

      <div className="adm-card">
        <h2>Sites</h2>
        <div className="adm-chips">
          {d.sites.filter((s) => !s.archived).map((s) => (
            <span key={s.id} className="adm-chip">{s.name}
              {owner && <button aria-label={`Hide ${s.name} from the lists`} title="Hide from the lists (entries are kept)"
                onClick={() => act(() => sb!.from("sites").update({ archived: true }).eq("id", s.id), `${s.name} hidden. Its entries are kept.`)}>✕</button>}
            </span>
          ))}
        </div>
        {d.sites.some((s) => s.archived) && owner && (
          <p className="adm-hint">Hidden: {d.sites.filter((s) => s.archived).map((s, i) => (
            <span key={s.id}>{i ? ", " : ""}<button className="adm-link" onClick={() => act(() => sb!.from("sites").update({ archived: false }).eq("id", s.id), "Site shown again ✓")}>{s.name} (show)</button></span>
          ))}</p>
        )}
        <form onSubmit={(e) => { e.preventDefault(); add("sites", d.sites, newSite, () => setNewSite("")); }}>
          <label htmlFor="ns">Add a site in advance (sites are also added when you enter a payment)</label>
          <input id="ns" placeholder="Site name" value={newSite} onChange={(e) => setNewSite(e.target.value)} />
          <button className="adm-btn sm">Add site</button>
        </form>
      </div>

      <div className="adm-card">
        <h2>Contractors / vendors</h2>
        <div className="adm-chips">{d.parties.map((p) => <span key={p.id} className="adm-chip">{p.name}</span>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); add("parties", d.parties, newParty, () => setNewParty("")); }}>
          <label htmlFor="np">Register a contractor (appears in the Payment list)</label>
          <input id="np" placeholder="Contractor name" value={newParty} onChange={(e) => setNewParty(e.target.value)} />
          <button className="adm-btn sm">Add contractor</button>
        </form>
      </div>

      <div className="adm-card">
        <h2>People with access</h2>
        <ul className="adm-people">
          {d.admins.map((a) => (
            <li key={a.email}>
              <span><b>{a.name}</b> <small>{a.email}</small></span>
              <span className={"adm-tag " + (a.active ? (a.role === "owner" ? "dark" : "") : "red")}>{a.active ? (a.role === "owner" ? "Owner" : "Staff") : "No access"}</span>
              {owner && a.email !== me.email && (
                <button className="adm-link" onClick={() => act(() => sb!.from("admins").update({ active: !a.active }).eq("email", a.email), a.active ? `${a.name} can no longer sign in to the app.` : `${a.name} has access again.`)}>
                  {a.active ? "Remove access" : "Give access"}
                </button>
              )}
            </li>
          ))}
        </ul>
        {owner && (
          <form onSubmit={(e) => {
            e.preventDefault();
            const email = adm.email.trim().toLowerCase();
            if (!tidy(adm.name) || !email) return;
            act(() => sb!.from("admins").insert({ name: tidy(adm.name), email, role: adm.role }), `${tidy(adm.name)} added. Create their login in Supabase (Authentication → Users → Add user).`, () => setAdm({ name: "", email: "", role: "staff" }));
          }}>
            <label htmlFor="an">Add a person</label>
            <input id="an" placeholder="Name" value={adm.name} onChange={(e) => setAdm({ ...adm, name: e.target.value })} />
            <input type="email" aria-label="Email" placeholder="Email" value={adm.email} onChange={(e) => setAdm({ ...adm, email: e.target.value })} />
            <select aria-label="Role" value={adm.role} onChange={(e) => setAdm({ ...adm, role: e.target.value })}>
              <option value="staff">Staff: add entries and view</option>
              <option value="owner">Owner: everything, including edit, delete and settings</option>
            </select>
            <button className="adm-btn sm">Add person</button>
          </form>
        )}
      </div>

      <div className="adm-card">
        <h2>Your account</h2>
        <p className="adm-hint">Signed in as <b>{me.name}</b> ({me.email}).</p>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (pw.length < 8) { flash("Use at least 8 characters."); return; }
          act(() => sb!.auth.updateUser({ password: pw }), "Password changed ✓", () => setPw(""));
        }}>
          <label htmlFor="npw">New password</label>
          <input id="npw" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="adm-btn sm">Change password</button>
        </form>
        <div className="adm-actions left">
          <InstallButton />
          <button className="adm-btn sm ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
    </>
  );
}
