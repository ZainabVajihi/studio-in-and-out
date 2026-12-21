import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The admin app's notification helper lives at /admin/sw.js. Browsers only let it look after
  // /admin/ (with a slash) unless the site says otherwise; the app itself is at /admin, so allow that.
  async headers() {
    return [
      {
        source: "/admin/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/admin" },
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
    ];
  },
  // Old static-site addresses keep working after the switch.
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/projects.html", destination: "/projects", permanent: true },
      // send visitors and Google from the old vercel.app address to the real domain
      {
        source: "/:path*",
        has: [{ type: "host", value: "studioinandout.vercel.app" }],
        destination: "https://studioinandout.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
