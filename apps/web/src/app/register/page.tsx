"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  async function register(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const response = await fetch(`${apiUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.detail ?? "Registration failed");
      return;
    }
    window.location.href = "/login";
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={register}>
        <div className="auth-brand">NEXORA AI</div>
        <h1>Create account</h1>
        <p>Join the Nexora AI workspace.</p>
        <input aria-label="Name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" required />
        <input aria-label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" required />
        <input aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" required minLength={6} />
        {message && <div className="auth-error">{message}</div>}
        <button type="submit">Create account</button>
        <Link href="/login">Already have an account? Sign in</Link>
        <Link href="/">Back to workspace</Link>
      </form>
    </main>
  );
}
