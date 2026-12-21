"use client";
import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own button instead of the browser's banner
    deferred = e as PromptEvent;
    listeners.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((f) => f()); });
}

const standalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const ios = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

/**
 * Makes /admin installable, but only once an admin has signed in: the app manifest and the
 * offline helper are added then, so the sign-in page never offers to install anything.
 */
export function useInstallable(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    if (!document.querySelector('link[rel="manifest"]')) {
      const l = document.createElement("link");
      l.rel = "manifest";
      l.href = "/admin/manifest.webmanifest";
      document.head.appendChild(l);
    }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin" }).catch(() => {});
    // signing out takes the install option away again
    return () => { document.querySelector('link[rel="manifest"]')?.remove(); };
  }, [signedIn]);
}

/** A card on Home inviting a signed-in admin to install the app; hidden once installed or dismissed. */
export function InstallCard() {
  const [, tick] = useState(0);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(localStorage.getItem("sio-install-dismissed") === "1"); } catch { setHidden(false); }
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  if (hidden || standalone()) return null;
  return (
    <section className="adm-installcard">
      <span className="ico"><Smartphone size={22} aria-hidden /></span>
      <div>
        <b>Install the app on this phone</b>
        <small>Open your accounts from the home screen, full screen, even with a weak connection.</small>
        <InstallButton />
      </div>
      <button className="adm-iconbtn" aria-label="Not now" onClick={() => { try { localStorage.setItem("sio-install-dismissed", "1"); } catch {} setHidden(true); }}><X size={18} aria-hidden /></button>
    </section>
  );
}

export function InstallButton() {
  const [, tick] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);

  if (standalone()) return null;
  if (deferred)
    return (
      <button className="adm-btn sm" onClick={async () => { await deferred!.prompt(); deferred = null; tick((n) => n + 1); }}>
        <Smartphone size={16} aria-hidden /> Install app on this phone
      </button>
    );
  return (
    <>
      <button className="adm-btn sm ghost" onClick={() => setHelp(!help)}><Smartphone size={16} aria-hidden /> Install app on this phone</button>
      {help && (
        <p className="adm-hint adm-install-help">
          {ios()
            ? <>In <b>Safari</b>, tap the <b>Share</b> button, then <b>Add to Home Screen</b>, then <b>Add</b>.</>
            : <>In <b>Chrome</b>, tap the <b>⋮</b> menu next to the address bar, then <b>Add to Home screen</b> and choose <b>Install</b>. If you just updated the app, close this tab, open studioinandout.com/admin again and try once more.</>}
        </p>
      )}
    </>
  );
}
