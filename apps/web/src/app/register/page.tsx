"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";
import { Ribbon } from "../../components/workspace/visuals";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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
    <main className="auth-page"><Ribbon /><div className="auth-stack"><header className="auth-heading"><div className="auth-brand">CHATOPS</div><h1>Create your account</h1><p>Join the ChatOps intelligent workspace</p></header>
      <form className="auth-card" onSubmit={register}>
        <label>Full Name<input aria-label="Name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" required minLength={2} maxLength={100} /></label>
        <label>Email Address<input aria-label="Email" autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
        <label>Password<div className="password-field"><input aria-label="Password" autoComplete="new-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimum 6 characters" required minLength={6} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div></label>
        {message && <div className="auth-error" role="alert">{message}</div>}
        <button type="submit" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
      </form>
      <Link href="/login">Already have an account? Sign in →</Link><Link href="/">← Back to ChatOps</Link></div></main>
  );
}
