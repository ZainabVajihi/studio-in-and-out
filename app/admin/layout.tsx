import type { Metadata, Viewport } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: { absolute: "In & Out Admin" },
  description: "Studio In & Out accounts",
  robots: { index: false, follow: false },
  manifest: "/admin/manifest.webmanifest",
  icons: { icon: "/admin/icon-192.png", apple: "/admin/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "In & Out", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
