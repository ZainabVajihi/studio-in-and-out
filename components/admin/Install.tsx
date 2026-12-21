"use client";
import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";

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

/** Registers the offline helper for /admin. */
export function useServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin" }).catch(() => {});
  }, []);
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
            : <>Open this page in <b>Chrome</b>, tap the <b>⋮</b> menu, then <b>Install app</b> (or <b>Add to Home screen</b>).</>}
        </p>
      )}
    </>
  );
}
