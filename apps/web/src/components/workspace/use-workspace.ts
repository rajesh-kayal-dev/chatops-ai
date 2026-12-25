"use client";
import { useEffect, useRef, useState } from "react";
import { ApiError, apiFetch, apiRequest, requestError } from "../../lib/api";
import { readChatStream } from "../../lib/stream";
import { rememberAccount } from "../../lib/accounts";
import type { Account, Action, Conversation, GeneratedImageItem, ImageFailureInfo, Message, Mode, Project } from "./types";
import type { ImageModelChoice } from "./image-generation";

const json = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const IMAGE_UNAVAILABLE_MESSAGE = "Image abhi nahi ban paayi. Dobara try karein ya dusra model chunein.";
const IMAGE_QUOTA_MESSAGE = "Abhi image ki request limit poori ho gayi hai. Thodi der baad dobara try karein ya dusra model chunein.";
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
  const temporaryId = useRef(-100);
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

  function setChatUrl(id?: number) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("chat", String(id));
    else url.searchParams.delete("chat");
    window.history.replaceState(window.history.state, "", url);
  }
  function newChat() { if (busy.current) return; reset(); setChatUrl(); setLoading(false); setNotice(""); }
  async function open(id: number) {
    if (busy.current) return;
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setNotice("");
    try {
      const detail = await apiRequest<Conversation & { messages: Message[]; documents: { filename: string; chunks: number }[] }>(`/api/chats/${id}`, token, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setChatUrl(id); setActive(id); setActions([]);
      setMessages(detail.messages);
      setDocuments(detail.documents ?? []);
    } catch (error) { if (!controller.signal.aborted) report(error); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }

  const restored = useRef(false);
  useEffect(() => {
    if (!account || restored.current) return;
    restored.current = true;
    const id = Number(new URL(window.location.href).searchParams.get("chat"));
    if (Number.isSafeInteger(id) && id > 0) void open(id);
  }, [account, open]);

  async function sendImage(prompt: string, model: ImageModelChoice, retryId?: number): Promise<string> {
    if (!prompt.trim() || busy.current || loading) return "";
    if (!account || !token) { setNotice("Sign in to generate images."); return ""; }
    busy.current = true; setSending(true); setNotice(""); setDraft("");
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const userId = temporaryId.current--;
    const loaderId = retryId ?? temporaryId.current--;
    setMessages((current) => retryId !== undefined ? current.map((item) => item.id === retryId
      ? { ...item, kind: undefined, content: "", metadata: null, imageProgress: 0 } : item) : [...current,
      { id: userId, role: "user", content: prompt },
      { id: loaderId, role: "assistant", content: "", imageProgress: 0 },
    ]);
    let completed = false;
    try {
      const job = await apiRequest<{ jobId: string; conversationId: number; title: string }>("/api/images/generate", token, {
        ...json({ prompt, model, conversation_id: active, retry_message_id: retryId && retryId > 0 ? retryId : undefined }), signal: controller.signal,
      });
      if (job.conversationId) {
        setActive(job.conversationId); setChatUrl(job.conversationId);
        applyConversationTitle(job.conversationId, job.title);
      }
      const response = await apiFetch(`/api/images/jobs/${encodeURIComponent(job.jobId)}/events`, token, { signal: controller.signal });
      if (!response.body) throw new Error("Could not connect to image progress stream.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n"); buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const data = chunk.split("\n").find((line) => line.startsWith("data: "));
          if (!data) continue;
          const event = JSON.parse(data.slice(6)) as {
            type: string; progress?: number; image?: GeneratedImageItem; error?: Omit<ImageFailureInfo, "prompt" | "model">;
            conversationId?: number; title?: string; messageId?: number;
          };
          if (event.type === "progress" && typeof event.progress === "number") {
            const progress = Math.max(0, Math.min(100, event.progress));
            setMessages((current) => current.map((message) => message.id === loaderId
              ? { ...message, imageProgress: Math.max(message.imageProgress ?? 0, progress) } : message));
          } else if (event.type === "done" && event.image && event.conversationId) {
            completed = true;
            const image = event.image;
            setMessages((current) => current.map((message) => message.id === loaderId
              ? { ...message, id: event.messageId ?? message.id, imageProgress: undefined, kind: "image", metadata: null, image } : message));
            setActive(event.conversationId);
            setChatUrl(event.conversationId);
            if (event.title) applyConversationTitle(event.conversationId, event.title);
          } else if (event.type === "error") {
            completed = true;
            const failure = event.error ?? { code: "IMAGE_UNAVAILABLE" as const, message: IMAGE_UNAVAILABLE_MESSAGE, retryable: true };
            setMessages((current) => current.map((message) => message.id === loaderId
              ? { ...message, id: event.messageId ?? message.id, imageProgress: undefined, kind: "error", content: failure.message, metadata: { imageError: { ...failure, prompt, model } } } : message));
          }
        }
      }
      if (!completed) throw new Error("Image generation stream ended before completion.");
      try { await refresh(controller.signal); } catch { /* The image is already saved. */ }
    } catch (error) {
      if (controller.signal.reason !== "workspace-reset" && !completed) {
        const quota = error instanceof ApiError && error.status === 429;
        const failure: ImageFailureInfo = { code: quota ? "QUOTA_LIMIT" : "IMAGE_UNAVAILABLE", message: quota ? IMAGE_QUOTA_MESSAGE : IMAGE_UNAVAILABLE_MESSAGE, retryable: true, prompt, model };
        setMessages((current) => current.map((item) => item.id === loaderId
          ? { ...item, imageProgress: undefined, kind: "error", content: failure.message, metadata: { imageError: failure } } : item));
      }
    } finally { busy.current = false; setSending(false); }
    return "";
  }

  async function send(text = draft, onDelta?: (text: string) => void, regenerate = false): Promise<string> {
    if (!text.trim() && !regenerate || busy.current || loading) return "";
    if (!account || !token) { setNotice("Sign in to send messages and save conversations."); return ""; }
    busy.current = true; setSending(true); setNotice(""); setToolStatus(""); setActions([]);
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const previous = messages;
    const question = text.trim();
    const userId = temporaryId.current--;
    const assistantId = temporaryId.current--;
    setMessages((current) => regenerate
      ? current.map((message, index) => index === current.length - 1 ? { ...message, content: "" } : message)
      : [...current, { id: userId, role: "user", content: question }, { id: assistantId, role: "assistant", content: "" }]);
    const replyId = regenerate ? previous.at(-1)?.id : assistantId;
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
        if (event.type === "conversation" && event.conversation_id && event.title) {
          setActive(event.conversation_id); setChatUrl(event.conversation_id);
          applyConversationTitle(event.conversation_id, event.title);
        }
        if (event.delta) {
          answer += event.delta; onDelta?.(event.delta);
          setMessages((current) => current.map((message) => message.id === replyId ? { ...message, content: answer } : message));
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
          setChatUrl(completedId);
          setMessages((current) => current.map((message) => message.id === replyId
            ? { ...message, id: event.message_id!, content: answer, kind: event.kind ?? "text" } : message));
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
      if (!completed) {
        if (regenerate) setMessages((current) => current.map((item) => item.id === replyId ? previous.at(-1) ?? item : item));
        else setMessages((current) => current.map((item) => item.id === replyId
          ? { ...item, kind: "error", content: "Chat could not be completed. Please try again." } : item));
      }
      if (controller.signal.aborted) setNotice("Generation stopped. Check history before retrying.");
      else if (error instanceof ApiError) report(error);
      else if (regenerate) setNotice(requestError(error));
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
  return { token, setToken, account, setAccount, conversations, active, messages, draft, setDraft, mode, setMode, webTools, setWebTools, notice, setNotice, loading, sending, toolStatus, actions, setActions, documents, pins, setPins, projects, setProjects, newChat, open, send, sendImage, rename, remove, upload, clearDocument, signOut, switchAccount, stop: () => request.current?.abort() };
}
export type WorkspaceState = ReturnType<typeof useWorkspace>;
