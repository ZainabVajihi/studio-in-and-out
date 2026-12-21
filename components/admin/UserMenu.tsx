"use client";
import { useRef, useState } from "react";
import { Camera, KeyRound, LogOut, ShieldCheck, Trash2, UserRound, ChevronRight, Settings, Store, ChartPie } from "lucide-react";
import { type Admin, sb, saveProfile, friendlyError } from "@/lib/admin/data";
import { Sheet, initials } from "./ui";
import { InstallButton } from "./Install";
import { PushSwitch } from "./Reminders";

export function Avatar({ name, url, size = 36 }: { name: string; url?: string; size?: number }) {
  return url ? (
    <img className="adm-av" src={url} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="adm-av" aria-hidden style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials(name)}</span>
  );
}

type Props = {
  me: Admin;
  avatar?: string;
  open: boolean;
  onClose: () => void;
  flash: (m: string) => void;
  signOut: () => void;
  go: (tab: "settings" | "vendors" | "summary") => void;
};

export function UserMenu({ me, avatar, open, onClose, flash, signOut, go }: Props) {
  const [view, setView] = useState<"menu" | "profile" | "password">("menu");
  const close = () => { setView("menu"); onClose(); };
  return (
    <Sheet open={open} onClose={close} title={view === "profile" ? "Your profile" : view === "password" ? "Change password" : "Account"}>
      {view === "menu" && (
        <>
          <div className="adm-usercard">
            <Avatar name={me.name} url={avatar} size={56} />
            <div>
              <b>{me.name}</b>
              <small>{me.email}</small>
              <span className={"adm-tag " + (me.role === "owner" ? "dark" : "")}><ShieldCheck size={12} aria-hidden /> {me.role === "owner" ? "Owner" : "Staff"}</span>
            </div>
          </div>
          <ul className="adm-menu">
            <li><button onClick={() => setView("profile")}><UserRound size={20} aria-hidden /><span>Profile and photo</span><ChevronRight size={18} aria-hidden /></button></li>
            <li><button onClick={() => setView("password")}><KeyRound size={20} aria-hidden /><span>Change password</span><ChevronRight size={18} aria-hidden /></button></li>
            <li><button onClick={() => { close(); go("summary"); }}><ChartPie size={20} aria-hidden /><span>Site summary</span><ChevronRight size={18} aria-hidden /></button></li>
            <li><button onClick={() => { close(); go("vendors"); }}><Store size={20} aria-hidden /><span>Vendors report</span><ChevronRight size={18} aria-hidden /></button></li>
            <li><button onClick={() => { close(); go("settings"); }}><Settings size={20} aria-hidden /><span>Settings</span><ChevronRight size={18} aria-hidden /></button></li>
          </ul>
          <PushSwitch flash={flash} />
          <div className="adm-menu-foot">
            <InstallButton />
            <button className="adm-btn ghost danger-text" onClick={() => { close(); signOut(); }}><LogOut size={18} aria-hidden /> Sign out</button>
          </div>
        </>
      )}
      {view === "profile" && <Profile me={me} avatar={avatar} flash={flash} done={() => setView("menu")} />}
      {view === "password" && <Password flash={flash} done={() => setView("menu")} />}
    </Sheet>
  );
}

function Profile({ me, avatar, flash, done }: { me: Admin; avatar?: string; flash: (m: string) => void; done: () => void }) {
  const [name, setName] = useState(me.name);
  const [photo, setPhoto] = useState<File | null | "remove">(null);
  const [preview, setPreview] = useState<string | undefined>(avatar);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);

  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setMsg("");
      try { await saveProfile(me, name, photo); flash("Profile saved"); done(); }
      catch (err) { setMsg(friendlyError(err)); }
      finally { setBusy(false); }
    }}>
      <div className="adm-photo">
        <Avatar name={name || me.name} url={preview} size={96} />
        <div className="adm-photo-btns">
          <button type="button" className="adm-btn sm" onClick={() => file.current?.click()}><Camera size={16} aria-hidden /> {preview ? "Change photo" : "Add photo"}</button>
          {preview && <button type="button" className="adm-btn sm ghost" onClick={() => { setPhoto("remove"); setPreview(undefined); }}><Trash2 size={16} aria-hidden /> Remove</button>}
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 15 * 1024 * 1024) { setMsg("That photo is too large. Pick one under 15 MB."); return; }
          setPhoto(f); setPreview(URL.createObjectURL(f));
        }} />
      </div>
      <p className="adm-hint">Your photo shows next to the entries you add, so it's easy to see who entered what.</p>
      <label htmlFor="pname">Name</label>
      <input id="pname" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="adm-actions">
        <button type="button" className="adm-btn ghost" onClick={done}>Back</button>
        <button className="adm-btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
      <p className="adm-err" role="alert">{msg}</p>
    </form>
  );
}

function Password({ flash, done }: { flash: (m: string) => void; done: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (pw.length < 8) { setMsg("Use at least 8 characters."); return; }
      if (pw !== pw2) { setMsg("The two passwords don't match."); return; }
      setBusy(true); setMsg("");
      const { error } = await sb!.auth.updateUser({ password: pw });
      setBusy(false);
      if (error) setMsg(friendlyError(error)); else { flash("Password changed"); done(); }
    }}>
      <label htmlFor="npw">New password</label>
      <input id="npw" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />
      <label htmlFor="npw2">Type it again</label>
      <input id="npw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      <p className="adm-hint">At least 8 characters. You'll stay signed in on this phone.</p>
      <div className="adm-actions">
        <button type="button" className="adm-btn ghost" onClick={done}>Back</button>
        <button className="adm-btn" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
      </div>
      <p className="adm-err" role="alert">{msg}</p>
    </form>
  );
}
