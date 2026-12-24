"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { savedAccounts, type SavedAccount } from "../../lib/accounts";
import type { WorkspaceState } from "./use-workspace";
import type { Conversation } from "./types";

export function Sidebar({ state: w, theme, close, onSearch, settings, plugins, voice }: { state: WorkspaceState; theme: "dark" | "light" | "system"; close: () => void; onSearch: () => void; settings: () => void; plugins: () => void; voice: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  useEffect(() => { setAccounts(savedAccounts()); }, [w.account?.id]);
  const select = (id: number) => { void w.open(id); if (window.matchMedia("(max-width: 900px)").matches) close(); };
  const moveToProject = (chatId: number, projectId: string) => w.setProjects((items) => items.map((p) => ({ ...p, chat_ids: [...p.chat_ids.filter((value) => value !== chatId), ...(p.id === projectId ? [chatId] : [])] })));
  const row = (chat: Conversation) => <div className={`conversation-row ${w.active === chat.id ? "active" : ""}`} key={chat.id}>
    <button disabled={w.sending} className="conversation-title" onClick={() => select(chat.id)} aria-current={w.active === chat.id ? "page" : undefined}>{chat.title}</button>
    <details className="chat-menu"><summary aria-label={`Actions for ${chat.title}`}>···</summary><div>
      <button disabled={w.sending} onClick={() => w.setPins((items) => items.includes(chat.id) ? items.filter((id) => id !== chat.id) : [chat.id, ...items])}>{w.pins.includes(chat.id) ? "Unpin" : "Pin"}</button>
      <button disabled={w.sending} onClick={() => void w.rename(chat.id)}>Rename</button>
      <label>Move to project<select aria-label={`Project for ${chat.title}`} defaultValue="" onChange={(event) => moveToProject(chat.id, event.target.value)}><option value="">None</option>{w.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button disabled={w.sending} className="danger" onClick={() => void w.remove(chat.id)}>Delete conversation</button>
    </div></details>
  </div>;
  const recent = w.conversations.filter((item) => !w.pins.includes(item.id));
  function createProject() {
    if (!w.account) { w.setNotice("Sign in to use projects."); close(); return; }
    const name = window.prompt("New project name")?.trim();
    if (name) w.setProjects((items) => [...items, { id: crypto.randomUUID(), name: name.slice(0, 80), chat_ids: [] }]);
  }
  return <aside className="workspace-sidebar" id="workspace-navigation" aria-label="Workspace navigation">
    <header className="sidebar-header">
      <div className="sidebar-brand">
        <Image
          src={theme === "light" ? "/chatops-logo-light.svg" : "/chatops-logo.svg"}
          alt="ChatOps"
          className="logo-icon"
          width={24}
          height={24}
          style={{ objectFit: "contain" }}
        />
        <strong>ChatOps</strong>
      </div>
      <div className="sidebar-header-actions">
        <button
          type="button"
          className="sidebar-icon-btn"
          aria-label="Search chats"
          onClick={onSearch}
        >
          <svg
            width={19}
            height={19}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </button>
        <button
          type="button"
          className="sidebar-icon-btn"
          aria-label="Close sidebar"
          onClick={close}
        >
          <svg
            width={19}
            height={19}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M9 3v18" />
            <path d="m16 15-3-3 3-3" />
          </svg>
        </button>
      </div>
    </header>
    <nav><button aria-label="New chat" className="new-chat" disabled={w.sending} onClick={() => { w.newChat(); if (window.matchMedia("(max-width: 900px)").matches) close(); }}><span aria-hidden="true">＋</span> <span>New chat</span></button><button aria-label="Live Voice Mode" disabled={w.sending} onClick={voice}><span aria-hidden="true">♩</span> <span>Live Voice Mode</span></button><button aria-label="Plugins" onClick={plugins}><span aria-hidden="true">▦</span> <span>Plugins</span></button></nav>
    <div className="sidebar-lists">
      <details open><summary>Pinned <span>⌄</span></summary>{w.account ? w.conversations.filter((chat) => w.pins.includes(chat.id)).map(row) : <p>Sign in to view pinned chats.</p>}{w.account && !w.pins.length && <p>No pinned chats</p>}</details>
      <details open><summary>Recents <span>⌄</span></summary>{w.loading && !w.account ? <p>Loading workspace…</p> : !w.account ? <p>Log in to view your chats.</p> : !recent.length ? <p>No chats yet</p> : recent.slice(0, showAll ? undefined : 8).map(row)}{recent.length > 8 && <button className="text-button" onClick={() => setShowAll(!showAll)}>{showAll ? "Show less" : "Show all chats"}</button>}</details>
      <div className="project-heading"><span>Projects</span><button aria-label="New project" className="icon-button" onClick={createProject}>＋</button></div>
      {!w.account ? <p>Log in to use projects.</p> : w.projects.map((project) => <details key={project.id} className="project"><summary>{project.name}</summary>{w.conversations.filter((chat) => project.chat_ids.includes(chat.id)).map(row)}<button className="text-button danger" onClick={() => { if (window.confirm(`Remove project ${project.name}? Its conversations will be kept.`)) w.setProjects((items) => items.filter((p) => p.id !== project.id)); }}>Remove project</button></details>)}
    </div>
    {w.account ? <details className="account-menu"><summary><div className="avatar">{w.account.avatar_url ? <img src={w.account.avatar_url} alt="" /> : w.account.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2)}</div><div><strong>{w.account.name}</strong><small>{w.account.email}</small></div><span>⌃</span></summary><div className="account-popover"><p>{w.account.email}</p><button onClick={settings}>Account & Profile Settings</button>{w.account.role === "ADMIN" && <Link href="/admin">Admin dashboard</Link>}{accounts.filter((item) => item.user.id !== w.account!.id).map((item) => <button key={item.user.id} disabled={w.sending} onClick={() => w.switchAccount(item.token)}>Switch to {item.user.email}</button>)}<Link href="/login?add=1">Add account</Link><button onClick={w.signOut}>Sign out</button></div></details> : <div className="guest-promo"><strong>Unlock more with ChatOps</strong><p>Sign up for free to access your workspace and conversations.</p><Link href="/register">Sign up for free</Link><small>Already have an account? <Link href="/login">Log in</Link></small></div>}
  </aside>
}
