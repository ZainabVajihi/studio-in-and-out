/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Media, Project, Walkthrough } from "@/lib/types";
import sizes from "@/lib/image-sizes.json";

// each photo's true shape (width / height), so it can be shown whole, never cropped
const SIZES: Record<string, number[]> = sizes;
function ratio(m: Media): number | undefined {
  const s = SIZES[m.type === "video" ? m.poster ?? "" : m.src];
  return s ? s[0] / s[1] : undefined;
}

function Fig({ m, cls }: { m: Media; cls: string }) {
  const r = ratio(m) ?? (m.type === "video" ? 16 / 9 : undefined);
  return (
    <figure className={`${cls} rv`.trim()} style={r ? ({ "--ar": r.toFixed(4) } as CSSProperties) : undefined}>
      {m.type === "video" ? (
        <video src={m.src} poster={m.poster} autoPlay muted loop playsInline preload="auto" aria-label={m.alt} />
      ) : (
        <img src={m.src} alt={m.alt} loading="lazy" />
      )}
      {m.badge && <span className="img-badge">{m.badge}</span>}
    </figure>
  );
}

/**
 * Text on the left and one photo on the right at the same height, then the
 * remaining photos in rows of equal height, each at its true shape (nothing is
 * cropped). Photos marked display "full" (plans, panoramas) sit between the
 * rows across the whole width. Tapping any photo opens it full screen.
 */
export function ProjectArticle({ p, linkTitle }: { p: Project; linkTitle?: boolean }) {
  const rest = [...p.media];
  const lead = rest.shift();
  const hasNote = p.concept_note.length > 0;
  const fill = hasNote ? undefined : rest.shift();

  // split the remaining photos into grids, broken by full-width items
  const blocks: ({ kind: "grid"; items: Media[] } | { kind: "full"; item: Media })[] = [];
  for (const m of rest) {
    if (m.display === "full") blocks.push({ kind: "full", item: m });
    else {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "grid") last.items.push(m);
      else blocks.push({ kind: "grid", items: [m] });
    }
  }

  return (
    <article className="proj" id={p.slug} aria-labelledby={`${p.slug}-h`}>
      <div className="proj-text">
        <div>
          <span className="no">
            {p.number} / {p.kind}
          </span>
          <h3 id={`${p.slug}-h`}>{linkTitle ? <Link href={`/projects/${p.slug}`}>{p.name}</Link> : p.name}</h3>
          <dl className="facts">
            {p.facts.map((f) => (
              <FactRow key={f.label} label={f.label} value={f.value} />
            ))}
          </dl>
          <div className="note">
            {hasNote ? (
              p.concept_note.map((t, i) => (t.startsWith("## ") ? <h4 key={i}>{t.slice(3)}</h4> : <p key={i}>{t}</p>))
            ) : (
              <p className="muted">Concept note coming soon.</p>
            )}
          </div>
          {p.documents?.map((d) => (
            <a key={d.href} className="doc-link" href={d.href} target="_blank" rel="noopener">
              {d.label}
            </a>
          ))}
        </div>
        {fill && <Fig m={fill} cls="fill" />}
      </div>
      {lead && <Fig m={lead} cls="lead" />}
      {blocks.map((b, bi) => {
        if (b.kind === "full") {
          const m = b.item;
          return (
            <figure className="full-fig rv" key={m.src}>
              {m.type === "video" ? (
                <video src={m.src} poster={m.poster} autoPlay muted loop playsInline aria-label={m.alt} />
              ) : (
                <img src={m.src} alt={m.alt} loading="lazy" />
              )}
              {m.caption && <figcaption>{m.caption}</figcaption>}
            </figure>
          );
        }
        // rows of equal height; each photo takes the width its own shape needs
        return (
          <div className="gallery" key={`g${bi}`}>
            {b.items.map((m) => (
              <Fig key={m.src} m={m} cls="" />
            ))}
          </div>
        );
      })}
    </article>
  );
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

export function Walkthroughs({ items, linkBase = "#" }: { items: Walkthrough[]; linkBase?: string }) {
  if (!items.length) return null;
  return (
    <section className="film" aria-labelledby="film-h">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2 className="sec-title" id="film-h">
              Walkthroughs
            </h2>
            <p style={{ marginTop: 14 }}>
              {items.length === 1 ? "Step inside the finished home. A short film shot on site." : `Step inside ${items.length === 2 ? "two" : items.length} finished homes. Short films shot on site.`}
            </p>
          </div>
          <a className="pill" href="https://www.instagram.com/studio.inandout/" target="_blank" rel="noopener">
            <i></i>More films on Instagram
          </a>
        </div>
        <div className="films">
          {items.map((w) => (
            <article className="walk rv" key={w.video}>
              <div className="reel">
                <video src={w.video} poster={w.poster} autoPlay muted loop playsInline aria-label={w.alt} />
                <span className="badge">
                  <i></i>
                  {w.badge}
                </span>
              </div>
              <div className="meta">
                <small>Film / Residence</small>
                <h3>{w.title}</h3>
                <p>{w.text}</p>
                {linkBase && <a href={linkBase === "#" ? `#${w.project_slug}` : `${linkBase}${w.project_slug}`}>See the project</a>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
