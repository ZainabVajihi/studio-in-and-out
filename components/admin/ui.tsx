"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";

/** A small (i) button: tap (phone) or hover/focus (laptop) to read a short explanation. */
export function Tip({ children, label = "More information" }: { children: React.ReactNode; label?: string }) {
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const show = () => {
    const r = ref.current!.getBoundingClientRect();
    const w = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    const up = r.bottom > window.innerHeight - 160;
    setPos({ top: up ? r.top - 8 : r.bottom + 8, left, up });
  };
  useEffect(() => {
    if (!pos) return;
    const close = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setPos(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setPos(null); };
    const gone = () => setPos(null);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", gone, { passive: true });
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); window.removeEventListener("scroll", gone); };
  }, [pos]);
  return (
    <span className="adm-tip" ref={ref} onMouseEnter={(e) => { if (e.nativeEvent instanceof MouseEvent && matchMedia("(hover: hover)").matches) show(); }} onMouseLeave={() => { if (matchMedia("(hover: hover)").matches) setPos(null); }}>
      <button type="button" aria-label={label} aria-expanded={!!pos} aria-describedby={pos ? id : undefined}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (pos) setPos(null); else show(); }}>
        <Info size={15} strokeWidth={2} aria-hidden />
      </button>
      {pos && (
        <span role="tooltip" id={id} className={"adm-tip-pop" + (pos.up ? " up" : "")} style={{ top: pos.top, left: pos.left }}>{children}</span>
      )}
    </span>
  );
}

/** A panel that slides up from the bottom on phones (a centred dialog on a laptop). */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button, a, input, select")?.focus();
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  // drawn at the end of the page, above the navigation bars
  return createPortal(
    <div className="adm-sheet-bg" onClick={onClose}>
      <div className="adm-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="adm-sheet-grip" aria-hidden />
        <div className="adm-sheet-head">
          <h2>{title}</h2>
          <button className="adm-iconbtn" aria-label="Close" onClick={onClose}><X size={20} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Label with an optional tip. */
export function Label({ htmlFor, children, tip, optional }: { htmlFor: string; children: React.ReactNode; tip?: React.ReactNode; optional?: boolean }) {
  return (
    <div className="adm-label">
      <label htmlFor={htmlFor}>{children}{optional && <span> (optional)</span>}</label>
      {tip && <Tip>{tip}</Tip>}
    </div>
  );
}

/** An input or select with an icon on the left. */
export function Field({ icon: Icon, children, prefix }: { icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>; children: React.ReactNode; prefix?: string }) {
  return (
    <div className={"adm-field" + (prefix ? " has-prefix" : "")}>
      <span className="adm-field-icon"><Icon size={18} aria-hidden /></span>
      {prefix && <span className="adm-field-prefix">{prefix}</span>}
      {children}
    </div>
  );
}

// ---------- amounts in words, Indian style (lakh, crore) ----------
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function two(n: number) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
function three(n: number) { return (n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") + (n % 100 ? two(n % 100) : ""); }
export function inWords(paise: number): string {
  if (!(paise > 0)) return "";
  let r = Math.floor(paise / 100);
  const p = paise % 100;
  const parts: string[] = [];
  const crore = Math.floor(r / 1e7); r %= 1e7;
  const lakh = Math.floor(r / 1e5); r %= 1e5;
  const thousand = Math.floor(r / 1000); r %= 1000;
  if (crore) parts.push((crore > 99 ? inWords(crore * 100).replace(/ rupees.*$/i, "") : two(crore)) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (thousand) parts.push(two(thousand) + " Thousand");
  if (r) parts.push(three(r));
  const rupees = parts.join(" ");
  return (rupees ? rupees + " rupees" : "") + (p ? (rupees ? " and " : "") + two(p) + " paise" : "") + " only";
}

export function initials(name: string) {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}
