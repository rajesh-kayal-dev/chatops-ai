"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useWorkspace } from "./use-workspace";
import { Sidebar } from "./sidebar";
import { GlobalSearch } from "./global-search";
import { Plugins } from "./plugins";
import { Settings } from "./settings";
import { Voice } from "./voice";
import { ActionCard, Message } from "./message";
import type { Mode } from "./types";
import { Announcement } from "./announcement";
import { Suggestions } from "./suggestions";

export function Workspace() {
  const w = useWorkspace();
  const [sidebar, setSidebar] = useState(false), [view, setView] = useState("chat");
  const [settings, setSettings] = useState(false), [voice, setVoice] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light" | "system">("dark");
  const end = useRef<HTMLDivElement>(null), upload = useRef<HTMLInputElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [w.messages]);
  useEffect(() => {
    setSidebar(window.matchMedia("(min-width: 901px)").matches);
    const savedTheme = localStorage.getItem("chatops_theme");
    if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") setTheme(savedTheme);
  }, []);
  useEffect(() => {
    const apply = () => {
      const actual = theme === "system" ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
      document.documentElement.dataset.theme = actual;
    };
    apply();
    try { localStorage.setItem("chatops_theme", theme); } catch { /* Storage may be disabled. */ }
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      } else if (event.key === "Escape") {
        if (searchOpen) setSearchOpen(false);
        else setSidebar(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);
  return <main className={`workspace-app ${sidebar ? "sidebar-open" : ""}`}>
    {sidebar && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebar(false)} />}
    <Sidebar state={w} theme={theme} close={() => setSidebar(false)} onSearch={() => setSearchOpen(true)} settings={() => setSettings(true)} plugins={() => { setView("plugins"); setSidebar(false); }} voice={() => { setVoice(true); setSidebar(false); }} />
    <section className="workspace-main">
      <div className="bottom-grid" aria-hidden="true" />
      <header className="workspace-topbar">
        {!sidebar && (
          <button
            type="button"
            className="sidebar-open-btn group"
            aria-label="Open sidebar"
            aria-expanded={sidebar}
            aria-controls="workspace-navigation"
            onClick={() => setSidebar(true)}
          >
            <Image
              src={theme === "light" ? "/chatops-logo-light.svg" : "/chatops-logo.svg"}
              alt="ChatOps"
              className="logo-icon"
              width={24}
              height={24}
              style={{ objectFit: "contain" }}
            />
            <svg
              width={24}
              height={24}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="toggle-icon"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
              <path d="m14 9 3 3-3 3" />
            </svg>
          </button>
        )}
        {!w.account && <nav className="topbar-auth" aria-label="Account">
          <Link className="topbar-login" href="/login">Log in</Link>
          <Link className="topbar-signup" href="/register">Sign up for free</Link>
        </nav>}
      </header>
      {view === "plugins" ? <Plugins token={w.token} back={() => setView("chat")} /> : <div className={`chat-workspace ${w.messages.length || w.loading && w.account ? "has-messages" : ""}`}>
        {!w.messages.length && !(w.loading && w.account) && <>
          <Announcement />
          <div className="workspace-hero"><h1>Make <em>anything</em> happen</h1><p>Build, create, and explore what&apos;s possible with the best AI models</p></div>
        </>}
        <div className="chat-stream" aria-live="polite" aria-busy={w.sending || w.loading}>{w.loading && w.account && <p role="status">Loading conversation…</p>}{w.messages.map((message, index) => <Message key={message.id} message={message} token={w.token} last={index === w.messages.length - 1} pending={w.sending} regenerate={() => void w.send("", undefined, true)} />)}{w.toolStatus && <p role="status" className="tool-status">{w.toolStatus}</p>}{w.actions.map((action, index) => <ActionCard key={`${action.name}-${index}`} action={action} token={w.token} />)}<div ref={end} /></div>
        <div className="composer-wrapper">{w.notice && <p className="workspace-notice" role="status">{w.notice} {!w.token && <Link href="/login">Sign in</Link>}</p>}
          <form className="workspace-composer" onSubmit={(event) => { event.preventDefault(); void w.send(); }}>
            {w.documents.length > 0 && <div className="document-chips">{w.documents.map((file) => <span key={file.filename}>{file.filename}<button type="button" disabled={w.sending} aria-label={`Remove ${file.filename}`} onClick={() => void w.clearDocument(file.filename)}>×</button></span>)}</div>}
            <textarea aria-label="Message" placeholder="Get something done…" value={w.draft} onChange={(event) => w.setDraft(event.target.value)} rows={1} maxLength={10_000} disabled={w.sending || w.loading} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
            <div className="composer-toolbar"><input ref={upload} className="hidden-input" type="file" accept=".pdf,.txt,.csv,.md,.json,.log" onChange={(event) => { const file = event.target.files?.[0]; if (file) void w.upload(file); event.target.value = ""; }} /><button type="button" className="icon-button" aria-label="Upload document" disabled={w.sending || w.loading} onClick={() => upload.current?.click()}>＋</button>
              <button type="button" aria-pressed={w.webTools} className={w.webTools ? "pill active" : "pill"} onClick={() => w.setWebTools(!w.webTools)}>{w.webTools ? "◎ Web Tools" : "♧ Normal"}</button>
              <label className="mode-control"><span className="visually-hidden">Chat mode</span><select aria-label="Chat mode" value={w.mode} disabled={w.sending} onChange={(event) => w.setMode(event.target.value as Mode)}><option>DeepThink</option><option>Quick Answer</option><option>Balanced</option><option disabled>Research · coming soon</option></select></label>
              <div className="toolbar-spacer" /><button type="button" aria-label="Voice" className="pill voice-open" disabled={w.sending} onClick={() => setVoice(true)}>♩ Voice</button>{w.sending ? <button type="button" className="send-button" aria-label="Stop generating" onClick={w.stop}>■</button> : <button type="submit" className="send-button" aria-label="Send" disabled={!w.draft.trim() || w.loading}>➤</button>}
            </div>
          </form>
          {!w.messages.length && !w.notice && <Suggestions onSelect={(prompt) => { w.setDraft(prompt); document.querySelector<HTMLTextAreaElement>(".workspace-composer textarea")?.focus(); }} />}
        </div>
      </div>}
    </section>
    <GlobalSearch
      open={searchOpen}
      conversations={w.conversations}
      onClose={() => setSearchOpen(false)}
      onSelect={(id) => {
        void w.open(id);
        if (window.matchMedia("(max-width: 900px)").matches) setSidebar(false);
      }}
    />
    {settings && w.account && <Settings token={w.token} account={w.account} updated={w.setAccount} close={() => setSettings(false)} theme={theme} setTheme={setTheme} />}
    {voice && <Voice token={w.token} close={() => setVoice(false)} send={w.send} stopChat={w.stop} lastReply={w.messages.filter((message) => message.role === "assistant").at(-1)?.content ?? ""} />}
  </main>;
}
