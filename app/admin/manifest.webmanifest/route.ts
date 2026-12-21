// The installed app: opens /admin full screen with the studio logo.
export const dynamic = "force-static";

export function GET() {
  return new Response(
    JSON.stringify({
      name: "In & Out Admin",
      short_name: "In & Out",
      description: "Studio In & Out accounts",
      id: "/admin",
      start_url: "/admin",
      scope: "/admin",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#ffffff",
      icons: [
        { src: "/admin/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/admin/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/admin/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
