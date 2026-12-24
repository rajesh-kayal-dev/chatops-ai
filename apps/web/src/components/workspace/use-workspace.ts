"use client";
import { useEffect, useRef, useState } from "react";
import { ApiError, apiFetch, apiRequest, requestError } from "../../lib/api";
import { readChatStream } from "../../lib/stream";
import { rememberAccount } from "../../lib/accounts";
import type { Account, Action, Conversation, Message, Mode, Project } from "./types";

const json = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const defaultProjects: Project[] = [{ id: "chatops", name: "ChatOps", chat_ids: [] }, { id: "personal", name: "Personal Workspace", chat_ids: [] }];
function fallbackConversationTitle(question: string) {
  const cleaned = question.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  return cleaned.length <= 30 ? cleaned : `${cleaned.slice(0, 29).trimEnd()}…`;
}

export function useWorkspace() {
  const [token, setToken] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [active, setActive] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>("DeepThink");
  const [webTools, setWebTools] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [toolStatus, setToolStatus] = useState("");
  const [actions, setActions] = useState<Action[]>([]);
  const [documents, setDocuments] = useState<{ filename: string; chunks: number }[]>([]);
  const [pins, setPins] = useState<number[]>([]);
  const [projects, setProjects] = useState<Project[]>(defaultProjects);
  const busy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const [metaOwner, setMetaOwner] = useState<number | null>(null);

  function reset() { request.current?.abort("workspace-reset"); setMessages([]); setActive(undefined); setActions([]); setDocuments([]); setToolStatus(""); setDraft(""); }
  function signOut() {
    reset(); localStorage.removeItem("chatops_token"); sessionStorage.removeItem("chatops_accounts");
    setToken(""); setAccount(null); setConversations([]); setPins([]); setProjects(defaultProjects); setLoading(false);
  }
  function report(error: unknown) {
    if (error instanceof ApiError && error.status === 401) { signOut(); setNotice("Your session expired. Sign in again."); }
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
    setToken(localStorage.getItem("chatops_token") ?? ""); setLoading(false);
    const storage = (event: StorageEvent) => {
      if (event.key === "chatops_token") { reset(); setAccount(null); setConversations([]); setToken(event.newValue ?? ""); }
    };
    window.addEventListener("storage", storage);
    return () => { request.current?.abort(); window.removeEventListener("storage", storage); };
  }, []);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    void (async () => {
      try {
        const user = await apiRequest<Account>("/api/auth/me", token, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setAccount(user);
        rememberAccount(user, token);
        const items = await apiRequest<Conversation[]>("/api/conversations", token, { signal: controller.signal });
        if (!controller.signal.aborted) setConversations(items);
      } catch (error) { if (!controller.signal.aborted) report(error); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [token]);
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

  function newChat() { if (busy.current) return; reset(); setLoading(false); setNotice(""); }
  async function open(id: number) {
    if (busy.current) return;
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
      if (!id) { const created = await apiRequest<Conversation>("/api/conversations", token, json({ title: file.name.slice(0, 255) })); id = created.id; setActive(id); await refresh(); }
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
  return { token, setToken, account, setAccount, conversations, active, messages, draft, setDraft, mode, setMode, webTools, setWebTools, notice, setNotice, loading, sending, toolStatus, actions, setActions, documents, pins, setPins, projects, setProjects, newChat, open, send, rename, remove, upload, clearDocument, signOut, switchAccount, stop: () => request.current?.abort() };
}
export type WorkspaceState = ReturnType<typeof useWorkspace>;
