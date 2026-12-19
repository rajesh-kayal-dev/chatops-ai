"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, apiRequest, requestError } from "../lib/api";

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
  const [sessionLoading, setSessionLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState("");
  const [sendPending, setSendPending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sending = useRef(false);
  const historyRequest = useRef<AbortController | null>(null);
  const sendRequest = useRef<AbortController | null>(null);
  const messagesEnd = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setToken(localStorage.getItem("chatops_token") ?? "");
    setSessionLoading(false);
    return () => {
      historyRequest.current?.abort();
      sendRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setAccount(null);
      setConversations([]);
      return;
    }
    const controller = new AbortController();
    setSessionLoading(true);
    async function restoreSession() {
      try {
        const user = await apiRequest<Account>("/api/auth/me", token, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setAccount(user);
        const items = await apiRequest<Conversation[]>("/api/conversations", token, { signal: controller.signal });
        if (!controller.signal.aborted) setConversations(items);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          signOut();
          setNotice("Your session has expired. Sign in again.");
        } else setNotice(requestError(error));
      } finally {
        if (!controller.signal.aborted) setSessionLoading(false);
      }
    }
    void restoreSession();
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, pendingPrompt]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSidebarOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  function newChat() {
    if (sending.current) return;
    historyRequest.current?.abort();
    setHistoryLoading(false);
    setMessages([]);
    setConversationId(undefined);
    setInput("");
    setNotice("");
    setSidebarOpen(false);
  }

  async function openConversation(id: number) {
    if (sending.current) return;
    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    setHistoryLoading(true);
    setConversationId(id);
    setMessages([]);
    setNotice("");
    setSidebarOpen(false);
    try {
      const detail = await apiRequest<Conversation & { messages: Message[] }>(`/api/conversations/${id}`, token, { signal: controller.signal });
      if (!controller.signal.aborted) setMessages(detail.messages);
    } catch (error) {
      if (controller.signal.aborted) return;
      setConversationId(undefined);
      if (error instanceof ApiError && error.status === 401) signOut();
      setNotice(requestError(error));
    } finally {
      if (!controller.signal.aborted) setHistoryLoading(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!input.trim() || sending.current || historyLoading || sessionLoading) return;
    if (!token || !account) {
      setNotice("Sign in to send messages and save conversations.");
      return;
    }

    const prompt = input.trim();
    const controller = new AbortController();
    sendRequest.current = controller;
    sending.current = true;
    setSendPending(true);
    setPendingPrompt(prompt);
    setInput("");
    setNotice("");
    try {
      const data = await apiRequest<{ conversation_id: number; response: string }>("/api/chat/send", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt, conversation_id: conversationId }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setConversationId(data.conversation_id);
      setMessages((current) => [...current, { role: "user", content: prompt }, { role: "assistant", content: data.response }]);
      setPendingPrompt("");
      try {
        const items = await apiRequest<Conversation[]>("/api/conversations", token, { signal: controller.signal });
        if (!controller.signal.aborted) setConversations(items);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          signOut();
          setNotice("Your session has expired. Sign in again.");
        } else setNotice("Your reply was saved, but conversation history could not be refreshed. Reload to try again.");
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) signOut();
      setInput(prompt);
      setNotice(`${requestError(error)} Check history before sending again; the server may have saved your message.`);
    } finally {
      sending.current = false;
      if (!controller.signal.aborted) {
        setPendingPrompt("");
        setSendPending(false);
      }
    }
  }

  function signOut() {
    historyRequest.current?.abort();
    sendRequest.current?.abort();
    localStorage.removeItem("chatops_token");
    setToken("");
    setAccount(null);
    setConversations([]);
    setMessages([]);
    setConversationId(undefined);
    setInput("");
    setPendingPrompt("");
    setSendPending(false);
    setHistoryLoading(false);
    setSessionLoading(false);
    sending.current = false;
  }

  const initials = (account?.name ?? "Guest User")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="nx-app">
      {sidebarOpen && <button className="nx-sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside id="workspace-navigation" aria-label="Workspace navigation" className={sidebarOpen ? "nx-sidebar open" : "nx-sidebar"}>
        <div className="nx-brand">NEXORA AI</div>
        <nav className="nx-primary-nav">
          <button type="button" disabled={sendPending} onClick={newChat}><span>＋</span> New chat</button>
          <button type="button" onClick={() => { setNotice("Live voice is not yet connected in this workspace."); setSidebarOpen(false); }}><span>◉</span> Live Voice Mode</button>
          <button type="button" onClick={() => { setNotice("Plugin connections are not yet available in this workspace."); setSidebarOpen(false); }}><span>▦</span> Plugins</button>
        </nav>

        <section className="nx-sidebar-section">
          <h2>Pinned</h2>
          {account ? <p className="nx-empty">No pinned chats</p> : <p className="nx-empty">Sign in to view pinned chats</p>}
        </section>

        <section className="nx-sidebar-section nx-recents">
          <h2>Recents</h2>
          {sessionLoading ? <p className="nx-empty">Loading workspace…</p> : !account && <p className="nx-empty">Log in to view your chats.</p>}
          {account && conversations.length === 0 && <p className="nx-empty">No chats yet</p>}
          {conversations.map((conversation) => (
            <button
              type="button"
              className={conversationId === conversation.id ? "nx-conversation active" : "nx-conversation"}
              key={conversation.id}
              disabled={sendPending}
              aria-current={conversationId === conversation.id ? "page" : undefined}
              onClick={() => void openConversation(conversation.id)}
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
        <header className="nx-topbar">
          <button className="nx-menu-toggle" type="button" aria-label="Toggle navigation" aria-controls="workspace-navigation" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(!sidebarOpen)}>☰</button>
          NEXORA AI
        </header>
        <div className="nx-canvas" aria-hidden="true">
          <div className="nx-ribbon ribbon-one" />
          <div className="nx-ribbon ribbon-two" />
          <div className="nx-ribbon ribbon-three" />
        </div>

        <div className={messages.length || pendingPrompt || historyLoading ? "nx-chat has-messages" : "nx-chat"}>
          {(messages.length > 0 || pendingPrompt || historyLoading) && (
            <div className="nx-messages" aria-busy={historyLoading || Boolean(pendingPrompt)}>
              {historyLoading && <p role="status">Loading conversation…</p>}
              {messages.map((message, index) => (
                <article key={index} className={message.role}>
                  <strong>{message.role === "user" ? "You" : "NEXORA AI"}</strong>
                  <p>{message.content}</p>
                </article>
              ))}
              {pendingPrompt && <article className="user"><strong>You</strong><p>{pendingPrompt}</p><small role="status">Waiting for reply…</small></article>}
              <div ref={messagesEnd} />
            </div>
          )}

          {messages.length === 0 && !pendingPrompt && !historyLoading && (
            <div className="nx-hero">
              <h1>What can I help you with?</h1>
              <p>Your intelligent assistant.</p>
            </div>
          )}

          {notice && <div className="nx-notice" role="status">{notice} {!token && <Link href="/login">Login</Link>}</div>}

          <form className="nx-composer" onSubmit={send}>
            <textarea
              aria-label="Message"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask anything"
              rows={2}
              maxLength={10_000}
              disabled={sendPending || historyLoading || sessionLoading}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div className="nx-composer-actions">
              <button type="button" className="nx-add" aria-label="Add attachment" onClick={() => setNotice("Document uploads are not yet connected in this workspace.")}>＋</button>
              <select aria-label="Chat mode" title="Chat modes are not yet connected" disabled value={model} onChange={(event) => setModel(event.target.value)}>
                <option>Normal</option>
                <option>DeepThink</option>
              </select>
              <span className="nx-spacer" />
              <button type="button" className="nx-voice" onClick={() => setNotice("Live voice is not yet connected in this workspace.")}>◉ Voice</button>
              <button type="submit" className="nx-send" aria-label="Send" disabled={!input.trim() || sendPending || historyLoading || sessionLoading}>➤</button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
