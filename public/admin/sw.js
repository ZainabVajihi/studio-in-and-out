// Offline helper for /admin only. The app's pages and code are cached so the
// installed app opens without internet; account data is never cached here
// (the app keeps its own copy of the last loaded data on the phone).
const CACHE = "sio-admin-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // database requests go straight to the network

  // the admin page: fresh when online, the saved copy when offline
  if (req.mode === "navigate" && url.pathname.startsWith("/admin")) {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/admin", copy)); return res; })
        .catch(() => caches.match("/admin")),
    );
    return;
  }
  // app code, fonts, icons and the logo never change at the same address: keep them
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/admin/") || url.pathname === "/assets/logo.png") {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })),
    );
  }
});

// Reminder notifications
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Reminder", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Reminder", {
    body: d.body || "",
    tag: d.tag,
    icon: "/admin/icon-192.png",
    badge: "/admin/icon-192.png",
    data: { url: d.url || "/admin" },
    requireInteraction: true,
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/admin";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).pathname.startsWith("/admin"));
    if (open) { open.focus(); return open.navigate(url); }
    return self.clients.openWindow(url);
  }));
});
