import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";

// Called every minute by the database's scheduler. The secret it sends is checked by the
// database itself (push_due), which then hands back the notifications that are due.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Job = { endpoint: string; p256dh: string; auth: string; title: string; type: string | null; due_at: string; id: string; site: string | null };

export async function POST(req: Request) {
  const secret = req.headers.get("x-cron-secret");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!secret || !url || !key) return Response.json({ ok: false }, { status: 401 });

  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("push_due", { secret });
  if (error) return Response.json({ ok: false }, { status: 401 });

  const { vapid_public, vapid_private, contact, jobs } = data as { vapid_public: string; vapid_private: string; contact: string; jobs: Job[] };
  webpush.setVapidDetails(contact, vapid_public, vapid_private);

  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    jobs.map(async (j) => {
      const when = new Date(j.due_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
      const payload = JSON.stringify({
        title: `${j.type ?? "Reminder"}: ${j.title}`,
        body: [when, j.site].filter(Boolean).join(" · "),
        tag: `reminder-${j.id}`,
        url: `/admin?reminder=${j.id}`,
      });
      try {
        await webpush.sendNotification({ endpoint: j.endpoint, keys: { p256dh: j.p256dh, auth: j.auth } }, payload, { TTL: 60 * 60 * 12, urgency: "high" });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(j.endpoint); // phone uninstalled or turned notifications off
      }
    }),
  );
  if (gone.length) await db.rpc("push_forget", { secret, gone });
  return Response.json({ ok: true, sent, removed: gone.length });
}
