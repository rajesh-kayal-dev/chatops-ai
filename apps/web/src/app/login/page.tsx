"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";
import { Ribbon } from "../../components/workspace/visuals";
import { rememberAccount } from "../../lib/accounts";
import type { Account } from "../../components/workspace/types";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const data = await apiRequest<{ access_token: string; user?: Account }>("/api/auth/login", "", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("chatops_token", data.access_token);
      if (data.user) rememberAccount(data.user, data.access_token);
      window.location.href = "/";
    } catch (error) {
      setError(requestError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page"><Ribbon /><div className="auth-stack"><header className="auth-heading"><div className="auth-brand">CHATOPS</div><h1>Welcome back</h1><p>Sign in to access your AI workspace</p></header>
      <form className="auth-card" onSubmit={login}>
        <label>Email Address<input aria-label="Email" autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
        <label>Password<div className="password-field"><input aria-label="Password" autoComplete="current-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <Link href="/register">Don’t have an account? Create one →</Link><Link href="/">← Back to ChatOps</Link></div></main>
  );
}
