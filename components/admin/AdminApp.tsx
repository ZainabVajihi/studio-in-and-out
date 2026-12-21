"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { House, BookOpen, ChartPie, ChartColumn, Store, Settings, Plus, Ellipsis, WifiOff, CircleCheck, CircleAlert, RefreshCw, Bell, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { type Admin, type Data, sb, loadAll, saveSnapshot, readSnapshot, clearSnapshot, friendlyError, avatarUrls } from "@/lib/admin/data";
import { Login } from "./Login";
import { EntryForm } from "./EntryForm";
import { Ledger, Summary, Vendors } from "./Reports";
import { SettingsView } from "./SettingsView";
import { Home } from "./Home";
import { Dashboard } from "./Dashboard";
import { Reminders, dueSoon } from "./Reminders";
import { Sheet } from "./ui";
import { UserMenu, Avatar } from "./UserMenu";
import { useInstallable } from "./Install";

type Tab = "home" | "add" | "ledger" | "reports" | "reminders" | "summary" | "vendors" | "settings";
const NAV: { k: Tab; label: string; icon: typeof House }[] = [
  { k: "home", label: "Home", icon: House },
  { k: "ledger", label: "Ledger", icon: BookOpen },
  { k: "reports", label: "Reports", icon: ChartColumn },
  { k: "reminders", label: "Reminders", icon: Bell },
  { k: "summary", label: "Summary", icon: ChartPie },
  { k: "vendors", label: "Vendors", icon: Store },
  { k: "settings", label: "Settings", icon: Settings },
];
const TITLES: Record<Tab, string> = { home: "Home", add: "New entry", ledger: "Ledger", reports: "Reports", reminders: "Reminders", summary: "Summary", vendors: "Vendors", settings: "Settings" };

export function AdminApp() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [d, setD] = useState<Data | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<number | null>(null); // set when showing offline data
  const [err, setErr] = useState("");
  const [tab, setTabRaw] = useState<Tab>("home");
  const [kind, setKind] = useState<"pay" | "credit">("pay");
  const [ledgerSite, setLedgerSite] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const [newReminder, setNewReminder] = useState(false);
  const [preset, setPreset] = useState<{ site?: string; note?: string } | undefined>(undefined);
  const [openReminder, setOpenReminder] = useState<string | null>(null);
  const [toast, setToast] = useState<{ m: string; bad: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const setTab = useCallback((t: Tab) => { setTabRaw(t); window.scrollTo({ top: 0 }); }, []);

  const flash = useCallback((m: string) => {
    const bad = /n't|not |no |error|wrong|fail|please|too /i.test(m);
    setToast({ m, bad });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // a tapped notification opens /admin?reminder=<id>
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("reminder");
    if (id) { setTabRaw("reminders"); setOpenReminder(id); history.replaceState(null, "", "/admin"); }
  }, []);

  // ---- who is signed in ----
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---- load everything, and reload when anyone changes something ----
  const reload = useCallback(async () => {
    try {
      const fresh = await loadAll();
      setD(fresh);
      setSavedAt(null);
      setErr("");
      saveSnapshot(fresh);
      avatarUrls(fresh.admins).then(setAvatars).catch(() => {});
    } catch (e) {
      const snap = readSnapshot();
      if (snap) { setD((cur) => cur ?? snap.d); setSavedAt(snap.at); }
      setErr(friendlyError(e));
    }
  }, []);

  useEffect(() => {
    if (!session || !sb) return;
    const snap = readSnapshot();
    if (snap) setD((cur) => cur ?? snap.d); // show the last copy at once, then refresh
    reload();
    let t: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(t); t = setTimeout(reload, 300); };
    const ch = sb.channel("admin-live").on("postgres_changes", { event: "*", schema: "public" }, soon).subscribe();
    const onFocus = () => { if (document.visibilityState === "visible") soon(); };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", soon);
    return () => {
      clearTimeout(t);
      sb!.removeChannel(ch);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("online", soon);
    };
  }, [session, reload]);

  // after any save: show the message and refresh (live updates also refresh)
  const done = useCallback((m: string) => { flash(m); reload(); }, [flash, reload]);

  const signOut = useCallback(async () => {
    clearSnapshot();
    setD(null);
    setTabRaw("home");
    await sb?.auth.signOut();
  }, []);

  const email = (session?.user.email ?? "").toLowerCase();
  const me: Admin | undefined = d?.admins.find((a) => a.email === email && a.active);
  useInstallable(!!session && !!me);

  if (!sb) return <div className="adm-login"><p>The database isn&apos;t connected in this build.</p></div>;
  if (session === undefined) return <div className="adm-loading" aria-busy="true"><span className="adm-spin" />Loading…</div>;
  if (!session) return <Login />;

  if (!d) return <div className="adm-loading" aria-busy="true">{err ? <><CircleAlert size={28} aria-hidden />{err}<button className="adm-btn sm" onClick={reload}><RefreshCw size={16} aria-hidden /> Try again</button></> : <><span className="adm-spin" />Loading your accounts…</>}</div>;
  if (!me)
    return (
      <div className="adm-login">
        <img src="/assets/logo.png" alt="Studio In & Out" width={150} height={67} />
        <h1>No access</h1>
        <p><b>{email}</b> isn&apos;t on the admin list, or its access was removed. Ask an owner to add you in Settings.</p>
        <button className="adm-btn" onClick={signOut}>Sign out</button>
      </div>
    );

  const add = (k: "pay" | "credit", p?: { site?: string; note?: string }) => { setKind(k); setPreset(p); setTab("add"); };
  const due = dueSoon(d, me).length;
  const openSite = (id: number) => { setLedgerSite(id); setTab("ledger"); };
  const myAvatar = avatars[me.email];

  return (
    <div className="adm">
      {/* laptop: sidebar */}
      <aside className="adm-side" aria-label="Main menu">
        <div className="adm-side-brand">
          <img src="/assets/logo.png" alt="Studio In & Out" width={110} height={49} />
          <span>Accounts</span>
        </div>
        <button className="adm-btn adm-side-add" onClick={() => setAddMenu(true)}><Plus size={18} aria-hidden /> New</button>
        <nav>
          {NAV.map(({ k, label, icon: Icon }) => (
            <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>
              <Icon size={20} aria-hidden /> {label}
              {k === "reminders" && due > 0 && <span className="adm-badge" aria-label={`${due} due`}>{due}</span>}
            </button>
          ))}
        </nav>
        <button className="adm-side-user" onClick={() => setMenu(true)} aria-label="Account menu">
          <Avatar name={me.name} url={myAvatar} size={36} />
          <span><b>{me.name}</b><small>{me.role === "owner" ? "Owner" : "Staff"}</small></span>
          <Ellipsis size={18} aria-hidden />
        </button>
      </aside>

      <div className="adm-body">
        {/* phone: top bar */}
        <header className="adm-top">
          <img src="/assets/logo.png" alt="Studio In & Out" width={64} height={29} className="adm-top-logo" />
          <h1 className="adm-top-title">{TITLES[tab]}</h1>
          <button className="adm-top-av" onClick={() => setMenu(true)} aria-label="Account menu"><Avatar name={me.name} url={myAvatar} size={34} /></button>
        </header>

        {savedAt && (
          <p className="adm-offline"><WifiOff size={16} aria-hidden /> Offline. Showing data from {new Date(savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. New entries can&apos;t be saved until you&apos;re back online.</p>
        )}

        <main className="adm-main">
          {tab === "home" && <Home d={d} me={me} addEntry={add} openSite={openSite} avatars={avatars} openReminders={() => setTab("reminders")} flash={done} />}
          {tab === "add" && <EntryForm key={kind + (preset?.note ?? "")} kind={kind} setKind={setKind} d={d} preset={preset} onSaved={(m) => { setPreset(undefined); done(m); }} />}
          {tab === "ledger" && <Ledger d={d} me={me} flash={done} siteId={ledgerSite} setSiteId={setLedgerSite} addEntry={add} avatars={avatars} />}
          {tab === "reports" && <Dashboard d={d} openSite={openSite} />}
          {tab === "reminders" && <Reminders d={d} me={me} flash={done} avatars={avatars} addPayment={(site, note) => add("pay", { site, note })} openId={openReminder} clearOpenId={() => setOpenReminder(null)} newOpen={newReminder} setNewOpen={setNewReminder} />}
          {tab === "summary" && <Summary d={d} openSite={openSite} />}
          {tab === "vendors" && <Vendors d={d} />}
          {tab === "settings" && <SettingsView d={d} me={me} flash={done} avatars={avatars} />}
        </main>
      </div>

      {/* phone: bottom navigation; Summary, Vendors and Settings are in the account menu (top right) */}
      <nav className="adm-bottom" aria-label="Main menu">
        {(["home", "ledger"] as Tab[]).map((k) => { const n = NAV.find((x) => x.k === k)!; const Icon = n.icon; return (
          <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>
            <Icon size={22} aria-hidden /><span>{n.label}</span>
          </button>
        ); })}
        <button className={"adm-fab" + (tab === "add" || addMenu ? " on" : "")} onClick={() => setAddMenu(true)} aria-label="New payment, credit or reminder">
          <Plus size={28} strokeWidth={2.4} aria-hidden />
        </button>
        {(["reports", "reminders"] as Tab[]).map((k) => { const n = NAV.find((x) => x.k === k)!; const Icon = n.icon; return (
          <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>
            <Icon size={22} aria-hidden /><span>{n.label}</span>
            {k === "reminders" && due > 0 && <span className="adm-badge" aria-label={`${due} due`}>{due}</span>}
          </button>
        ); })}
      </nav>

      <Sheet open={addMenu} onClose={() => setAddMenu(false)} title="Add new">
        <ul className="adm-addmenu">
          <li><button onClick={() => { setAddMenu(false); add("pay"); }}><span className="adm-dot red"><ArrowUpRight size={20} aria-hidden /></span><span><b>Payment</b><small>Money paid to a contractor or vendor</small></span></button></li>
          <li><button onClick={() => { setAddMenu(false); add("credit"); }}><span className="adm-dot green"><ArrowDownLeft size={20} aria-hidden /></span><span><b>Credit</b><small>Money received from a client</small></span></button></li>
          <li><button onClick={() => { setAddMenu(false); setTab("reminders"); setNewReminder(true); }}><span className="adm-dot amber"><Bell size={20} aria-hidden /></span><span><b>Reminder</b><small>A payment due, meeting, purchase or anything else</small></span></button></li>
        </ul>
      </Sheet>

      <UserMenu me={me} avatar={myAvatar} open={menu} onClose={() => setMenu(false)} flash={done} signOut={signOut} go={(t) => setTab(t)} />

      <div className={"adm-toast" + (toast ? " show" : "") + (toast?.bad ? " bad" : "")} role="status" aria-live="polite">
        {toast && (toast.bad ? <CircleAlert size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />)}
        {toast?.m}
      </div>
    </div>
  );
}
