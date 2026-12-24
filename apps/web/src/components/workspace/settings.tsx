"use client";
import { useState } from "react";
import { apiRequest, requestError } from "../../lib/api";
import { Overlay } from "./overlay";
import type { Account } from "./types";

export function Settings({ token, account, updated, close, theme, setTheme }: { token: string; account: Account; updated: (user: Account) => void; close: () => void; theme: "dark" | "light" | "system"; setTheme: (value: "dark" | "light" | "system") => void }) {
  const [name, setName] = useState(account.name), [email, setEmail] = useState(account.email), [phone, setPhone] = useState(account.phone ?? "");
  const [avatar, setAvatar] = useState(account.avatar_url ?? null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true); setError("");
    try { const form = new FormData(); form.set("file", file); const user = await apiRequest<Account>("/api/auth/profile/avatar", token, { method: "POST", body: form }); setAvatar(user.avatar_url ?? null); updated(user); }
    catch (error) { setError(requestError(error)); } finally { setBusy(false); }
  }
  return <Overlay title="Account & Profile Settings" close={close}>
    <form className="settings-form" onSubmit={async (event) => {
      event.preventDefault(); if (busy) return; setBusy(true); setError("");
      try { const user = await apiRequest<Account>("/api/auth/profile", token, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, phone: phone || null, avatar_url: avatar }) }); updated(user); close(); }
      catch (error) { setError(requestError(error)); } finally { setBusy(false); }
    }}>
      <label>Appearance<select aria-label="Appearance" value={theme} onChange={(event) => setTheme(event.target.value as "dark" | "light" | "system")}><option value="system">System</option><option value="dark">Dark</option><option value="light">Light</option></select></label>
      <div className="profile-photo"><div className="avatar">{avatar ? <img src={avatar} alt="Profile" /> : name.slice(0, 2).toUpperCase()}</div><div><strong>Profile Photo</strong><p>PNG, JPG or WEBP, up to 5 MB</p><label className="button file-button">Upload photo<input disabled={busy} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void upload(event.target.files?.[0])} /></label> <button type="button" className="text-button danger" onClick={() => setAvatar(null)}>Remove</button></div></div>
      <label>Full Name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required /></label>
      <label>Email Address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={255} required /></label>
      <label>Phone Number<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} /></label>
      {error && <p role="alert">{error}</p>}<footer><button type="button" onClick={close}>Cancel</button><button disabled={busy} type="submit" className="primary">{busy ? "Saving…" : "Save Changes"}</button></footer>
    </form>
  </Overlay>;
}
