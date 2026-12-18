"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Conversation = { id: number; title: string };
type Message = { role: "user" | "assistant"; content: string };
type Account = { id?: number; name?: string; email?: string; role?: string };

export default function Home() {
  const [token, setToken] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("Normal");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setToken(localStorage.getItem("chatops_token") ?? "");
  }, []);

  useEffect(() => {
    if (!token) {
      setAccount(null);
      setConversations([]);
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    fetch(`${apiUrl}/api/auth/me`, { headers })
      .then((response) => response.ok ? response.json() : null)
      .then((user) => setAccount(user))
      .catch(() => setAccount(null));

    fetch(`${apiUrl}/api/conversations`, { headers })
      .then((response) => response.ok ? response.json() : [])
      .then((items) => setConversations(Array.isArray(items) ? items : []))
      .catch(() => setConversations([]));
  }, [token]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!input.trim()) return;
    if (!token) {
      setNotice("Sign in to send messages and save conversations.");
      return;
    }

    const prompt = input.trim();
    setInput("");
    setNotice("");
    setMessages((current) => [...current, { role: "user", content: prompt }]);

    const response = await fetch(`${apiUrl}/api/chat/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: prompt, conversation_id: conversationId }),
    });
    const data = await response.json();
    if (!response.ok) {
      setNotice(data.detail ?? "Chat request failed.");
      return;
    }
    setConversationId(data.conversation_id);
    setMessages((current) => [...current, { role: "assistant", content: data.response }]);
  }

  function signOut() {
    localStorage.removeItem("chatops_token");
    setToken("");
    setAccount(null);
    setConversations([]);
    setMessages([]);
    setConversationId(undefined);
  }

  const initials = (account?.name ?? "Guest User")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="nx-app">
      <aside className="nx-sidebar">
        <div className="nx-brand">NEXORA AI</div>
        <nav className="nx-primary-nav">
          <button type="button" onClick={() => { setMessages([]); setConversationId(undefined); }}><span>＋</span> New chat</button>
          <button type="button" onClick={() => setNotice("Live Voice Mode is available in the voice controls.")}><span>◉</span> Live Voice Mode</button>
          <button type="button" onClick={() => setNotice("Plugins require an authenticated session.")}><span>▦</span> Plugins</button>
        </nav>

        <section className="nx-sidebar-section">
          <h2>Pinned</h2>
          {account ? <p className="nx-empty">No pinned chats</p> : <p className="nx-empty">Sign in to view pinned chats</p>}
        </section>

        <section className="nx-sidebar-section nx-recents">
          <h2>Recents</h2>
          {!account && <p className="nx-empty">Log in to view your chats.</p>}
          {account && conversations.length === 0 && <p className="nx-empty">No chats yet</p>}
          {conversations.map((conversation) => (
            <button
              type="button"
              className={conversationId === conversation.id ? "nx-conversation active" : "nx-conversation"}
              key={conversation.id}
              onClick={() => setConversationId(conversation.id)}
            >
              {conversation.title}
            </button>
          ))}
        </section>

        <section className="nx-sidebar-section">
          <h2>Projects <span>＋</span></h2>
          {account ? <p className="nx-empty">No projects</p> : <p className="nx-empty">Log in to use projects</p>}
        </section>

        <div className="nx-account">
          <div className="nx-avatar">{account ? initials : "GU"}</div>
          <div className="nx-account-meta">
            <strong>{account?.name ?? "Guest User"}</strong>
            <small>{account ? account.email : "Free"}</small>
          </div>
          {account ? (
            <button type="button" className="nx-login-link" onClick={signOut}>Sign out</button>
          ) : (
            <Link className="nx-login-link" href="/login">Login</Link>
          )}
        </div>
      </aside>

      <section className="nx-main">
        <header className="nx-topbar">NEXORA AI</header>
        <div className="nx-canvas" aria-hidden="true">
          <div className="nx-ribbon ribbon-one" />
          <div className="nx-ribbon ribbon-two" />
          <div className="nx-ribbon ribbon-three" />
        </div>

        <div className={messages.length ? "nx-chat has-messages" : "nx-chat"}>
          {messages.length > 0 && (
            <div className="nx-messages">
              {messages.map((message, index) => (
                <article key={index} className={message.role}>
                  <strong>{message.role === "user" ? "You" : "NEXORA AI"}</strong>
                  <p>{message.content}</p>
                </article>
              ))}
            </div>
          )}

          {messages.length === 0 && (
            <div className="nx-hero">
              <h1>What can I help you with?</h1>
              <p>Your intelligent assistant.</p>
            </div>
          )}

          {notice && <div className="nx-notice">{notice} {!token && <Link href="/login">Login</Link>}</div>}

          <form className="nx-composer" onSubmit={send}>
            <input
              aria-label="Message"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask anything"
            />
            <div className="nx-composer-actions">
              <button type="button" className="nx-add" aria-label="Add attachment">＋</button>
              <select aria-label="AI model" value={model} onChange={(event) => setModel(event.target.value)}>
                <option>Normal</option>
                <option>DeepThink</option>
              </select>
              <span className="nx-spacer" />
              <button type="button" className="nx-voice" onClick={() => setNotice("Voice Mode is available from Live Voice Mode.")}>◉ Voice</button>
              <button type="submit" className="nx-send" aria-label="Send">➤</button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
