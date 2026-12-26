"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiFetch, apiRequest, requestError } from "../../lib/api";
import { readChatStream } from "../../lib/stream";
import { rememberAccount } from "../../lib/accounts";
import { chatPath, currentChatId, pushBrowserUrl, replaceBrowserUrl } from "../../lib/app-url";
import { intendedPagePath, rememberIntendedPage, rememberLoginNotice } from "../../lib/auth";
import type { Account, Action, Conversation, Message, Mode, Project } from "./types";

const json = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const defaultProjects: Project[] = [{ id: "chatops", name: "ChatOps", chat_ids: [] }, { id: "personal", name: "Personal Workspace", chat_ids: [] }];
function fallbackConversationTitle(question: string) {
  const cleaned = question.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  return cleaned.length <= 30 ? cleaned : `${cleaned.slice(0, 29).trimEnd()}…`;
}

function readStoredToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem("chatops_token") ?? "";
  } catch {
    return "";
  }
}

export function useWorkspace() {
  const router = useRouter();
  // Read the stored token synchronously so the first render already knows the
  // session is being restored instead of flashing the logged-out workspace.
  const [token, setToken] = useState(readStoredToken);
  const [account, setAccount] = useState<Account | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>("DeepThink");
  const [webTools, setWebTools] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  // "loading" = restoring/verifying the stored session; the UI must not show
  // the logged-out state until this settles. "unverified" = the token is still
  // present but the session check failed for a non-401 reason (retryable).
  const [sessionStatus, setSessionStatus] = useState<"loading" | "authenticated" | "anonymous" | "unverified">("loading");
  const [sessionRetry, setSessionRetry] = useState(0);
  const [sending, setSending] = useState(false);
  const [toolStatus, setToolStatus] = useState("");
  const [actions, setActions] = useState<Action[]>([]);
  const [documents, setDocuments] = useState<{ filename: string; chunks: number }[]>([]);
  const [pins, setPins] = useState<number[]>([]);
  const [projects, setProjects] = useState<Project[]>(defaultProjects);
  const busy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const sessionCheck = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const sessionGeneration = useRef(0);
  const restoredChat = useRef(false);
  const [metaOwner, setMetaOwner] = useState<number | null>(null);

  function reset() { request.current?.abort("workspace-reset"); setMessages([]); setActive(undefined); setActions([]); setDocuments([]); setToolStatus(""); setDraft(""); }
  function signOut() {
    sessionGeneration.current += 1;
    sessionCheck.current = null;
    restoredChat.current = false;
    reset();
    try { localStorage.removeItem("chatops_token"); } catch { /* Storage may be blocked. */ }
    try { sessionStorage.removeItem("chatops_accounts"); } catch { /* Storage may be blocked. */ }
    setToken(""); setAccount(null); setConversations([]); setPins([]); setProjects(defaultProjects); setLoading(false); setSessionStatus("anonymous");
  }
  function handleInvalidSession(message = "Your session expired. Sign in again.") {
    const intended = intendedPagePath();
    rememberIntendedPage(intended);
    rememberLoginNotice(message);
    signOut();
    setNotice(message);
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      router.replace(`/login?next=${encodeURIComponent(intended)}`);
    }
  }
  function retrySession() {
    if (!token) return;
    setNotice(""); setSessionStatus("loading"); setLoading(true); setSessionRetry((n) => n + 1);
  }
  function report(error: unknown) {
    if (error instanceof ApiError && error.status === 401) handleInvalidSession();
    else setNotice(requestError(error));
  }
  async function refresh(signal?: AbortSignal) {
    const items = await apiRequest<Conversation[]>("/api/conversations", token, { signal });
    if (!signal?.aborted) setConversations(items);
  }
  function applyConversationTitle(id: number, title: string) {
    setConversations((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index === -1) return [{ id, title, updated_at: new Date().toISOString() }, ...current];
      if (current[index].title === title) return current;
      return current.map((item) => item.id === id ? { ...item, title } : item);
    });
  }
  async function syncConversationTitle(id: number, activeToken: string) {
    try {
      const result = await apiRequest<{ id: number; title?: string }>(`/api/conversations/${id}/title`, activeToken);
      if (!result?.title) return;
      let currentToken = "";
      try { currentToken = localStorage.getItem("chatops_token") ?? ""; } catch { /* ignore */ }
      if (currentToken !== activeToken) return;
      applyConversationTitle(id, result.title);
    } catch { /* Keep the visible fallback title. */ }
  }
  useEffect(() => {
    const storage = (event: StorageEvent) => {
      if (event.key !== "chatops_token") return;
      const next = event.newValue ?? "";
      reset(); sessionGeneration.current += 1; sessionCheck.current = null; restoredChat.current = false;
      setAccount(null); setConversations([]); setToken(next);
      if (next) { setLoading(true); setSessionStatus("loading"); }
      else { setLoading(false); setSessionStatus("anonymous"); }
    };
    window.addEventListener("storage", storage);
    return () => { request.current?.abort(); window.removeEventListener("storage", storage); };
  }, []);
  useEffect(() => {
    if (!token) {
      sessionGeneration.current += 1;
      sessionCheck.current = null;
      setLoading(false);
      setSessionStatus("anonymous");
      return;
    }
    const key = `${token}:${sessionRetry}`;
    // React StrictMode re-runs effects in development; reuse the same /me
    // request instead of checking the session twice on initial load.
    if (sessionCheck.current?.key === key) return;
    const generation = ++sessionGeneration.current;
    setLoading(true);
    setSessionStatus("loading");
    const promise = (async () => {
      try {
        const user = await apiRequest<Account>("/api/auth/me", token);
        if (sessionGeneration.current !== generation) return;
        setAccount(user);
        setSessionStatus("authenticated");
        rememberAccount(user, token);
        try {
          const items = await apiRequest<Conversation[]>("/api/conversations", token);
          if (sessionGeneration.current !== generation) return;
          setConversations(items);
        } catch (error) {
          if (sessionGeneration.current !== generation) return;
          // Only a real 401 from the server ends the session.
          if (error instanceof ApiError && error.status === 401) handleInvalidSession();
          else setNotice(requestError(error));
        }
      } catch (error) {
        if (sessionGeneration.current !== generation) return;
        if (error instanceof ApiError && error.status === 401) {
          // Real authentication rejection: clear the session and send to login.
          handleInvalidSession();
        } else {
          // Network/cold-start/5xx: keep the token and account state; do not log out.
          setSessionStatus("unverified");
          setNotice(requestError(error));
        }
      } finally {
        if (sessionGeneration.current === generation) setLoading(false);
      }
    })();
    sessionCheck.current = { key, promise };
  }, [token, sessionRetry]);
  useEffect(() => {
    if (!account) { setMetaOwner(null); return; }
    let cancelled = false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(`chatops_workspace_${account.id}`) ?? "null") as { pins?: number[]; projects?: Project[] } | null;
      setPins(saved?.pins ?? []); setProjects(saved?.projects ?? defaultProjects);
    } catch { setPins([]); setProjects(defaultProjects); }
    setMetaOwner(account.id);

    if (token) {
      void Promise.allSettled([
        apiRequest<number[]>("/api/workspace/pins", token),
        apiRequest<Project[]>("/api/workspace/projects", token),
      ]).then(([pinsRes, projRes]) => {
        if (cancelled) return;
        if (pinsRes.status === "fulfilled" && Array.isArray(pinsRes.value)) {
          setPins(pinsRes.value);
        }
        if (projRes.status === "fulfilled" && Array.isArray(projRes.value) && projRes.value.length > 0) {
          setProjects(projRes.value);
        }
      });
    }
    return () => { cancelled = true; };
  }, [account?.id, token]);
  useEffect(() => {
    if (account && metaOwner === account.id) sessionStorage.setItem(`chatops_workspace_${account.id}`, JSON.stringify({ pins, projects }));
  }, [pins, projects, account?.id, metaOwner]);

  function newChat() {
    if (busy.current) return;
    reset(); setLoading(false); setNotice("");
    if (typeof window !== "undefined" && window.location.pathname !== "/settings") {
      pushBrowserUrl("/");
    }
  }
  async function open(id: number, options: { syncUrl?: boolean } = {}) {
    if (busy.current) return;
    if (options.syncUrl !== false && typeof window !== "undefined" && window.location.pathname !== "/settings") {
      pushBrowserUrl(chatPath(id));
    }
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setActive(id); setMessages([]); setActions([]); setDocuments([]); setNotice("");
    try {
      const detail = await apiRequest<Conversation & { messages: Message[] }>(`/api/conversations/${id}`, token, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setMessages(detail.messages);
      const files = await apiRequest<{ filename: string; chunks: number }[]>(`/api/rag/documents?conversation_id=${id}`, token, { signal: controller.signal });
      if (!controller.signal.aborted) setDocuments(files);
    } catch (error) { if (!controller.signal.aborted) report(error); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  useEffect(() => {
    if (sessionStatus !== "authenticated" || !token || restoredChat.current) return;
    restoredChat.current = true;
    const id = currentChatId();
    if (id) void open(id, { syncUrl: false });
  }, [sessionStatus, token, open]);

  async function send(text = draft, onDelta?: (text: string) => void, regenerate = false): Promise<string> {
    if (!text.trim() && !regenerate || busy.current || loading) return "";
    if (!account || !token) { setNotice("Sign in to send messages and save conversations."); return ""; }
    busy.current = true; setSending(true); setNotice(""); setToolStatus(""); setActions([]);
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const previous = messages;
    const question = text.trim();
    const base = regenerate ? previous.slice(0, -1) : [...previous, { id: -1, role: "user" as const, content: question }];
    setMessages([...base, { id: -2, role: "assistant", content: "" }]);
    setDraft("");
    let answer = "";
    let completed = false;
    let pendingTitleId: number | undefined;
    let optimisticChat: Conversation | undefined;
    try {
      let responseLanguage: string | undefined;
      try {
        const langPrefs = JSON.parse(localStorage.getItem("chatops_languages") ?? "{}") as { chat?: string };
        if (langPrefs.chat && langPrefs.chat !== "auto") responseLanguage = langPrefs.chat;
      } catch { /* ignore */ }
      const payload = regenerate ? { conversation_id: active, message_id: previous.at(-1)?.id, mode, web_tools: webTools, response_language: responseLanguage } : { message: question, conversation_id: active, mode, web_tools: webTools, response_language: responseLanguage };
      const response = await apiFetch(`/api/chat/${regenerate ? "regenerate/stream" : "stream"}`, token, { ...json(payload), signal: controller.signal });
      await readChatStream(response, (event) => {
        if (controller.signal.aborted) return;
        if (event.delta) {
          answer += event.delta; onDelta?.(event.delta);
          setMessages([...base, { id: -2, role: "assistant", content: answer }]);
        }
        if (event.type === "tool_start") setToolStatus(`Using ${event.name?.replace(/_/g, " ")}…`);
        if (event.type === "tool_result") {
          setToolStatus("");
          const action = event.result?.action;
          if (action && typeof action === "object" && "name" in action && "args" in action) setActions((current) => [...current, action as Action]);
        }
        if (event.type === "completed" && event.conversation_id && event.message_id) {
          completed = true; answer = event.response ?? answer;
          const completedId = event.conversation_id;
          setActive(completedId);
          if (typeof window !== "undefined" && currentChatId() !== completedId) {
            replaceBrowserUrl(chatPath(completedId));
          }
          const savedBase = regenerate ? base : [...previous, { id: event.user_message_id ?? -1, role: "user" as const, content: question }];
          setMessages([...savedBase, { id: event.message_id, role: "assistant", content: answer }]);
          const shownTitle = event.title || (regenerate ? undefined : fallbackConversationTitle(question));
          if (shownTitle) {
            applyConversationTitle(completedId, shownTitle);
            optimisticChat = { id: completedId, title: shownTitle };
            if (!regenerate && event.title_pending) pendingTitleId = completedId;
          }
        }
      });
      try { await refresh(controller.signal); }
      catch { if (!controller.signal.aborted) setNotice("Your reply was saved, but history could not be refreshed. Reload to try again."); }
      if (optimisticChat) {
        const savedChat = optimisticChat;
        setConversations((current) => {
          const existing = current.find((item) => item.id === savedChat.id);
          if (!existing) return [savedChat, ...current];
          if (/^(new chat|untitled|new conversation)?$/i.test(existing.title?.trim() ?? "")) {
            return current.map((item) => item.id === savedChat.id ? { ...item, title: savedChat.title } : item);
          }
          return current;
        });
      }
      if (pendingTitleId) void syncConversationTitle(pendingTitleId, token);
      return answer;
    } catch (error) {
      if (controller.signal.reason === "workspace-reset") return "";
      if (!completed) { setMessages(previous); if (!regenerate) setDraft(question); }
      if (controller.signal.aborted) setNotice("Generation stopped. Check history before retrying.");
      else if (error instanceof ApiError) report(error);
      else setNotice(error instanceof Error && !(error instanceof TypeError) ? error.message : requestError(error));
      return "";
    } finally { busy.current = false; setSending(false); setToolStatus(""); }
  }
  async function rename(id: number) {
    const title = window.prompt("Rename conversation", conversations.find((item) => item.id === id)?.title);
    if (!title?.trim()) return;
    try { await apiRequest(`/api/conversations/${id}`, token, { ...json({ title: title.trim() }), method: "PATCH" }); await refresh(); } catch (error) { report(error); }
  }
  async function remove(id: number) {
    if (!window.confirm("Permanently delete this conversation and its documents?")) return;
    try { await apiRequest(`/api/conversations/${id}`, token, { method: "DELETE" }); if (active === id) newChat(); await refresh(); setPins((current) => current.filter((item) => item !== id)); setProjects((current) => current.map((item) => ({ ...item, chat_ids: item.chat_ids.filter((chat) => chat !== id) }))); } catch (error) { report(error); }
  }
  async function upload(file: File) {
    if (!account) { setNotice("Sign in to upload documents."); return; }
    if (busy.current) return;
    setLoading(true);
    try {
      let id = active;
      if (!id) { const created = await apiRequest<Conversation>("/api/conversations", token, json({ title: file.name.slice(0, 255) })); id = created.id; setActive(id); if (currentChatId() !== id) replaceBrowserUrl(chatPath(id)); await refresh(); }
      const form = new FormData(); form.set("conversation_id", String(id)); form.set("file", file);
      const result = await apiRequest<{ filename: string; chunks: number; embedding_status?: string }>("/api/rag/upload", token, { method: "POST", body: form });
      setDocuments((current) => [...current.filter((item) => item.filename !== result.filename), { filename: result.filename, chunks: result.chunks }]);
      setNotice(result.embedding_status === "keyword_fallback" ? "Document indexed. Embeddings are unavailable; keyword retrieval will be used." : "Document indexed and ready for questions.");
    } catch (error) { report(error); }
    finally { setLoading(false); }
  }
  async function clearDocument(filename: string) {
    if (!active || !window.confirm(`Remove ${filename} from this conversation?`)) return;
    try { await apiRequest(`/api/rag/clear?conversation_id=${active}&filename=${encodeURIComponent(filename)}`, token, { method: "DELETE" }); setDocuments((current) => current.filter((item) => item.filename !== filename)); } catch (error) { report(error); }
  }
  function switchAccount(next: string) { if (busy.current) return; reset(); setAccount(null); setConversations([]); localStorage.setItem("chatops_token", next); setToken(next); }
  return { token, setToken, account, setAccount, sessionStatus, retrySession, conversations, active, setActive, refresh, applyConversationTitle, messages, setMessages, draft, setDraft, mode, setMode, webTools, setWebTools, notice, setNotice, loading, sending, toolStatus, actions, setActions, documents, pins, setPins, projects, setProjects, newChat, open, send, rename, remove, upload, clearDocument, signOut, switchAccount, stop: () => request.current?.abort() };
}
export type WorkspaceState = ReturnType<typeof useWorkspace>;
