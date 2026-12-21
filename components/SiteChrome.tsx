"use client";
import { usePathname } from "next/navigation";

/** The website's header, footer and buttons are not shown inside the /admin app. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return path?.startsWith("/admin") ? null : <>{children}</>;
}
