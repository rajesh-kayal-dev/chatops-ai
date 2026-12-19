"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function register(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      await apiRequest("/api/auth/register", "", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      window.location.href = "/login";
    } catch (error) {
      setMessage(requestError(error));
    } finally {
      setPending(false);
    }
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
        {message && <div className="auth-error" role="alert">{message}</div>}
        <button type="submit" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
        <Link href="/login">Already have an account? Sign in</Link>
        <Link href="/">Back to workspace</Link>
      </form>
    </main>
  );
}
