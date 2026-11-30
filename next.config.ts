import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
