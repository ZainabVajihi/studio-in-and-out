"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Bell, BellRing, BellOff, Building2, CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, Download, FileText,
  HardHat, House, List, Pencil, Phone, Plus, Receipt, Repeat, RotateCcw, ShoppingCart, Trash2, Truck, Users, Wallet, Wrench,
} from "lucide-react";
import { type Admin, type Data, type Reminder, type ReminderType, sb, friendlyError, pushSupported, pushIsOn, turnOnPush, today } from "@/lib/admin/data";
import { Sheet, Tip, Field, Label } from "./ui";
import { Avatar } from "./UserMenu";

// ---------------------------------------------------------------- icons for reminder types
export const TYPE_ICONS: Record<string, typeof Bell> = {
  wallet: Wallet, users: Users, cart: ShoppingCart, hardhat: HardHat, truck: Truck, bell: Bell,
  file: FileText, calendar: CalendarDays, phone: Phone, wrench: Wrench, home: House, receipt: Receipt,
};
export function TypeIcon({ t, size = 16 }: { t?: ReminderType; size?: number }) {
  const I = TYPE_ICONS[t?.icon ?? "bell"] ?? Bell;
  return <I size={size} aria-hidden />;
}

// ---------------------------------------------------------------- dates
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fromLocal = (date: string, time: string) => new Date(`${date}T${time || "10:00"}:00`).toISOString();
const timeText = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayText = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function nextDue(r: Reminder): Date {
  const d = new Date(r.due_at);
  const now = new Date();
  do {
    if (r.repeat === "daily") d.setDate(d.getDate() + 1);
    else if (r.repeat === "weekly") d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
  } while (d < now);
  return d;
}
const BEFORE: [number, string][] = [[0, "At the time"], [15, "15 minutes before"], [60, "1 hour before"], [180, "3 hours before"], [1440, "1 day before"], [2880, "2 days before"]];
const REPEAT: [Reminder["repeat"], string][] = [["none", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["monthly", "Every month"]];

// ---------------------------------------------------------------- calendars
const gcalStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function lengthMins(t?: ReminderType) { return /meeting|visit/i.test(t?.name ?? "") ? 60 : 30; }
function describe(r: Reminder, d: Data) {
  const names = r.assignees.map((e) => d.admins.find((a) => a.email === e)?.name ?? e).join(", ");
  return [r.notes, `For: ${names}`, "Added from Studio In & Out admin (studioinandout.com/admin)"].filter(Boolean).join("\n\n");
}
/** Opens Google Calendar with the reminder filled in, ready to save. */
export function googleCalendarUrl(r: Reminder, d: Data) {
  const t = d.types.find((x) => x.id === r.type_id);
  const start = new Date(r.due_at);
  const end = new Date(start.getTime() + lengthMins(t) * 60000);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: `${t?.name ? t.name + ": " : ""}${r.title}`,
    dates: `${gcalStamp(start)}/${gcalStamp(end)}`,
    details: describe(r, d),
    ctz: "Asia/Kolkata",
  });
  const site = d.sites.find((s) => s.id === r.site_id)?.name;
  if (site) p.set("location", site);
  if (r.repeat !== "none") p.set("recur", `RRULE:FREQ=${r.repeat.toUpperCase()}`);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
/** A calendar file for iPhone / Outlook, with the alarm set. */
function downloadIcs(r: Reminder, d: Data) {
  const t = d.types.find((x) => x.id === r.type_id);
  const start = new Date(r.due_at);
  const end = new Date(start.getTime() + lengthMins(t) * 60000);
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const site = d.sites.find((s) => s.id === r.site_id)?.name;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Studio In & Out//Admin//EN", "BEGIN:VEVENT",
    `UID:${r.id}@studioinandout.com`, `DTSTAMP:${gcalStamp(new Date())}`, `DTSTART:${gcalStamp(start)}`, `DTEND:${gcalStamp(end)}`,
    `SUMMARY:${esc(`${t?.name ? t.name + ": " : ""}${r.title}`)}`, `DESCRIPTION:${esc(describe(r, d))}`,
    ...(site ? [`LOCATION:${esc(site)}`] : []),
    ...(r.repeat !== "none" ? [`RRULE:FREQ=${r.repeat.toUpperCase()}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(r.title)}`, `TRIGGER:-PT${r.remind_before}M`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  a.download = `${r.title.replace(/[^\w\- ]+/g, "").slice(0, 40) || "reminder"}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------- notifications switch
export function PushSwitch({ flash, compact }: { flash: (m: string) => void; compact?: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushIsOn().then(setOn).catch(() => setOn(false)); }, []);
  if (on === null || on) return compact ? null : on ? <p className="adm-pushon"><BellRing size={16} aria-hidden /> Notifications are on for this phone.</p> : null;
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return (
    <div className="adm-pushcard">
      <BellOff size={20} aria-hidden />
      <div>
        <b>Get reminder notifications on this phone</b>
        {!pushSupported() || (ios && !standalone) ? (
          <small>{ios ? "On iPhone, first install the app (Safari → Share → Add to Home Screen), then open it from the home screen and turn this on." : "This browser can't show notifications. Use Chrome, or add your reminders to Google Calendar."}</small>
        ) : (
          <button className="adm-btn sm" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await turnOnPush();
              if (r === "on") { setOn(true); flash("Notifications turned on"); }
              else if (r === "denied") flash("Notifications are blocked. Allow them in your phone's settings for this app.");
              else flash("Notifications aren't set up yet. Please try again later.");
            } catch (e) { flash(friendlyError(e)); } finally { setBusy(false); }
          }}><BellRing size={16} aria-hidden /> Turn on</button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- add / edit form
export function ReminderForm({ d, me, r, onDone }: { d: Data; me: Admin; r?: Reminder; onDone: (m: string) => void }) {
  const types = d.types.filter((t) => !t.archived || t.id === r?.type_id);
  const people = d.admins.filter((a) => a.active);
  const start = r ? new Date(r.due_at) : null;
  const [type, setType] = useState<number>(r?.type_id ?? types[0]?.id ?? 0);
  const [title, setTitle] = useState(r?.title ?? "");
  const [site, setSite] = useState<string>(r?.site_id ? String(r.site_id) : "");
  const [date, setDate] = useState(start ? ymd(start) : today());
  const [time, setTime] = useState(start ? hm(start) : "10:00");
  const [before, setBefore] = useState(r?.remind_before ?? 60);
  const [repeat, setRepeat] = useState<Reminder["repeat"]>(r?.repeat ?? "none");
  const [who, setWho] = useState<string[]>(r?.assignees ?? people.map((a) => a.email));
  const [notes, setNotes] = useState(r?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const toggle = (e: string) => setWho((w) => (w.includes(e) ? w.filter((x) => x !== e) : [...w, e]));
  const t = types.find((x) => x.id === type);

  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!title.trim()) { setMsg("Please give the reminder a title."); return; }
      if (!who.length) { setMsg("Choose who should be reminded."); return; }
      setBusy(true); setMsg("");
      const row = { type_id: type, title: title.trim(), site_id: site ? Number(site) : null, due_at: fromLocal(date, time), remind_before: before, repeat, assignees: who, notes: notes.trim() || null };
      const { error } = r ? await sb!.from("reminders").update(row).eq("id", r.id) : await sb!.from("reminders").insert(row);
      setBusy(false);
      if (error) setMsg(friendlyError(error)); else onDone(r ? "Reminder updated" : "Reminder added");
    }}>
      <div className="adm-label"><label>Type</label><Tip>Owners can add or change reminder types in Settings.</Tip></div>
      <div className="adm-chips adm-types" role="radiogroup" aria-label="Type">
        {types.map((x) => (
          <button type="button" key={x.id} role="radio" aria-checked={type === x.id} className={"adm-chip pick" + (type === x.id ? " on" : "")} onClick={() => setType(x.id)}>
            <TypeIcon t={x} size={15} />{x.name}
          </button>
        ))}
      </div>

      <Label htmlFor="rt">What</Label>
      <Field icon={TYPE_ICONS[t?.icon ?? "bell"] ?? Bell}>
        <input id="rt" placeholder={/pay/i.test(t?.name ?? "") ? "e.g. Pay Ramesh Tiles 2nd instalment" : /meet/i.test(t?.name ?? "") ? "e.g. Meeting with Mr. Shah about kitchen" : "e.g. Order bathroom tiles"} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Label htmlFor="rs" optional>Site</Label>
      <Field icon={Building2}>
        <select id="rs" value={site} onChange={(e) => setSite(e.target.value)}>
          <option value="">No site</option>
          {d.sites.filter((s) => !s.archived || String(s.id) === site).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>

      <div className="adm-two">
        <div><Label htmlFor="rd">Date</Label><Field icon={CalendarDays}><input id="rd" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <div><Label htmlFor="rh">Time</Label><Field icon={Clock}><input id="rh" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field></div>
      </div>

      <div className="adm-two">
        <div>
          <Label htmlFor="rb" tip="When the notification arrives on the phones of the people chosen below.">Notify</Label>
          <select id="rb" value={before} onChange={(e) => setBefore(Number(e.target.value))}>
            {BEFORE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="rr">Repeat</Label>
          <select id="rr" value={repeat} onChange={(e) => setRepeat(e.target.value as Reminder["repeat"])}>
            {REPEAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="adm-label"><label>Remind</label><Tip>Choose one person or both. Only they get the notification; everyone can see the reminder.</Tip></div>
      <div className="adm-who">
        {people.map((a) => (
          <button type="button" key={a.email} aria-pressed={who.includes(a.email)} className={who.includes(a.email) ? "on" : ""} onClick={() => toggle(a.email)}>
            <span className="tick">{who.includes(a.email) && <Check size={14} aria-hidden />}</span>
            {a.name}{a.email === me.email && <small>you</small>}
          </button>
        ))}
        {people.length > 1 && (
          <button type="button" className={"all" + (who.length === people.length ? " on" : "")} onClick={() => setWho(who.length === people.length ? [me.email] : people.map((a) => a.email))}>
            {who.length === people.length ? "Just me" : "Everyone"}
          </button>
        )}
      </div>

      <Label htmlFor="rn" optional>Notes</Label>
      <textarea id="rn" className="adm-textarea" rows={3} placeholder="Amount, phone number, address, anything useful" value={notes} onChange={(e) => setNotes(e.target.value)} />

      <button className="adm-btn" disabled={busy}><Bell size={18} aria-hidden /> {busy ? "Saving…" : r ? "Save changes" : "Add reminder"}</button>
      <p className="adm-err" role="alert">{msg}</p>
    </form>
  );
}

// ---------------------------------------------------------------- one reminder in a list
function Row({ r, d, onOpen, onDone, avatars }: { r: Reminder; d: Data; onOpen: () => void; onDone: () => void; avatars: Record<string, string> }) {
  const t = d.types.find((x) => x.id === r.type_id);
  const due = new Date(r.due_at);
  const late = r.status === "open" && due < new Date();
  const site = d.sites.find((s) => s.id === r.site_id)?.name;
  return (
    <li className={"adm-rem" + (r.status === "done" ? " done" : "") + (late ? " late" : "")}>
      <button className="adm-rem-check" aria-label={r.status === "done" ? `Mark “${r.title}” not done` : `Mark “${r.title}” done`} onClick={onDone}>
        {r.status === "done" ? <Check size={16} aria-hidden /> : null}
      </button>
      <button className="adm-rem-main" onClick={onOpen}>
        <span className="t">{r.title}</span>
        <small>
          <span className="type"><TypeIcon t={t} size={13} /> {t?.name}</span>
          <span className={late ? "late" : ""}><Clock size={13} aria-hidden /> {dayText(due)}, {timeText(due)}</span>
          {site && <span><Building2 size={13} aria-hidden /> {site}</span>}
          {r.repeat !== "none" && <span><Repeat size={13} aria-hidden /> {r.repeat}</span>}
        </small>
      </button>
      <span className="adm-rem-who">
        {r.assignees.slice(0, 3).map((e) => {
          const a = d.admins.find((x) => x.email === e);
          return <Avatar key={e} name={a?.name ?? e} url={avatars[e]} size={24} />;
        })}
      </span>
    </li>
  );
}

// ---------------------------------------------------------------- the reminders screen
type Props = {
  d: Data; me: Admin; flash: (m: string) => void; avatars: Record<string, string>;
  addPayment: (site?: string, note?: string) => void; openId?: string | null; clearOpenId?: () => void;
  newOpen: boolean; setNewOpen: (o: boolean) => void;
};

export function Reminders({ d, me, flash, avatars, addPayment, openId, clearOpenId, newOpen, setNewOpen }: Props) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [whose, setWhose] = useState<"mine" | "all">("mine");
  const [picked, setPicked] = useState<Reminder | null>(null);
  const [editing, setEditing] = useState(false);
  const [askPay, setAskPay] = useState<Reminder | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [day, setDay] = useState(today());

  useEffect(() => {
    if (!openId) return;
    const r = d.reminders.find((x) => x.id === openId);
    if (r) { setPicked(r); setEditing(false); }
    clearOpenId?.();
  }, [openId, d.reminders, clearOpenId]);

  const mine = (r: Reminder) => whose === "all" || r.assignees.includes(me.email);
  const list = useMemo(() => d.reminders.filter(mine).sort((a, b) => a.due_at.localeCompare(b.due_at)), [d.reminders, whose, me.email]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = list.filter((r) => r.status === "open");
  const done = list.filter((r) => r.status === "done").sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")).slice(0, 30);

  const now = new Date();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const groups: [string, Reminder[]][] = [
    ["Overdue", open.filter((r) => new Date(r.due_at) < now)],
    ["Today", open.filter((r) => { const x = new Date(r.due_at); return x >= now && x < addDays(t0, 1); })],
    ["Tomorrow", open.filter((r) => { const x = new Date(r.due_at); return x >= addDays(t0, 1) && x < addDays(t0, 2); })],
    ["Next 7 days", open.filter((r) => { const x = new Date(r.due_at); return x >= addDays(t0, 2) && x < addDays(t0, 8); })],
    ["Later", open.filter((r) => new Date(r.due_at) >= addDays(t0, 8))],
  ];

  async function toggleDone(r: Reminder) {
    let error: unknown = null;
    if (r.status === "open" && r.repeat !== "none") {
      const next = nextDue(r);
      ({ error } = await sb!.from("reminders").update({ due_at: next.toISOString() }).eq("id", r.id));
      flash(error ? friendlyError(error) : `Done. Next one: ${dayText(next)}, ${timeText(next)}`);
    } else {
      ({ error } = await sb!.from("reminders").update({ status: r.status === "done" ? "open" : "done" }).eq("id", r.id));
      flash(error ? friendlyError(error) : r.status === "done" ? "Marked not done" : "Marked done");
    }
    setPicked(null);
    // a payment or purchase that's done usually needs entering in the accounts
    const t = d.types.find((x) => x.id === r.type_id);
    if (!error && r.status === "open" && /pay|purchase/i.test(t?.name ?? "")) setAskPay(r);
  }

  async function remove(r: Reminder) {
    const { error } = await sb!.from("reminders").update({ deleted_at: new Date().toISOString() }).eq("id", r.id);
    setPicked(null);
    flash(error ? friendlyError(error) : "Reminder deleted");
  }

  // calendar
  const first = new Date(month);
  const startPad = (first.getDay() + 6) % 7; // weeks start on Monday
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i - startPad));
  const onDay = (s: string) => list.filter((r) => ymd(new Date(r.due_at)) === s);
  const pickedT = picked ? d.types.find((x) => x.id === picked.type_id) : undefined;

  return (
    <div className="adm-reminders">
      <PushSwitch flash={flash} compact />

      <section className="adm-card">
        <div className="adm-head">
          <h2><Bell size={18} aria-hidden /> Reminders</h2>
          <button className="adm-btn sm" onClick={() => setNewOpen(true)}><Plus size={16} aria-hidden /> New</button>
        </div>
        <div className="adm-two adm-rem-tools">
          <div className="adm-seg small" role="radiogroup" aria-label="Whose reminders">
            <button role="radio" aria-checked={whose === "mine"} className={whose === "mine" ? "on" : ""} onClick={() => setWhose("mine")}>For me</button>
            <button role="radio" aria-checked={whose === "all"} className={whose === "all" ? "on" : ""} onClick={() => setWhose("all")}>Everyone</button>
          </div>
          <div className="adm-seg small" role="radiogroup" aria-label="View">
            <button role="radio" aria-checked={view === "list"} className={view === "list" ? "on" : ""} onClick={() => setView("list")}><List size={15} aria-hidden /> List</button>
            <button role="radio" aria-checked={view === "calendar"} className={view === "calendar" ? "on" : ""} onClick={() => setView("calendar")}><CalendarDays size={15} aria-hidden /> Month</button>
          </div>
        </div>

        {view === "list" ? (
          <>
            {open.length === 0 && (
              <div className="adm-emptystate">
                <Bell size={36} aria-hidden />
                <p>No upcoming reminders{whose === "mine" ? " for you" : ""}.</p>
                <button className="adm-btn sm" onClick={() => setNewOpen(true)}><Plus size={16} aria-hidden /> Add a reminder</button>
              </div>
            )}
            {groups.filter(([, l]) => l.length).map(([name, l]) => (
              <div key={name} className={"adm-rem-group" + (name === "Overdue" ? " late" : "")}>
                <h3>{name} <span>{l.length}</span></h3>
                <ul>{l.map((r) => <Row key={r.id} r={r} d={d} avatars={avatars} onOpen={() => { setPicked(r); setEditing(false); }} onDone={() => toggleDone(r)} />)}</ul>
              </div>
            ))}
            {done.length > 0 && (
              <div className="adm-rem-group">
                <button className="adm-link" onClick={() => setShowDone(!showDone)}><Check size={15} aria-hidden /> {showDone ? "Hide" : "Show"} done ({done.length})</button>
                {showDone && <ul>{done.map((r) => <Row key={r.id} r={r} d={d} avatars={avatars} onOpen={() => { setPicked(r); setEditing(false); }} onDone={() => toggleDone(r)} />)}</ul>}
              </div>
            )}
          </>
        ) : (
          <div className="adm-cal">
            <div className="adm-cal-head">
              <button className="adm-iconbtn" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={20} aria-hidden /></button>
              <b>{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</b>
              <button className="adm-iconbtn" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={20} aria-hidden /></button>
            </div>
            <div className="adm-cal-grid" role="grid">
              {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => <span key={i} className="wd" aria-hidden>{w}</span>)}
              {days.map((x) => {
                const s = ymd(x);
                const items = onDay(s);
                const late = items.some((r) => r.status === "open" && new Date(r.due_at) < now);
                return (
                  <button key={s} className={"d" + (x.getMonth() !== month.getMonth() ? " out" : "") + (s === today() ? " today" : "") + (s === day ? " sel" : "")}
                    onClick={() => setDay(s)} aria-label={`${x.toDateString()}${items.length ? `, ${items.length} reminders` : ""}`}>
                    {x.getDate()}
                    {items.length > 0 && <i className={late ? "late" : items.every((r) => r.status === "done") ? "done" : ""}>{items.length > 1 ? items.length : ""}</i>}
                  </button>
                );
              })}
            </div>
            <h3 className="adm-cal-day">{new Date(day + "T12:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</h3>
            {onDay(day).length === 0 ? (
              <p className="adm-empty">Nothing on this day. <button className="adm-link" onClick={() => setNewOpen(true)}>Add one</button></p>
            ) : (
              <ul className="adm-rem-group">{onDay(day).map((r) => <Row key={r.id} r={r} d={d} avatars={avatars} onOpen={() => { setPicked(r); setEditing(false); }} onDone={() => toggleDone(r)} />)}</ul>
            )}
          </div>
        )}
      </section>

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="New reminder">
        {newOpen && <ReminderForm d={d} me={me} onDone={(m) => { setNewOpen(false); flash(m); }} />}
      </Sheet>

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={editing ? "Edit reminder" : pickedT?.name ?? "Reminder"}>
        {picked && (editing ? (
          <ReminderForm d={d} me={me} r={picked} onDone={(m) => { setPicked(null); setEditing(false); flash(m); }} />
        ) : (
          <div className="adm-entry">
            <div className="adm-rem-title"><span className="adm-dot"><TypeIcon t={pickedT} size={18} /></span><b>{picked.title}</b></div>
            <dl>
              <dt><Clock size={14} aria-hidden /> When</dt><dd>{dayText(new Date(picked.due_at))}, {timeText(new Date(picked.due_at))}</dd>
              <dt><Bell size={14} aria-hidden /> Notify</dt><dd>{BEFORE.find(([v]) => v === picked.remind_before)?.[1] ?? `${picked.remind_before} min before`}</dd>
              {picked.repeat !== "none" && <><dt><Repeat size={14} aria-hidden /> Repeats</dt><dd>{REPEAT.find(([v]) => v === picked.repeat)?.[1]}</dd></>}
              {picked.site_id && <><dt><Building2 size={14} aria-hidden /> Site</dt><dd>{d.sites.find((s) => s.id === picked.site_id)?.name}</dd></>}
              <dt><Users size={14} aria-hidden /> For</dt><dd>{picked.assignees.map((e) => d.admins.find((a) => a.email === e)?.name ?? e).join(", ")}</dd>
              {picked.notes && <><dt>Notes</dt><dd className="pre">{picked.notes}</dd></>}
              <dt>Added by</dt><dd>{d.admins.find((a) => a.email === picked.created_by)?.name ?? picked.created_by}</dd>
              {picked.status === "done" && <><dt><Check size={14} aria-hidden /> Done</dt><dd>{d.admins.find((a) => a.email === picked.done_by)?.name}, {picked.done_at && new Date(picked.done_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</dd></>}
            </dl>
            <div className="adm-calbtns">
              <a className="adm-btn ghost" href={googleCalendarUrl(picked, d)} target="_blank" rel="noopener noreferrer"><CalendarPlus size={18} aria-hidden /> Add to Google Calendar</a>
              <button className="adm-btn ghost" onClick={() => downloadIcs(picked, d)}><Download size={18} aria-hidden /> iPhone / other calendar</button>
            </div>
            <div className="adm-actions">
              <button className="adm-btn ghost" onClick={() => remove(picked)} aria-label="Delete reminder"><Trash2 size={18} aria-hidden /></button>
              <button className="adm-btn ghost" onClick={() => setEditing(true)}><Pencil size={18} aria-hidden /> Edit</button>
              <button className="adm-btn" onClick={() => toggleDone(picked)}>
                {picked.status === "done" ? <><RotateCcw size={18} aria-hidden /> Not done</> : <><Check size={18} aria-hidden /> Done</>}
              </button>
            </div>
          </div>
        ))}
      </Sheet>

      <Sheet open={!!askPay} onClose={() => setAskPay(null)} title="Add it to the accounts?">
        {askPay && (
          <div>
            <p className="adm-hint">You marked “{askPay.title}” done. Do you want to enter the payment now?</p>
            <div className="adm-actions">
              <button className="adm-btn ghost" onClick={() => setAskPay(null)}>Not now</button>
              <button className="adm-btn" onClick={() => {
                const site = d.sites.find((s) => s.id === askPay.site_id)?.name;
                setAskPay(null);
                addPayment(site, askPay.title);
              }}><Wallet size={18} aria-hidden /> Add payment</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

/** Reminders due today or overdue for this person, for the Home screen and the badge. */
export function dueSoon(d: Data, me: Admin) {
  const end = new Date(); end.setHours(23, 59, 59, 999);
  return d.reminders.filter((r) => r.status === "open" && r.assignees.includes(me.email) && new Date(r.due_at) <= end).sort((a, b) => a.due_at.localeCompare(b.due_at));
}
