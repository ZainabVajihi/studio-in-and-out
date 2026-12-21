"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Logged-in session is kept on the phone, so the installed app opens straight in.
export const sb: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "sio-admin" } }) : null;

export type Role = "owner" | "staff";
export type Admin = { email: string; name: string; role: Role; active: boolean; avatar_path?: string | null };
export type Site = { id: number; name: string; archived: boolean };
export type Party = { id: number; name: string; phone: string | null; trade: string | null };
export type Mode = { id: number; name: string; sort_order: number };
export type Settings = { green_limit: number; currency: string; fy_start_month: number };
export type Entry = {
  id: string;
  type: "pay" | "credit";
  site_id: number;
  party_id: number | null;
  mode: string | null;
  amount: number; // in paise, so totals never pick up rounding errors
  entry_date: string; // yyyy-mm-dd
  note: string | null;
  ref_no: string | null;
  created_by: string;
  created_at: string;
  updated_by: string | null;
  updated_at: string | null;
  deleted_by: string | null;
  deleted_at: string | null;
};
export type ReminderType = { id: number; name: string; icon: string; sort_order: number; archived: boolean };
export type Reminder = {
  id: string; type_id: number; title: string; site_id: number | null; due_at: string; remind_before: number;
  repeat: "none" | "daily" | "weekly" | "monthly"; assignees: string[]; notes: string | null;
  status: "open" | "done"; done_by: string | null; done_at: string | null;
  created_by: string; created_at: string; updated_by: string | null; deleted_at: string | null;
};
export type Data = { admins: Admin[]; sites: Site[]; parties: Party[]; modes: Mode[]; settings: Settings; entries: Entry[]; types: ReminderType[]; reminders: Reminder[] };

export const emptyData: Data = {
  admins: [],
  sites: [],
  parties: [],
  modes: [],
  settings: { green_limit: 100000, currency: "₹", fy_start_month: 4 },
  entries: [],
  types: [],
  reminders: [],
};

// Supabase returns at most 1000 rows per request, so read in pages.
async function all<T>(table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb!.from(table).select("*").order(order).range(from, from + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

export async function loadAll(): Promise<Data> {
  const [admins, sites, parties, modes, settingsRows, entries] = await Promise.all([
    all<Admin>("admins", "name"),
    all<Site>("sites", "name"),
    all<Party>("parties", "name"),
    all<Mode>("payment_modes", "sort_order"),
    all<{ green_limit: string; currency: string; fy_start_month: number }>("settings", "id"),
    all<Omit<Entry, "amount"> & { amount: string }>("entries", "entry_date"),
  ]);
  // reminders arrived later: an older database without them still opens the accounts
  const [types, reminders] = await Promise.all([
    all<ReminderType>("reminder_types", "sort_order").catch(() => [] as ReminderType[]),
    all<Reminder>("reminders", "due_at").catch(() => [] as Reminder[]),
  ]);
  const s = settingsRows[0];
  return {
    admins,
    sites,
    parties,
    modes,
    settings: s ? { green_limit: Number(s.green_limit), currency: s.currency, fy_start_month: s.fy_start_month } : emptyData.settings,
    entries: entries.map((e) => ({ ...e, amount: toPaise(e.amount) })),
    types,
    reminders: reminders.filter((r) => !r.deleted_at),
  };
}

// ---------- the last loaded data, so the app opens offline ----------
const SNAP = "sio-admin-snapshot";
export function saveSnapshot(d: Data) {
  try { localStorage.setItem(SNAP, JSON.stringify({ at: Date.now(), d })); } catch {}
}
export function readSnapshot(): { at: number; d: Data } | null {
  try { const v = localStorage.getItem(SNAP); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function clearSnapshot() {
  try { localStorage.removeItem(SNAP); } catch {}
}

// ---------- names: one spelling per site / contractor ----------
export const tidy = (s: string) => s.trim().replace(/\s+/g, " ");
export const nameKey = (s: string) => tidy(s).toLowerCase();

async function findOrAdd(table: "sites" | "parties", list: { id: number; name: string }[], name: string): Promise<number> {
  const hit = list.find((x) => nameKey(x.name) === nameKey(name));
  if (hit) return hit.id;
  const { data, error } = await sb!.from(table).insert({ name: tidy(name) }).select("id").single();
  if (!error) return data.id;
  if (error.code === "23505") {
    // someone else added the same name a moment ago
    const fresh = await all<{ id: number; name: string }>(table, "name");
    const again = fresh.find((x) => nameKey(x.name) === nameKey(name));
    if (again) return again.id;
  }
  throw error;
}
export const siteId = (d: Data, name: string) => findOrAdd("sites", d.sites, name);
export const partyId = (d: Data, name: string) => findOrAdd("parties", d.parties, name);

// ---------- money and dates ----------
export function toPaise(v: string | number): number {
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/,/g, ""));
  return Math.round(n * 100);
}
export const fromPaise = (p: number) => (p / 100).toFixed(2);

export function money(paise: number, cur = "₹"): string {
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100).toString();
  const ps = abs % 100;
  const last = rupees.slice(-3);
  let rest = rupees.slice(0, -3);
  if (rest) rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + ",";
  return (neg ? "−" : "") + cur + rest + last + (ps ? "." + String(ps).padStart(2, "0") : "");
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const fdate = (s: string) => s.split("-").reverse().join("/");

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fyOf(date: string, start: number): number {
  const [y, m] = date.split("-").map(Number);
  return start === 1 ? y : m >= start ? y : y - 1;
}
export const fyLabel = (y: number, start: number) => (start === 1 ? String(y) : `${y}-${String(y + 1).slice(2)}`);

export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "No internet connection. Nothing was saved; please try again.";
  if (/row-level security|permission denied/i.test(m)) return "You don't have permission to do that.";
  if (/duplicate key/i.test(m)) return "That name already exists.";
  return m;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- profile photos (private folder; links last a week) ----------
export async function avatarUrls(admins: Admin[]): Promise<Record<string, string>> {
  const paths = admins.map((a) => a.avatar_path).filter((p): p is string => !!p);
  if (!paths.length) return {};
  const { data } = await sb!.storage.from("avatars").createSignedUrls(paths, 60 * 60 * 24 * 7);
  const byPath = Object.fromEntries((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
  return Object.fromEntries(admins.filter((a) => a.avatar_path && byPath[a.avatar_path]).map((a) => [a.email, byPath[a.avatar_path!]]));
}

/** Shrinks a phone photo to a small square JPEG before uploading it. */
async function squareJpeg(file: File, size = 320): Promise<Blob> {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not read that photo."))), "image/jpeg", 0.85));
}

export async function saveProfile(me: Admin, name: string, photo: File | null | "remove") {
  let path = me.avatar_path ?? null;
  if (photo === "remove") path = null;
  else if (photo) {
    path = `${me.email}/${Date.now()}.jpg`;
    const { error } = await sb!.storage.from("avatars").upload(path, await squareJpeg(photo), { contentType: "image/jpeg" });
    if (error) throw error;
  }
  const { error } = await sb!.rpc("update_my_profile", { new_name: name, new_avatar: path });
  if (error) throw error;
  if (me.avatar_path && me.avatar_path !== path) await sb!.storage.from("avatars").remove([me.avatar_path]);
}

// ---------- phone notifications ----------
export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Asks this phone for permission and registers it to receive reminder notifications. */
export async function turnOnPush(): Promise<"on" | "denied" | "unsupported" | "not-ready"> {
  if (!pushSupported()) return "unsupported";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  const { data: key, error } = await sb!.rpc("push_public_key");
  if (error || !key) return "not-ready";
  const reg = await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin" });
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key as string) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { error: e2 } = await sb!.from("push_subscriptions").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200) });
  if (e2) throw e2;
  return "on";
}
export async function pushIsOn(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration("/admin");
  return !!(await reg?.pushManager.getSubscription());
}
export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration("/admin");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await sb!.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
}
