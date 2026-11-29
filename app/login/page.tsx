"use client";

import { FormEvent, useState } from "react";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const response = await fetch(mode === "register" ? "/api/auth/register" : "/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || (mode === "register" ? "Registration failed." : "Sign in failed."));
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.assign(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setLoading(false); }
  }

  return (
    <main className="login-screen">
      <section className="login-card">
        <div className="login-mark">⚗</div>
        <p className="login-eyebrow">LABORATORY WORKSPACE</p>
        <h1>{mode === "register" ? "Create your account" : "Welcome to BioLab AI"}</h1>
        <p className="login-description">{mode === "register" ? "Create a personal workspace for your experiments and research." : "Sign in to access your personal experiments, analysis, and reports."}</p>
        <form onSubmit={submit} className="login-form">
          {mode === "register" && <label>Full name<input autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" required minLength={2} maxLength={80} /></label>}
          <label>Email<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"} required minLength={mode === "register" ? 8 : 1} /></label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit" disabled={loading}>{loading ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
        </form>
        <p className="login-footnote">{mode === "register" ? "Already have an account?" : "New to BioLab AI?"} <button type="button" className="auth-switch" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "Sign in" : "Create an account"}</button></p>
        <p className="login-footnote">Your research data is private to your account.</p>
      </section>
    </main>
  );
}
