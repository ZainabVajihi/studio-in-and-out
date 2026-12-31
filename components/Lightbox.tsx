"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from "react";

type Item = { src: string; alt: string };

/**
 * Tap or click any project photo to see it full screen. Arrows, swipe or the
 * keyboard move through that project's photos; Esc, the cross or a tap
 * outside the photo closes it.
 */
export function Lightbox() {
  const [items, setItems] = useState<Item[]>([]);
  const [i, setI] = useState(-1);
  const open = i >= 0;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // mark project photos as enlargeable and listen for taps on them
  useEffect(() => {
    const mark = () =>
      document.querySelectorAll<HTMLImageElement>(".proj figure img").forEach((img) => {
        const fig = img.closest("figure");
        // photos added later (not in the build's size list) get their shape once loaded
        if (fig && !fig.style.getPropertyValue("--ar")) {
          const setAr = () => img.naturalWidth && fig.style.setProperty("--ar", (img.naturalWidth / img.naturalHeight).toFixed(4));
          if (img.complete) setAr(); else img.addEventListener("load", setAr, { once: true });
        }
        if (fig && !fig.classList.contains("zoomable")) {
          fig.classList.add("zoomable");
          img.setAttribute("tabindex", "0");
          img.setAttribute("role", "button");
          img.setAttribute("aria-label", `Enlarge photo${img.alt ? ": " + img.alt : ""}`);
        }
      });
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(document.body, { childList: true, subtree: true });

    const start = (img: HTMLImageElement) => {
      const art = img.closest(".proj") ?? document;
      const imgs = [...art.querySelectorAll<HTMLImageElement>("figure img")];
      setItems(imgs.map((x) => ({ src: x.currentSrc || x.src, alt: x.alt })));
      setI(Math.max(0, imgs.indexOf(img)));
      opener.current = img;
    };
    const onClick = (e: MouseEvent) => {
      const img = (e.target as HTMLElement).closest?.(".proj figure img") as HTMLImageElement | null;
      if (img) { e.preventDefault(); start(img); }
    };
    const onKey = (e: KeyboardEvent) => {
      const img = (e.target as HTMLElement).closest?.(".proj figure img") as HTMLImageElement | null;
      if (img && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); start(img); }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { mo.disconnect(); document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, []);

  const close = useCallback(() => { setI(-1); opener.current?.focus({ preventScroll: true }); }, []);
  const go = useCallback((d: number) => setI((k) => (k < 0 ? k : (k + d + items.length) % items.length)), [items.length]);

  // keyboard, no page scrolling behind, focus on the viewer
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus({ preventScroll: true });
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, close, go]);

  // load the next and previous photos early so moving through them is instant
  useEffect(() => {
    if (!open || items.length < 2) return;
    [1, -1].forEach((d) => { const im = new Image(); im.src = items[(i + d + items.length) % items.length].src; });
  }, [open, i, items]);

  if (!open || !items[i]) return null;
  const many = items.length > 1;
  const it = items[i];

  return (
    <div
      className="lb"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("lb-stage")) close(); }}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => {
        const t = touch.current; touch.current = null;
        if (!t || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && many) go(dx < 0 ? 1 : -1);
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) close();
      }}
    >
      <div className="lb-top">
        <span className="lb-count" aria-live="polite">{many ? `${i + 1} / ${items.length}` : ""}</span>
        <button ref={closeBtn} className="lb-btn" onClick={close} aria-label="Close">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="lb-stage">
        <img key={it.src} src={it.src} alt={it.alt} className="lb-img" />
      </div>
      {it.alt && <p className="lb-cap">{it.alt}</p>}
      {many && (
        <>
          <button className="lb-btn lb-prev" onClick={() => go(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button className="lb-btn lb-next" onClick={() => go(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </>
      )}
    </div>
  );
}
