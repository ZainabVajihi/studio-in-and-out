import type { Metadata, Viewport } from "next";
import { Header } from "@/components/Header";
import { Footer, WhatsAppButton } from "@/components/Footer";
import { Effects } from "@/components/Effects";
import { SiteChrome } from "@/components/SiteChrome";
import { Lightbox } from "@/components/Lightbox";
import { getSite } from "@/lib/content";
// Brand fonts, served from this site (no request to Google)
import "@fontsource/poppins/latin-300.css";
import "@fontsource/poppins/latin-300-italic.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-400-italic.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/playfair-display/latin-600-italic.css";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://studioinandout.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Studio In & Out | Architects & Interior Designers in Mumbai", template: "%s | Studio In & Out, Mumbai" },
  description:
    "Studio In & Out is an architecture, interior design and space planning studio in Mumbai, led by Ar. Sakina Kachwala and Abdeali Kachwala. 60,000+ sq. ft. of homes and spaces designed and delivered.",
  applicationName: "Studio In & Out",
  keywords: ["interior designer Mumbai", "architect Mumbai", "interior design studio", "space planning", "home interiors Mumbai", "Studio In & Out"],
  alternates: { canonical: "/" },
  icons: { icon: "/assets/logo.png", apple: "/assets/logo.png" },
  openGraph: {
    title: "Studio In & Out | Architects & Interior Designers in Mumbai",
    description: "A perspective beyond aesthetics. Architecture, interior design and space planning in Mumbai.",
    url: "/",
    siteName: "Studio In & Out",
    locale: "en_IN",
    images: [{ url: "/assets/hero2.jpg", alt: "A bedroom by Studio In & Out with a forest mural and a view over Mumbai" }],
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  // Paste the code from Google Search Console's "HTML tag" option into NEXT_PUBLIC_GOOGLE_VERIFICATION
  verification: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION } : undefined,
};

function studioSchema(site: Awaited<ReturnType<typeof getSite>>) {
  const s = site.studio;
  const address = s.address_lines.join(" ").replace(/\s+/g, " ").trim();
  return {
    "@context": "https://schema.org",
    "@type": ["HomeAndConstructionBusiness", "ProfessionalService"],
    "@id": `${SITE_URL}/#studio`,
    name: s.name,
    description: "Architecture, interior design and space planning studio in Mumbai.",
    url: SITE_URL,
    logo: `${SITE_URL}/assets/logo.png`,
    image: `${SITE_URL}/assets/hero2.jpg`,
    email: s.email,
    telephone: s.phones.map((p) => p.number.replace(/\s/g, "")),
    address: {
      "@type": "PostalAddress",
      streetAddress: address.replace(/,?\s*Mumbai\s*\d{6}$/, ""),
      addressLocality: "Mumbai",
      addressRegion: "Maharashtra",
      postalCode: (address.match(/\d{6}/) ?? [""])[0],
      addressCountry: "IN",
    },
    areaServed: "India",
    founder: site.founders.people.map((p) => ({ "@type": "Person", name: p.name, jobTitle: p.role })),
    sameAs: [s.instagram],
    knowsAbout: ["Architecture", "Interior design", "Space planning"],
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#F3F3F0" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await getSite();
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* marks that scripts run, so the reveal styles only apply when they can finish */}
        <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.classList.add("js")' }} />
        {/* tells Google who the studio is, where it is and how to reach it */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(studioSchema(site)) }} />
      </head>
      <body>
        <SiteChrome>
          <div className="guides" aria-hidden="true">
            <span></span>
            <span></span>
            <span></span>
            <span></span>
          </div>
          <Header />
        </SiteChrome>
        {children}
        <SiteChrome>
          <Footer site={site} />
          <WhatsAppButton number={site.studio.whatsapp} />
          <Effects />
          <Lightbox />
        </SiteChrome>
      </body>
    </html>
  );
}
