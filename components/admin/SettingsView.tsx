"use client";
import { useState } from "react";
import { Building2, CalendarDays, Eye, EyeOff, HardHat, Plus, Scale, UserPlus, Users, Wallet, X, ShieldCheck, Bell } from "lucide-react";
import { TYPE_ICONS } from "./Reminders";
import { type Admin, type Data, sb, tidy, nameKey, friendlyError, money, toPaise } from "@/lib/admin/data";
import { Tip, Label, Field } from "./ui";
import { Avatar } from "./UserMenu";

type Props = { d: Data; me: Admin; flash: (m: string) => void; avatars: Record<string, string> };

export function SettingsView({ d, me, flash, avatars }: Props) {
  const owner = me.role === "owner";
  const [limit, setLimit] = useState(String(d.settings.green_limit));
  const [cur, setCur] = useState(d.settings.currency);
  const [newMode, setNewMode] = useState("");
  const [newSite, setNewSite] = useState("");
  const [newParty, setNewParty] = useState("");
  const [adm, setAdm] = useState({ name: "", email: "", role: "staff" });
  const [newType, setNewType] = useState({ name: "", icon: "bell" });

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
    act(() => sb!.from(table).insert({ name: v }), `${v} added`, clear);
  };

  return (
    <div className="adm-settings">
      {owner && (
        <section className="adm-card">
          <h2><Scale size={18} aria-hidden /> Balances</h2>
          <Label htmlFor="lim" tip="Sites with a balance at or above this are shown green. Below it they're orange, and below zero they're red.">Green balance limit</Label>
          <Field icon={Wallet}>
            <input id="lim" type="number" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </Field>
          <p className="adm-hint">Currently {money(toPaise(limit || "0"), cur)}</p>
          <div className="adm-two">
            <div>
              <Label htmlFor="cur">Currency symbol</Label>
              <input id="cur" value={cur} onChange={(e) => setCur(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="fy" tip="Used by the Vendors report. In India the financial year normally runs April to March.">Financial year</Label>
              <select id="fy" value={d.settings.fy_start_month}
                onChange={(e) => act(() => sb!.from("settings").update({ fy_start_month: Number(e.target.value), updated_at: new Date().toISOString() }).eq("id", 1), "Financial year saved")}>
                <option value={4}>April–March</option>
                <option value={1}>January–December</option>
              </select>
            </div>
          </div>
          <button className="adm-btn sm" onClick={() => act(() => sb!.from("settings").update({ green_limit: Number(limit) || 0, currency: cur.trim() || "₹", updated_at: new Date().toISOString() }).eq("id", 1), "Saved")}>Save</button>
        </section>
      )}

      <section className="adm-card">
        <div className="adm-head">
          <h2><Wallet size={18} aria-hidden /> Modes of payment</h2>
          <Tip>The choices shown when entering money received.</Tip>
        </div>
        <div className="adm-chips">
          {d.modes.map((m) => (
            <span key={m.id} className="adm-chip">{m.name}
              {owner && <button aria-label={`Remove ${m.name}`} title={`Remove ${m.name}`} onClick={() => act(() => sb!.from("payment_modes").delete().eq("id", m.id), `${m.name} removed`)}><X size={14} aria-hidden /></button>}
            </span>
          ))}
        </div>
        {owner && (
          <form className="adm-inline" onSubmit={(e) => { e.preventDefault(); const v = tidy(newMode); if (v) act(() => sb!.from("payment_modes").insert({ name: v, sort_order: 100 }), `${v} added`, () => setNewMode("")); }}>
            <input aria-label="New mode of payment" placeholder="Add a mode, e.g. Demand draft" value={newMode} onChange={(e) => setNewMode(e.target.value)} />
            <button className="adm-btn sm" aria-label="Add mode"><Plus size={18} aria-hidden /></button>
          </form>
        )}
      </section>

      <section className="adm-card">
        <div className="adm-head">
          <h2><Bell size={18} aria-hidden /> Reminder types</h2>
          <Tip>The kinds of reminder you can add, such as Payment or Meeting. Hidden types stay on old reminders.</Tip>
        </div>
        <div className="adm-chips">
          {d.types.filter((t) => !t.archived).map((t) => { const I = TYPE_ICONS[t.icon] ?? Bell; return (
            <span key={t.id} className="adm-chip"><I size={14} aria-hidden /> {t.name}
              {owner && <button aria-label={`Hide ${t.name}`} title="Hide this type" onClick={() => act(() => sb!.from("reminder_types").update({ archived: true }).eq("id", t.id), `${t.name} hidden`)}><X size={14} aria-hidden /></button>}
            </span>
          ); })}
        </div>
        {owner && d.types.some((t) => t.archived) && (
          <div className="adm-chips hidden-sites">
            <span className="adm-hint">Hidden:</span>
            {d.types.filter((t) => t.archived).map((t) => (
              <button key={t.id} className="adm-chip muted" onClick={() => act(() => sb!.from("reminder_types").update({ archived: false }).eq("id", t.id), `${t.name} is shown again`)}><Eye size={14} aria-hidden /> {t.name}</button>
            ))}
          </div>
        )}
        {owner && (
          <form onSubmit={(e) => {
            e.preventDefault();
            const v = tidy(newType.name);
            if (!v) return;
            if (d.types.some((t) => nameKey(t.name) === nameKey(v))) { flash(`"${v}" is already a type.`); return; }
            act(() => sb!.from("reminder_types").insert({ name: v, icon: newType.icon, sort_order: 50 }), `${v} added`, () => setNewType({ name: "", icon: "bell" }));
          }}>
            <div className="adm-inline">
              <input aria-label="New reminder type" placeholder="Add a type, e.g. GST filing" value={newType.name} onChange={(e) => setNewType({ ...newType, name: e.target.value })} />
              <button className="adm-btn sm" aria-label="Add reminder type"><Plus size={18} aria-hidden /></button>
            </div>
            <div className="adm-iconpick" role="radiogroup" aria-label="Icon">
              {Object.entries(TYPE_ICONS).map(([k, I]) => (
                <button type="button" key={k} role="radio" aria-checked={newType.icon === k} aria-label={k} className={newType.icon === k ? "on" : ""} onClick={() => setNewType({ ...newType, icon: k })}><I size={18} aria-hidden /></button>
              ))}
            </div>
          </form>
        )}
      </section>

      <section className="adm-card">
        <div className="adm-head">
          <h2><Building2 size={18} aria-hidden /> Sites</h2>
          <Tip>Sites are also added automatically when you enter a payment. Hiding a site removes it from the lists but keeps all its entries.</Tip>
        </div>
        <div className="adm-chips">
          {d.sites.filter((s) => !s.archived).map((s) => (
            <span key={s.id} className="adm-chip">{s.name}
              {owner && <button aria-label={`Hide ${s.name}`} title="Hide from the lists (entries are kept)"
                onClick={() => act(() => sb!.from("sites").update({ archived: true }).eq("id", s.id), `${s.name} hidden. Its entries are kept.`)}><EyeOff size={14} aria-hidden /></button>}
            </span>
          ))}
        </div>
        {owner && d.sites.some((s) => s.archived) && (
          <div className="adm-chips hidden-sites">
            <span className="adm-hint">Hidden:</span>
            {d.sites.filter((s) => s.archived).map((s) => (
              <button key={s.id} className="adm-chip muted" title="Show again" onClick={() => act(() => sb!.from("sites").update({ archived: false }).eq("id", s.id), `${s.name} is shown again`)}>
                <Eye size={14} aria-hidden /> {s.name}
              </button>
            ))}
          </div>
        )}
        <form className="adm-inline" onSubmit={(e) => { e.preventDefault(); add("sites", d.sites, newSite, () => setNewSite("")); }}>
          <input aria-label="New site name" placeholder="Add a site in advance" value={newSite} onChange={(e) => setNewSite(e.target.value)} />
          <button className="adm-btn sm" aria-label="Add site"><Plus size={18} aria-hidden /></button>
        </form>
      </section>

      <section className="adm-card">
        <div className="adm-head">
          <h2><HardHat size={18} aria-hidden /> Contractors / vendors</h2>
          <Tip>These appear in the Payment list. New names are also added when you enter a payment.</Tip>
        </div>
        <div className="adm-chips">{d.parties.map((p) => <span key={p.id} className="adm-chip">{p.name}</span>)}</div>
        <form className="adm-inline" onSubmit={(e) => { e.preventDefault(); add("parties", d.parties, newParty, () => setNewParty("")); }}>
          <input aria-label="New contractor name" placeholder="Register a contractor" value={newParty} onChange={(e) => setNewParty(e.target.value)} />
          <button className="adm-btn sm" aria-label="Add contractor"><Plus size={18} aria-hidden /></button>
        </form>
      </section>

      <section className="adm-card">
        <div className="adm-head">
          <h2><Users size={18} aria-hidden /> People with access</h2>
          <Tip><b>Owner:</b> everything, including editing, deleting and settings. <b>Staff:</b> can add entries and view reports.</Tip>
        </div>
        <ul className="adm-people">
          {d.admins.map((a) => (
            <li key={a.email} className={a.active ? "" : "off"}>
              <Avatar name={a.name} url={avatars[a.email]} size={40} />
              <span className="who"><b>{a.name}{a.email === me.email && " (you)"}</b><small>{a.email}</small></span>
              <span className={"adm-tag " + (a.active ? (a.role === "owner" ? "dark" : "") : "red")}>
                {a.active && a.role === "owner" && <ShieldCheck size={12} aria-hidden />}
                {a.active ? (a.role === "owner" ? "Owner" : "Staff") : "No access"}
              </span>
              {owner && a.email !== me.email && (
                <button className="adm-link" onClick={() => act(() => sb!.from("admins").update({ active: !a.active }).eq("email", a.email), a.active ? `${a.name} can no longer sign in to the app.` : `${a.name} has access again.`)}>
                  {a.active ? "Remove access" : "Give access"}
                </button>
              )}
            </li>
          ))}
        </ul>
        {owner && (
          <details className="adm-addperson">
            <summary><UserPlus size={18} aria-hidden /> Add a person</summary>
            <form onSubmit={(e) => {
              e.preventDefault();
              const email = adm.email.trim().toLowerCase();
              if (!tidy(adm.name) || !email) return;
              act(() => sb!.from("admins").insert({ name: tidy(adm.name), email, role: adm.role }), `${tidy(adm.name)} added. Create their login in Supabase: Authentication → Users → Add user.`, () => setAdm({ name: "", email: "", role: "staff" }));
            }}>
              <Label htmlFor="an">Name</Label>
              <input id="an" value={adm.name} onChange={(e) => setAdm({ ...adm, name: e.target.value })} />
              <Label htmlFor="ae">Email</Label>
              <input id="ae" type="email" value={adm.email} onChange={(e) => setAdm({ ...adm, email: e.target.value })} />
              <Label htmlFor="ar">Role</Label>
              <select id="ar" value={adm.role} onChange={(e) => setAdm({ ...adm, role: e.target.value })}>
                <option value="staff">Staff: add entries and view</option>
                <option value="owner">Owner: everything</option>
              </select>
              <button className="adm-btn sm"><UserPlus size={16} aria-hidden /> Add person</button>
            </form>
          </details>
        )}
      </section>

      <p className="adm-hint adm-foot"><CalendarDays size={14} aria-hidden /> Every add, edit and delete is recorded with who did it and when.</p>
    </div>
  );
}
