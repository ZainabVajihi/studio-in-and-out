import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProject, getProjects, getSite } from "@/lib/content";
import { ProjectArticle, Walkthroughs } from "@/components/Project";

export const revalidate = 300;

export async function generateStaticParams() {
  return (await getProjects()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProject((await params).slug);
  if (!p) return {};
  const cover = p.media.find((m) => m.type === "image");
  const first = p.concept_note.find((t) => !t.startsWith("## "));
  const scope = p.kind === "Architecture" ? "Architecture" : "Interior design";
  const description = first
    ? first.length > 155 ? first.slice(0, first.lastIndexOf(" ", 152)) + "…" : first
    : `${p.name}: ${scope.toLowerCase()} by Studio In & Out, architects and interior designers in Mumbai.`;
  return {
    title: `${p.name}, ${scope}`,
    description,
    alternates: { canonical: `/projects/${p.slug}` },
    openGraph: { title: `${p.name} | Studio In & Out`, url: `/projects/${p.slug}`, type: "article", images: cover ? [{ url: cover.src, alt: cover.alt }] : undefined },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [site, projects] = await Promise.all([getSite(), getProjects()]);
  const i = projects.findIndex((p) => p.slug === slug);
  if (i < 0) notFound();
  const p = projects[i];
  const next = projects[(i + 1) % projects.length];
  const films = site.walkthroughs.filter((w) => w.project_slug === slug);

  const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://studioinandout.com";
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: p.name,
      description: p.concept_note.filter((t) => !t.startsWith("## ")).join(" ") || undefined,
      url: `${SITE_URL}/projects/${p.slug}`,
      image: p.media.filter((m) => m.type === "image").map((m) => `${SITE_URL}${m.src}`),
      creator: { "@id": `${SITE_URL}/#studio` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Projects", item: `${SITE_URL}/projects` },
        { "@type": "ListItem", position: 3, name: p.name, item: `${SITE_URL}/projects/${p.slug}` },
      ],
    },
  ];

  return (
    <main id="top" className="p-projects p-single">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <header className="page-head wrap">
        <p style={{ marginTop: 0 }}>
          <Link href="/projects">All projects</Link>
        </p>
      </header>
      <section className="work wrap" aria-label={p.name}>
        <ProjectArticle p={p} />
      </section>
      <Walkthroughs items={films} linkBase="" />
      {next && next.slug !== slug && (
        <section className="wrap next-proj">
          <Link href={`/projects/${next.slug}`}>
            <small>Next project</small>
            <span>{next.name}</span>
          </Link>
        </section>
      )}
    </main>
  );
}
