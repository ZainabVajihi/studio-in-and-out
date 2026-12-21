"use client";
import { useState } from "react";
import { sb, friendlyError } from "@/lib/admin/data";

// Two ways in: email + password, or a 6-digit code sent to the email.
export function Login() {
  const [how, setHow] = useState<"password" | "code">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function run(fn: () => Promise<{ error: unknown }>) {
    setBusy(true);
    setMsg("");
    try {
      const { error } = await fn();
      if (error) throw error;
      return true;
    } catch (e) {
      const m = friendlyError(e);
      setMsg(
        /Invalid login credentials/i.test(m) ? "Email or password is wrong." :
        /Signups not allowed|not found|User not found/i.test(m) ? "This email isn't set up as an admin." :
        /rate limit|security purposes/i.test(m) ? "Too many tries. Please wait a few minutes and try again." :
        /expired|invalid/i.test(m) && how === "code" ? "That code is wrong or has expired. Ask for a new one." : m,
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  const clean = () => email.trim().toLowerCase();

  return (
    <div className="adm-login">
      <img src="/assets/logo.png" alt="Studio In & Out" width={180} height={80} />
      <h1>Admin</h1>
      <div className="adm-seg" role="tablist">
        <button role="tab" aria-selected={how === "password"} className={how === "password" ? "on" : ""} onClick={() => { setHow("password"); setMsg(""); }}>Password</button>
        <button role="tab" aria-selected={how === "code"} className={how === "code" ? "on" : ""} onClick={() => { setHow("code"); setMsg(""); }}>Email me a code</button>
      </div>

      {how === "password" ? (
        <form onSubmit={(e) => { e.preventDefault(); run(() => sb!.auth.signInWithPassword({ email: clean(), password })); }}>
          <label htmlFor="em">Email</label>
          <input id="em" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="pw">Password</label>
          <input id="pw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="adm-btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="adm-hint">Forgot your password? Use <b>Email me a code</b>, then set a new one in Settings.</p>
        </form>
      ) : !sent ? (
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => sb!.auth.signInWithOtp({ email: clean(), options: { shouldCreateUser: false } }))) setSent(true);
        }}>
          <label htmlFor="em2">Email</label>
          <input id="em2" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="adm-btn" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); run(() => sb!.auth.verifyOtp({ email: clean(), token: code.trim(), type: "email" })); }}>
          <p className="adm-hint">We sent a code to <b>{clean()}</b>. It can take a minute to arrive; check spam too.</p>
          <label htmlFor="otp">Code</label>
          <input id="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" required value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="adm-btn" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
          <button type="button" className="adm-link" onClick={() => { setSent(false); setCode(""); setMsg(""); }}>Use a different email or resend</button>
        </form>
      )}
      <p className="adm-err" role="alert">{msg}</p>
    </div>
  );
}
