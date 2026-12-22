"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";

interface GoogleStatus { configured: boolean; connected: boolean; reconnect_required?: boolean; email: string | null; }
export function Plugins({ token, back }: { token: string; back: () => void }) {
  const [filter, setFilter] = useState("");
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function refresh() {
    if (!token) return;
    setBusy(true); setError("");
    try { const [status, caps] = await Promise.all([apiRequest<GoogleStatus>("/api/integrations/google/status", token), apiRequest<Record<string, boolean>>("/api/integrations/capabilities", token)]); setGoogle(status); setCapabilities(caps); }
    catch (error) { setError(requestError(error)); } finally { setBusy(false); }
  }
  useEffect(() => { void refresh(); }, [token]);
  async function connect() {
    setBusy(true); setError("");
    try {
      const { url } = await apiRequest<{ url: string }>("/api/integrations/google/connect-url", token);
      if (new URL(url).origin !== "https://accounts.google.com") throw new Error("Invalid Google authorization URL.");
      window.location.assign(url);
    } catch (error) { setError(requestError(error)); setBusy(false); }
  }
  const cards = [{ name: "Gmail", description: "Read and manage Gmail messages", icon: "M", color: "mail" }, { name: "Google Calendar", description: "Read and manage calendar events", icon: "31", color: "calendar" }, { name: "Google Drive", description: "Search and read Drive documents", icon: "▲", color: "drive" }, { name: "Web & Travel Search", description: "Real-time search, flights, hotels & movies", icon: "◎", color: "web" }];
  return <section className="plugins-view"><h1>Plugins</h1><p>Connect apps to let ChatOps read emails, check schedules & search files</p><div className="plugins-toolbar"><input aria-label="Search plugins" placeholder="Search plugins…" value={filter} onChange={(event) => setFilter(event.target.value)} /><button onClick={() => void refresh()} disabled={busy || !token}>Refresh</button><button className="light" onClick={back}>← Back to Chat</button></div>
    {!token && <p><Link href="/login">Sign in</Link> to connect your apps.</p>}{error && <p role="alert">{error}</p>}{google?.reconnect_required && <p>Reconnect Google to renew access or upgrade stored credentials.</p>}
    <h2>Available Plugins ›</h2><div className="plugin-grid">{cards.filter((item) => item.name.toLowerCase().includes(filter.toLowerCase())).map((card) => <article key={card.name}><span className={`plugin-icon ${card.color}`}>{card.icon}</span><div><strong>{card.name}</strong><p>{card.description}</p>{card.color !== "web" && google?.connected && <small>{google.email}</small>}</div>{card.color === "web" ? <span className="status-pill">{capabilities.tavily && capabilities.tmdb && capabilities.duffel ? "Configured" : "Not configured"}</span> : google?.connected ? <button disabled={busy} onClick={async () => { if (!window.confirm("Disconnect Gmail, Calendar and Drive for this account?")) return; setBusy(true); try { await apiRequest("/api/integrations/google/disconnect", token, { method: "POST" }); await refresh(); } catch (error) { setError(requestError(error)); } finally { setBusy(false); } }}>Disconnect</button> : <button disabled={busy || !token || google?.configured === false} aria-label={`Connect ${card.name}`} onClick={() => void connect()}>＋</button>}</article>)}</div>
    {token && google?.configured === false && <p>Google OAuth configuration is unavailable. Check the server configuration.</p>}
  </section>;
}
