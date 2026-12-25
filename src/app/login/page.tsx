"use client";

import { useState, type FormEvent } from "react";

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "", name: "", storeName: "", phone: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState(false);
  const [done, setDone] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, mode: signup ? "signup" : "login" }) });
      if (response.ok && !signup) return window.location.assign("/");
      if (response.ok) { setDone(true); setSignup(false); setBusy(false); return; }
      setError((await response.json()).error);
    } catch {
      setError("Network problem. Try again.");
    }
    setBusy(false);
  }

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={(e) => void login(e)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="brand-logo" />
        <h1>{signup ? "Create account" : "Sign in"}</h1>
        {done && <div className="notice notice-ok">Account created. You can use it after the admin approves it.</div>}
        {signup && (
          <>
            <label className="fld"><span>Your name</span><input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="fld"><span>Store name</span><input maxLength={120} value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} /></label>
            <label className="fld"><span>Phone</span><input type="tel" maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          </>
        )}
        <label className="fld"><span>Email</span><input type="email" required autoFocus autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="fld"><span>Password</span><input type="password" required autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-primary" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>
        <button type="button" className="button button-secondary" onClick={() => { setSignup(!signup); setError(""); setDone(false); }}>{signup ? "I already have an account" : "Create account"}</button>
      </form>
    </main>
  );
}