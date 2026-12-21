"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { type Admin, type Data, sb, emptyData, loadAll, saveSnapshot, readSnapshot, clearSnapshot, friendlyError } from "@/lib/admin/data";
import { Login } from "./Login";
import { EntryForm } from "./EntryForm";
import { Ledger, Summary, Vendors } from "./Reports";
import { SettingsView } from "./SettingsView";
import { useServiceWorker } from "./Install";

const TABS = [
  ["pay", "Payment"],
  ["credit", "Credit"],
  ["ledger", "Ledger"],
  ["summary", "Summary"],
  ["vendors", "Vendors"],
  ["settings", "Settings"],
] as const;
type Tab = (typeof TABS)[number][0];

export function AdminApp() {
  useServiceWorker();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [d, setD] = useState<Data | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null); // set when showing offline data
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("pay");
  const [ledgerSite, setLedgerSite] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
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
    await sb?.auth.signOut();
  }, []);

  if (!sb) return <div className="adm-login"><p>The database isn't connected in this build.</p></div>;
  if (session === undefined) return <div className="adm-loading" aria-busy="true">Loading…</div>;
  if (!session) return <Login />;

  const email = (session.user.email ?? "").toLowerCase();
  if (!d) return <div className="adm-loading" aria-busy="true">{err || "Loading your accounts…"}</div>;
  const me: Admin | undefined = d.admins.find((a) => a.email === email && a.active);
  if (!me)
    return (
      <div className="adm-login">
        <h1>No access</h1>
        <p><b>{email}</b> isn&apos;t on the admin list, or its access was removed. Ask an owner to add you in Settings.</p>
        <button className="adm-btn" onClick={signOut}>Sign out</button>
      </div>
    );

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-brand">
          <img src="/assets/logo.png" alt="Studio In & Out" width={90} height={40} />
          <span>Accounts</span>
        </div>
        <span className="adm-me">{me.name}</span>
      </header>
      <nav className="adm-tabs" aria-label="Sections">
        {TABS.map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      {savedAt && (
        <p className="adm-offline">Offline. Showing data from {new Date(savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. New entries can&apos;t be saved until you&apos;re back online.</p>
      )}
      <main className="adm-main">
        {tab === "pay" && <EntryForm key="pay" kind="pay" d={d} onSaved={done} />}
        {tab === "credit" && <EntryForm key="credit" kind="credit" d={d} onSaved={done} />}
        {tab === "ledger" && <Ledger d={d} me={me} flash={done} siteId={ledgerSite} setSiteId={setLedgerSite} />}
        {tab === "summary" && <Summary d={d} openSite={(id) => { setLedgerSite(id); setTab("ledger"); }} />}
        {tab === "vendors" && <Vendors d={d} />}
        {tab === "settings" && <SettingsView d={d} me={me} flash={done} signOut={signOut} />}
      </main>
      <div className={"adm-toast" + (toast ? " show" : "")} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
