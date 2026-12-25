"use client";

import { useState, type FormEvent } from "react";
import styles from "./login.module.css";

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "", name: "", storeName: "", phone: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState(false);
  const [done, setDone] = useState(false);
  const [show, setShow] = useState(false);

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

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  return (
    <main className={styles.screen}>
      <form className={styles.card} onSubmit={(e) => void login(e)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Logo" className={styles.logo} />
        <h1 className={styles.title}>{signup ? "Create your account" : "Welcome back"}</h1>
        <p className={styles.subtitle}>{signup ? "Start managing your inventory" : "Sign in to your inventory"}</p>

        {done && <div className={styles.success}>Account created. You can use it after the admin approves it.</div>}

        {signup && (
          <>
            <label className={styles.field}>Your name<input required maxLength={80} autoComplete="name" value={form.name} onChange={set("name")} /></label>
            <label className={styles.field}>Store name<input maxLength={120} autoComplete="organization" value={form.storeName} onChange={set("storeName")} /></label>
            <label className={styles.field}>Phone<input type="tel" maxLength={20} autoComplete="tel" value={form.phone} onChange={set("phone")} /></label>
          </>
        )}

        <label className={styles.field}>Email<input type="email" required autoFocus autoComplete="username" placeholder="you@example.com" value={form.email} onChange={set("email")} /></label>

        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <div className={styles.password}>
            <input id="password" type={show ? "text" : "password"} required autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} placeholder={signup ? "At least 8 characters" : "Your password"} value={form.password} onChange={set("password")} />
            <button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
          </div>
        </div>

        {error && <div className={styles.error} role="alert">{error}</div>}

        <button className={styles.submit} disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>

        <p className={styles.switch}>
          {signup ? "Already have an account?" : "New here?"}{" "}
          <button type="button" onClick={() => { setSignup(!signup); setError(""); setDone(false); }}>{signup ? "Sign in" : "Create account"}</button>
        </p>
      </form>
    </main>
  );
}