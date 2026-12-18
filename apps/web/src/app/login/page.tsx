"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function login(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch(`${apiUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.detail ?? "Login failed");
      return;
    }
    localStorage.setItem("chatops_token", data.access_token);
    window.location.href = "/";
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={login}>
        <div className="auth-brand">NEXORA AI</div>
        <h1>Welcome back</h1>
        <p>Sign in to access your AI workspace.</p>
        <input aria-label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" required />
        <input aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" required />
        {error && <div className="auth-error">{error}</div>}
        <button type="submit">Sign in</button>
        <Link href="/register">Create an account</Link>
        <Link href="/">Back to workspace</Link>
      </form>
    </main>
  );
}
