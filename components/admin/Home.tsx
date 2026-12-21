"use client";
import { ArrowDownLeft, ArrowUpRight, Building2, ChevronRight, CircleAlert, Scale, Plus, Inbox, Bell, Clock } from "lucide-react";
import { type Admin, type Data, money, fdate, today } from "@/lib/admin/data";
import { Tip } from "./ui";
import { InstallCard } from "./Install";
import { dueSoon, TypeIcon, PushSwitch } from "./Reminders";

type Props = {
  d: Data;
  me: Admin;
  addEntry: (k: "pay" | "credit") => void;
  openSite: (id: number) => void;
  avatars: Record<string, string>;
  openReminders: () => void;
  flash: (m: string) => void;
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function Home({ d, me, addEntry, openSite, avatars, openReminders, flash }: Props) {
  const soon = dueSoon(d, me);
  const cur = d.settings.currency;
  const limit = Math.round(d.settings.green_limit * 100);
  const live = d.entries.filter((e) => !e.deleted_at);
  let rec = 0, paid = 0;
  for (const e of live) if (e.type === "credit") rec += e.amount; else paid += e.amount;

  const bySite = new Map<number, number>();
  for (const e of live) bySite.set(e.site_id, (bySite.get(e.site_id) ?? 0) + (e.type === "credit" ? e.amount : -e.amount));
  const attention = [...bySite.entries()]
    .filter(([, b]) => b < limit)
    .sort((a, b) => a[1] - b[1])
    .map(([id, b]) => ({ site: d.sites.find((s) => s.id === id)!, b }))
    .filter((x) => x.site);

  // this month
  const ym = today().slice(0, 7);
  let mRec = 0, mPaid = 0;
  for (const e of live) if (e.entry_date.startsWith(ym)) { if (e.type === "credit") mRec += e.amount; else mPaid += e.amount; }

  const recent = [...live].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const party = (id: number | null) => d.parties.find((p) => p.id === id)?.name ?? "?";
  const siteName = (id: number) => d.sites.find((s) => s.id === id)?.name ?? "?";
  const who = (email: string) => d.admins.find((a) => a.email === email);

  return (
    <div className="adm-home">
      <section className="adm-hello">
        <p>{greeting()},</p>
        <h1>{me.name.split(" ")[0]}</h1>
      </section>

      <InstallCard />

      <div className="adm-quick">
        <button className="adm-quickbtn pay" onClick={() => addEntry("pay")}>
          <span className="ico"><ArrowUpRight size={22} aria-hidden /></span>
          <span><b>Add payment</b><small>Money paid out</small></span>
        </button>
        <button className="adm-quickbtn credit" onClick={() => addEntry("credit")}>
          <span className="ico"><ArrowDownLeft size={22} aria-hidden /></span>
          <span><b>Add credit</b><small>Money received</small></span>
        </button>
      </div>

      {soon.length > 0 && (
        <section className="adm-card adm-duecard">
          <div className="adm-head">
            <h2><Bell size={18} aria-hidden /> Due today</h2>
            <button className="adm-link" onClick={openReminders}>All reminders <ChevronRight size={16} aria-hidden /></button>
          </div>
          <ul className="adm-list">
            {soon.slice(0, 4).map((r) => {
              const late = new Date(r.due_at) < new Date();
              return (
                <li key={r.id}>
                  <button className="adm-listrow" onClick={openReminders}>
                    <span className={"adm-dot " + (late ? "red" : "amber")}><TypeIcon t={d.types.find((t) => t.id === r.type_id)} size={16} /></span>
                    <span className="main">{r.title}<small><Clock size={12} aria-hidden /> {late ? "Overdue · " : ""}{new Date(r.due_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small></span>
                    <ChevronRight size={18} aria-hidden className="chev" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {d.reminders.some((r) => r.assignees.includes(me.email)) && <PushSwitch flash={flash} compact />}

      <div className="adm-kpis">
        <div className="adm-kpi">
          <span className="lbl"><ArrowDownLeft size={15} aria-hidden /> Received</span>
          <b>{money(rec, cur)}</b>
          <small>{money(mRec, cur)} this month</small>
        </div>
        <div className="adm-kpi">
          <span className="lbl"><ArrowUpRight size={15} aria-hidden /> Paid out</span>
          <b>{money(paid, cur)}</b>
          <small>{money(mPaid, cur)} this month</small>
        </div>
        <div className={"adm-kpi wide" + (rec - paid < 0 ? " neg" : "")}>
          <span className="lbl"><Scale size={15} aria-hidden /> Balance across all sites
            <Tip>Everything received minus everything paid out, for all sites together.</Tip>
          </span>
          <b>{money(rec - paid, cur)}</b>
          <small>{bySite.size} {bySite.size === 1 ? "site" : "sites"} with entries</small>
        </div>
      </div>

      <section className="adm-card">
        <div className="adm-head">
          <h2><CircleAlert size={18} aria-hidden /> Needs attention</h2>
          <Tip>Sites whose balance is negative (red) or below the green limit of {money(limit, cur)} (orange). Owners can change the limit in Settings.</Tip>
        </div>
        {attention.length === 0 ? (
          <p className="adm-okay">All sites are at or above {money(limit, cur)}.</p>
        ) : (
          <ul className="adm-list">
            {attention.map(({ site, b }) => (
              <li key={site.id}>
                <button className="adm-listrow" onClick={() => openSite(site.id)}>
                  <span className={"adm-dot " + (b < 0 ? "red" : "orange")}><Building2 size={16} aria-hidden /></span>
                  <span className="main">{site.name}<small>{b < 0 ? "Overspent" : "Running low"}</small></span>
                  <span className={"amt " + (b < 0 ? "out" : "low")}>{money(b, cur)}</span>
                  <ChevronRight size={18} aria-hidden className="chev" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="adm-card">
        <h2>Recent entries</h2>
        {recent.length === 0 ? (
          <div className="adm-emptystate">
            <Inbox size={36} aria-hidden />
            <p>No entries yet.</p>
            <button className="adm-btn sm" onClick={() => addEntry("pay")}><Plus size={16} aria-hidden /> Add the first one</button>
          </div>
        ) : (
          <ul className="adm-list">
            {recent.map((e) => {
              const a = who(e.created_by);
              return (
                <li key={e.id}>
                  <button className="adm-listrow" onClick={() => openSite(e.site_id)}>
                    <span className={"adm-dot " + (e.type === "pay" ? "red" : "green")}>
                      {e.type === "pay" ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownLeft size={16} aria-hidden />}
                    </span>
                    <span className="main">
                      {e.type === "pay" ? party(e.party_id) : `Received · ${e.mode}`}
                      <small>{siteName(e.site_id)} · {fdate(e.entry_date)}</small>
                    </span>
                    <span className={"amt " + (e.type === "pay" ? "out" : "in")}>{e.type === "pay" ? "−" : "+"}{money(e.amount, cur)}</span>
                    {a && (avatars[a.email]
                      ? <img className="adm-mini-av" src={avatars[a.email]} alt={`Added by ${a.name}`} title={`Added by ${a.name}`} />
                      : <span className="adm-mini-av" title={`Added by ${a.name}`} aria-label={`Added by ${a.name}`}>{a.name[0]}</span>)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
