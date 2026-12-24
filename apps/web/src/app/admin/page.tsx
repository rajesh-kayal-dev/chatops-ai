"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";
import type { Account } from "../../components/workspace/types";

interface User extends Account { is_active: boolean; created_at: string; }
interface Metrics { total_users: number; active_users: number; blocked_users: number; }
export default function AdminPage() {
  const [token, setToken] = useState(""), [users, setUsers] = useState<User[]>([]), [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [offset, setOffset] = useState(0), [search, setSearch] = useState("");
  useEffect(() => { setToken(localStorage.getItem("chatops_token") ?? ""); }, []);
  const refresh = useCallback(async () => {
    if (!token) return;
    setBusy(true); setError("");
    try { const [stats, items] = await Promise.all([apiRequest<Metrics>("/api/admin/dashboard", token), apiRequest<User[]>(`/api/admin/users?offset=${offset}&limit=25`, token)]); setMetrics(stats); setUsers(items); }
    catch (error) { setError(requestError(error)); setUsers([]); } finally { setBusy(false); }
  }, [offset, token]);
  useEffect(() => { void refresh(); }, [refresh]);
  async function act(user: User, remove: boolean) {
    if (!window.confirm(remove ? `Permanently delete ${user.email} and their conversations?` : `${user.is_active ? "Block" : "Unblock"} ${user.email}?`)) return;
    setBusy(true);
    try { await apiRequest(`/api/admin/users/${user.id}${remove ? "" : "/status"}`, token, { method: remove ? "DELETE" : "PATCH", ...(remove ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active: !user.is_active }) }) }); await refresh(); }
    catch (error) { setError(requestError(error)); } finally { setBusy(false); }
  }
  return <main className="admin-page"><Link href="/">← Back to workspace</Link><h1>ChatOps Administration</h1>{!token && <p><Link href="/">Sign in</Link> with an administrator account.</p>}{error && <p role="alert">{error}</p>}{metrics && <div className="admin-metrics">{Object.entries(metrics).map(([key, value]) => <article key={key}><strong>{value}</strong><p>{key.replace(/_/g, " ")}</p></article>)}</div>}<label>Search this page <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" /></label><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.filter((user) => `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase())).map((user) => <tr key={user.id}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td>{user.is_active ? "Active" : "Blocked"}</td><td>{user.role === "USER" ? <><button disabled={busy} onClick={() => void act(user, false)}>{user.is_active ? "Block" : "Unblock"}</button><button className="danger" disabled={busy} onClick={() => void act(user, true)}>Delete</button></> : "Protected account"}</td></tr>)}</tbody></table><p>Page {Math.floor(offset / 25) + 1}</p><button disabled={busy || offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>Previous</button> <button disabled={busy || users.length < 25} onClick={() => setOffset(offset + 25)}>Next</button></main>;
}
