"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const data = await apiRequest<{ access_token: string }>("/api/auth/login", "", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("chatops_token", data.access_token);
      window.location.href = "/";
    } catch (error) {
      setError(requestError(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={login}>
        <div className="auth-brand">NEXORA AI</div>
        <h1>Welcome back</h1>
        <p>Sign in to access your AI workspace.</p>
        <input aria-label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" required />
        <input aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" required />
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        <Link href="/register">Create an account</Link>
        <Link href="/">Back to workspace</Link>
      </form>
    </main>
  );
}
