"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, apiFetch, apiRequest, isNetworkError, requestError } from "../../lib/api";
import { readChatStream } from "../../lib/stream";
import { rememberAccount } from "../../lib/accounts";
import { chatPath, currentChatId, pushBrowserUrl, replaceBrowserUrl } from "../../lib/app-url";
import { intendedPagePath, rememberIntendedPage, rememberLoginNotice } from "../../lib/auth";
import type { Account, Action, Conversation, Message, Mode, Project, WebSearchState } from "./types";

const json = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const defaultProjects: Project[] = [];
const CHAT_ORDER_STORAGE_KEY = "chatops_chat_order_by_group";
const CHAT_ORDER_GROUP_PATTERN = /^(recents|pinned|project:[A-Za-z0-9_-]{1,96})$/i;
export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
export type OrderByGroup = Record<string, number[]>;
type SessionStatus = "loading" | "authenticated" | "anonymous" | "unverified";

export interface MoveConversationResult {
  ok: boolean;
  changed: boolean;
  previousProjectId: string | null;
  stale?: boolean;
  fallback?: boolean;
  status?: number;
  errorMessage?: string;
}

function normalizeOrderByGroup(value: unknown): OrderByGroup {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const normalized: OrderByGroup = {};
  for (const [group, ids] of Object.entries(value as Record<string, unknown>)) {
    if (!CHAT_ORDER_GROUP_PATTERN.test(group) || !Array.isArray(ids)) continue;
    const uniqueIds = Array.from(
      new Set(
        ids.filter(
          (id): id is number =>
            typeof id === "number" && Number.isInteger(id) && id > 0,
        ),
      ),
    );
    normalized[group] = uniqueIds;
  }
  return normalized;
}

function readStoredChatOrder(): OrderByGroup {
  if (typeof window === "undefined") return {};
  try {
    return normalizeOrderByGroup(
      JSON.parse(window.localStorage.getItem(CHAT_ORDER_STORAGE_KEY) ?? "{}"),
    );
  } catch {
    return {};
  }
}

function mergeOrderByGroup(local: OrderByGroup, remote: OrderByGroup): OrderByGroup {
  const merged: OrderByGroup = { ...local };
  for (const [group, remoteIds] of Object.entries(remote)) {
    const localIds = merged[group] ?? [];
    if (!localIds.length) {
      merged[group] = remoteIds;
      continue;
    }
    const seen = new Set(localIds);
    const appended = remoteIds.filter((id) => !seen.has(id));
    merged[group] = appended.length ? [...localIds, ...appended] : localIds;
  }
  return merged;
}

function normalizeProjects(value: unknown): Project[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Project => {
      if (!item || typeof item !== "object") return false;
      const id = (item as { id?: unknown }).id;
      return (
        typeof id === "string" &&
        id.length > 0 &&
        id !== "chatops" &&
        id !== "personal"
      );
    })
    .map((project) => ({
      ...project,
      chat_ids: Array.isArray(project.chat_ids) ? project.chat_ids : [],
    }));
}

function isUnavailableMoveEndpoint(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 501)
  );
}

function isTransientSessionFailure(error: unknown): boolean {
  if (isNetworkError(error)) return true;
  return error instanceof ApiError && (error.status === 502 || error.status === 503 || error.status === 504);
}
function normalizeConversations(items: Conversation[]): Conversation[] {
  return items.map((item) => ({ ...item, projectId: item.projectId ?? null }));
}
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
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  // Read the stored token synchronously so the first render already knows the
  // session is being restored instead of flashing the logged-out workspace.
  const [token, setToken] = useState(readStoredToken);
  const [account, setAccount] = useState<Account | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef<Conversation[]>([]);
  conversationsRef.current = conversations;
  const [active, setActive] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>("DeepThink");
  const [webTools, setWebTools] = useState(false);
  const [selectedCustomModelId, setSelectedCustomModelId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  // Explicit auth lifecycle used by route guards. "unauthenticated" also covers
  // a retained token whose verification failed transiently (shown as
  // sessionStatus "unverified" so the user can retry without losing the URL).
  const [authStatus, setAuthStatusState] = useState<AuthStatus>("loading");
  const authStatusRef = useRef<AuthStatus>("loading");
  const [sessionUnverified, setSessionUnverified] = useState(false);
  const [sessionRetry, setSessionRetry] = useState(0);
  const [backendReachable, setBackendReachable] = useState(false);
  const hasRedirectedRef = useRef(false);
  const redirectTargetRef = useRef<string | null>(null);

  function setAuthStatus(next: AuthStatus) {
    authStatusRef.current = next;
    setAuthStatusState(next);
    if (next === "authenticated") {
      hasRedirectedRef.current = false;
      redirectTargetRef.current = null;
    }
  }

  const sessionStatus: SessionStatus =
    authStatus === "loading"
      ? "loading"
      : authStatus === "authenticated"
        ? "authenticated"
        : sessionUnverified && Boolean(token)
          ? "unverified"
          : "anonymous";
  const turnIdRef = useRef(0);
  const [sending, setSending] = useState(false);
  const [toolStatus, setToolStatus] = useState("");
  const [actions, setActions] = useState<Action[]>([]);
  const [documents, setDocuments] = useState<{ filename: string; chunks: number }[]>([]);
  const [pins, setPins] = useState<number[]>([]);
  const [projects, setProjects] = useState<Project[]>(defaultProjects);
  const [orderByGroup, setOrderByGroup] = useState<OrderByGroup>(readStoredChatOrder);
  const orderByGroupRef = useRef<OrderByGroup>(orderByGroup);
  orderByGroupRef.current = orderByGroup;
  const orderSyncControllers = useRef<Record<string, AbortController>>({});
  const orderSyncSequence = useRef<Record<string, number>>({});
  const orderSyncRevision = useRef<Record<string, number>>({});
  const moveVersions = useRef<Record<number, number>>({});
  const moveControllers = useRef<Record<number, AbortController>>({});
  const confirmedProjects = useRef<Map<number, string | null>>(new Map());
  const busy = useRef(false);
  const request = useRef<AbortController | null>(null);
  const sessionCheck = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const sessionGeneration = useRef(0);
  const restoredChat = useRef(false);
  const [metaOwner, setMetaOwner] = useState<number | null>(null);

  function persistOrderByGroup(next: OrderByGroup) {
    orderByGroupRef.current = next;
    setOrderByGroup(next);
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(CHAT_ORDER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* Storage may be blocked. */
    }
  }

  function clearChatOrderState(removeStoredOrder: boolean) {
    for (const controller of Object.values(orderSyncControllers.current)) {
      controller.abort();
    }
    orderSyncControllers.current = {};
    orderSyncSequence.current = {};
    orderSyncRevision.current = {};
    for (const controller of Object.values(moveControllers.current)) {
      controller.abort();
    }
    moveControllers.current = {};
    moveVersions.current = {};
    confirmedProjects.current.clear();
    orderByGroupRef.current = {};
    setOrderByGroup({});
    if (removeStoredOrder && typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(CHAT_ORDER_STORAGE_KEY);
      } catch {
        /* Storage may be blocked. */
      }
    }
  }

  function setChatOrderGroup(group: string, chatIds: number[]) {
    if (!CHAT_ORDER_GROUP_PATTERN.test(group)) return;
    const sanitized = Array.from(
      new Set(
        chatIds.filter(
          (id): id is number =>
            typeof id === "number" && Number.isInteger(id) && id > 0,
        ),
      ),
    );
    persistOrderByGroup({ ...orderByGroupRef.current, [group]: sanitized });
    if (!token) return;

    orderSyncControllers.current[group]?.abort();
    const sequence = (orderSyncSequence.current[group] ?? 0) + 1;
    orderSyncSequence.current[group] = sequence;
    const clientVersion = Math.max(
      Date.now(),
      (orderSyncRevision.current[group] ?? 0) + 1,
    );
    orderSyncRevision.current[group] = clientVersion;
    const controller = new AbortController();
    orderSyncControllers.current[group] = controller;
    const url = "/api/conversations/reorder";
    const body = { group, chatIds: sanitized, clientVersion };

    void apiRequest(url, token, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
      .catch((error: unknown) => {
        if (
          controller.signal.aborted ||
          orderSyncSequence.current[group] !== sequence
        ) {
          return;
        }
        const diagnostic = {
          url,
          method: "PATCH",
          body,
          status: error instanceof ApiError ? error.status : undefined,
          message: error instanceof Error ? error.message : String(error),
          response: error instanceof ApiError ? error.body : undefined,
        };
        const statusLabel =
          diagnostic.status !== undefined
            ? `HTTP ${diagnostic.status}`
            : "network error";
        if (isUnavailableMoveEndpoint(error)) {
          if (process.env.NODE_ENV !== "production") {
            console.warn(
              `[ChatOps] Chat reorder endpoint unavailable (${statusLabel}); keeping the order locally: ${diagnostic.message}`,
              diagnostic,
            );
          }
          return;
        }
        if (process.env.NODE_ENV !== "production") {
          console.error(
            `[ChatOps] Failed to sync chat order (${statusLabel}): ${diagnostic.message}`,
            diagnostic,
          );
        }
        setNotice(
          "Chat order saved in this browser, but server sync failed.",
        );
      })
      .finally(() => {
        if (orderSyncControllers.current[group] === controller) {
          delete orderSyncControllers.current[group];
        }
      });
  }

  function redirectTo(target: string): boolean {
    if (typeof window === "undefined") return false;
    if (authStatusRef.current === "loading") return false;
    const current = `${window.location.pathname}${window.location.search}`;
    const targetPath = target.split(/[?#]/)[0] || "/";
    if (current === target) return true;
    if (pathnameRef.current === target && targetPath === target) return true;
    if (targetPath === "/" && (pathnameRef.current === "/" || window.location.pathname === "/")) return true;
    if (hasRedirectedRef.current && redirectTargetRef.current === target) return false;
    hasRedirectedRef.current = true;
    redirectTargetRef.current = target;
    router.replace(target);
    return true;
  }
  useEffect(() => {
    if (!hasRedirectedRef.current) return;
    const target = redirectTargetRef.current;
    if (!target) return;
    const targetPath = target.split(/[?#]/)[0] || "/";
    if (pathname === targetPath) {
      hasRedirectedRef.current = false;
      redirectTargetRef.current = null;
    }
  }, [pathname]);
  function reset() { request.current?.abort("workspace-reset"); setMessages([]); setActive(undefined); setActions([]); setDocuments([]); setToolStatus(""); setDraft(""); }
  function signOut() {
    sessionGeneration.current += 1;
    sessionCheck.current = null;
    restoredChat.current = false;
    reset();
    clearChatOrderState(true);
    try { localStorage.removeItem("chatops_token"); } catch { /* Storage may be blocked. */ }
    try { sessionStorage.removeItem("chatops_accounts"); } catch { /* Storage may be blocked. */ }
    setToken(""); setAccount(null); setConversations([]); setPins([]); setProjects(defaultProjects); setLoading(false); setSessionUnverified(false); setAuthStatus("unauthenticated");
  }
  function handleInvalidSession(message = "Your session expired. Sign in again.") {
    const intended = intendedPagePath();
    rememberIntendedPage(intended);
    rememberLoginNotice(message);
    signOut();
    setNotice(message);
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      redirectTo(`/login?next=${encodeURIComponent(intended)}`);
    }
  }
  function retrySession() {
    if (!token) return;
    setNotice(""); setSessionUnverified(false); setAuthStatus("loading"); setLoading(true); setSessionRetry((n) => n + 1);
  }
  function report(error: unknown) {
    if (error instanceof ApiError && error.status === 401) handleInvalidSession();
    else setNotice(requestError(error));
  }
  async function refresh(signal?: AbortSignal) {
    const items = await apiRequest<Conversation[]>("/api/conversations", token, { signal });
    if (!signal?.aborted) setConversations(normalizeConversations(items));
  }
  function applyConversationTitle(id: number, title: string) {
    setConversations((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index === -1) return [{ id, title, projectId: null, updated_at: new Date().toISOString() }, ...current];
      if (current[index].title === title) return current;
      return current.map((item) => item.id === id ? { ...item, title } : item);
    });
  }
  async function moveConversationToProject(
    id: number,
    projectId: string | null,
  ): Promise<MoveConversationResult> {
    const current = conversationsRef.current.find((item) => item.id === id);
    const previousProjectId = current?.projectId ?? null;
    if (!current || previousProjectId === projectId) {
      return { ok: true, previousProjectId, changed: false };
    }

    const version = (moveVersions.current[id] ?? 0) + 1;
    moveVersions.current[id] = version;
    moveControllers.current[id]?.abort();
    if (!confirmedProjects.current.has(id)) {
      confirmedProjects.current.set(id, previousProjectId);
    }
    const confirmedProjectId = confirmedProjects.current.get(id) ?? previousProjectId;

    setConversations((items) =>
      items.map((item) => item.id === id ? { ...item, projectId } : item)
    );

    if (!token) {
      confirmedProjects.current.delete(id);
      return { ok: true, previousProjectId, changed: true, fallback: true };
    }

    const controller = new AbortController();
    moveControllers.current[id] = controller;
    const url = `/api/conversations/${id}`;
    const body = { projectId };
    try {
      await apiRequest(url, token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (moveControllers.current[id] === controller) {
        delete moveControllers.current[id];
      }
      if (moveVersions.current[id] !== version) {
        return { ok: true, previousProjectId, changed: true, stale: true };
      }
      confirmedProjects.current.delete(id);
      return { ok: true, previousProjectId, changed: true };
    } catch (error) {
      if (moveControllers.current[id] === controller) {
        delete moveControllers.current[id];
      }
      if (controller.signal.aborted || moveVersions.current[id] !== version) {
        return { ok: true, previousProjectId, changed: true, stale: true };
      }

      const status = error instanceof ApiError ? error.status : undefined;
      const detail = error instanceof Error ? error.message : String(error);
      const diagnostic = {
        url,
        method: "PATCH",
        body,
        status,
        message: detail,
        response: error instanceof ApiError ? error.body : undefined,
      };

      const statusLabel = status !== undefined ? `HTTP ${status}` : "network error";
      if (isUnavailableMoveEndpoint(error)) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(
            `[ChatOps] Move chat endpoint unavailable (${statusLabel}); keeping the change locally: ${detail}`,
            diagnostic,
          );
        }
        confirmedProjects.current.delete(id);
        return {
          ok: true,
          previousProjectId,
          changed: true,
          fallback: true,
          status,
          errorMessage: detail,
        };
      }

      if (process.env.NODE_ENV !== "production") {
        console.error(
          `[ChatOps] Failed to move chat (${statusLabel}): ${detail}`,
          diagnostic,
        );
      }
      confirmedProjects.current.delete(id);
      setConversations((items) =>
        items.map((item) => item.id === id ? { ...item, projectId: confirmedProjectId } : item)
      );
      report(error);
      return {
        ok: false,
        previousProjectId,
        changed: true,
        status,
        errorMessage: detail,
      };
    }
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
      reset(); clearChatOrderState(true); sessionGeneration.current += 1; sessionCheck.current = null; restoredChat.current = false;
      setAccount(null); setConversations([]); setPins([]); setProjects(defaultProjects); setToken(next);
      if (next) { setLoading(true); setSessionUnverified(false); setAuthStatus("loading"); }
      else { setLoading(false); setSessionUnverified(false); setAuthStatus("unauthenticated"); }
    };
    window.addEventListener("storage", storage);
    return () => { request.current?.abort(); window.removeEventListener("storage", storage); };
  }, []);
  useEffect(() => {
    if (!token) {
      sessionGeneration.current += 1;
      sessionCheck.current = null;
      setLoading(false);
      setSessionUnverified(false);
      setAuthStatus("unauthenticated");
      return;
    }
    const key = `${token}:${sessionRetry}`;
    // React StrictMode re-runs effects in development; reuse the same /me
    // request instead of checking the session twice on initial load.
    if (sessionCheck.current?.key === key) return;
    const generation = ++sessionGeneration.current;
    setLoading(true);
    setSessionUnverified(false);
    setAuthStatus("loading");
    const promise = (async () => {
      const retryDelays = [1500, 3000];
      for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
        if (sessionGeneration.current !== generation) return;
        try {
          const user = await apiRequest<Account>("/api/auth/me", token);
          if (sessionGeneration.current !== generation) return;
          setBackendReachable(true);
          setNotice((prev) => (prev === "Backend reconnecting..." ? "" : prev));
          setAccount(user);
          setSessionUnverified(false);
          setAuthStatus("authenticated");
          rememberAccount(user, token);
          try {
            const items = await apiRequest<Conversation[]>("/api/conversations", token);
            if (sessionGeneration.current !== generation) return;
            setConversations(normalizeConversations(items));
          } catch (error) {
            if (sessionGeneration.current !== generation) return;
            if (error instanceof ApiError && error.status === 401) handleInvalidSession();
            else setNotice(requestError(error));
          }
          if (sessionGeneration.current === generation) {
            // Keep the chat hydration skeleton up until the deep-linked
            // conversation has been requested, avoiding a flash of home at
            // /chat/<id>.
            setLoading(Boolean(currentChatId()) && !restoredChat.current);
          }
          return;
        } catch (error) {
          if (sessionGeneration.current !== generation) return;
          if (error instanceof ApiError && error.status === 401) {
            handleInvalidSession();
            if (sessionGeneration.current === generation) setLoading(false);
            return;
          }
          if (isTransientSessionFailure(error)) {
            setBackendReachable(false);
          }
          if (isNetworkError(error) && attempt < retryDelays.length) {
            setNotice("Backend reconnecting...");
            await new Promise((r) => window.setTimeout(r, retryDelays[attempt]));
            continue;
          }
          setSessionUnverified(true);
          setAuthStatus("unauthenticated");
          setNotice(requestError(error));
          if (sessionGeneration.current === generation) setLoading(false);
          return;
        }
      }
    })();
    sessionCheck.current = { key, promise };
  }, [token, sessionRetry]);
  useEffect(() => {
    if (!account) { setMetaOwner(null); return; }
    let cancelled = false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(`chatops_workspace_${account.id}`) ?? "null") as { pins?: number[]; projects?: Project[] } | null;
      setPins(Array.isArray(saved?.pins) ? saved.pins : []);
      setProjects(normalizeProjects(saved?.projects));
    } catch { setPins([]); setProjects(defaultProjects); }
    setMetaOwner(account.id);

    if (token) {
      void Promise.allSettled([
        apiRequest<number[]>("/api/workspace/pins", token),
        apiRequest<Project[]>("/api/workspace/projects", token),
        apiRequest<OrderByGroup>("/api/workspace/chat-order", token),
      ]).then(([pinsRes, projRes, orderRes]) => {
        if (cancelled) return;
        if (pinsRes.status === "fulfilled" && Array.isArray(pinsRes.value)) {
          setPins(pinsRes.value);
        }
        if (projRes.status === "fulfilled" && Array.isArray(projRes.value)) {
          setProjects(normalizeProjects(projRes.value));
        }
        if (orderRes.status === "fulfilled") {
          const remote = normalizeOrderByGroup(orderRes.value);
          const merged = mergeOrderByGroup(orderByGroupRef.current, remote);
          if (JSON.stringify(merged) !== JSON.stringify(orderByGroupRef.current)) {
            persistOrderByGroup(merged);
          }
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

  async function send(text = draft, onDelta?: (text: string) => void, regenerate = false, options?: { voice?: boolean; language?: string }): Promise<string> {
    if (!text.trim() && !regenerate || busy.current || loading) return "";
    if (!account || !token) { setNotice("Sign in to send messages and save conversations."); return ""; }
    busy.current = true; setSending(true); setNotice(""); setToolStatus(""); setActions([]);
    request.current?.abort();
    const myTurnId = ++turnIdRef.current;
    const controller = new AbortController(); request.current = controller;
    const previous = messages;
    const question = text.trim();
    const isVoice = Boolean(options?.voice);
    const effectiveMode = isVoice ? "Quick Answer" : mode;
    const webToolsSnapshot = webTools;
    const base = regenerate ? previous.slice(0, -1) : [...previous, { id: -1, role: "user" as const, content: question, metadata: { webToolsSnapshot } }];
    let webSearchState: WebSearchState | undefined;
    setMessages([...base, { id: -2, role: "assistant", content: "" }]);
    setDraft("");
    let answer = "";
    let completed = false;
    let pendingTitleId: number | undefined;
    let optimisticChat: Conversation | undefined;
    try {
      let responseLanguage: string | undefined;
      if (options?.language !== undefined) {
        responseLanguage = options.language === "auto" ? "auto" : options.language;
      } else {
        try {
          const langPrefs = JSON.parse(localStorage.getItem("chatops_languages") ?? "{}") as { chat?: string };
          if (langPrefs.chat && langPrefs.chat !== "auto") responseLanguage = langPrefs.chat;
        } catch { /* ignore */ }
      }
      const payload = regenerate
        ? { conversation_id: active, message_id: previous.at(-1)?.id, mode: effectiveMode, web_tools: webToolsSnapshot, response_language: responseLanguage, ...(selectedCustomModelId ? { custom_model_id: selectedCustomModelId } : {}) }
        : { message: question, conversation_id: active, mode: effectiveMode, web_tools: webToolsSnapshot, response_language: responseLanguage, ...(isVoice ? { voice: true } : {}), ...(selectedCustomModelId ? { custom_model_id: selectedCustomModelId } : {}) };
      const response = await apiFetch(`/api/chat/${regenerate ? "regenerate/stream" : "stream"}`, token, { ...json(payload), signal: controller.signal });
      await readChatStream(response, (event) => {
        if (controller.signal.aborted || turnIdRef.current !== myTurnId) return;
        if (event.type === "search_start") {
          webSearchState = { active: true, query: event.query, sources: [], done: false };
          setMessages([...base, { id: -2, role: "assistant", content: answer, webSearch: webSearchState }]);
        }
        if (event.type === "source_found" && event.source) {
          const prevSources = webSearchState?.sources ?? [];
          const nextSources = [...prevSources.filter((s) => s.id !== event.source!.id), event.source];
          webSearchState = { active: true, query: webSearchState?.query, sources: nextSources, done: false };
          setMessages([...base, { id: -2, role: "assistant", content: answer, webSearch: webSearchState }]);
        }
        if (event.type === "source_status" && event.id !== undefined && event.status && webSearchState) {
          webSearchState = {
            ...webSearchState,
            sources: webSearchState.sources.map((s) =>
              s.id === event.id ? { ...s, status: event.status! } : s
            ),
          };
          setMessages([...base, { id: -2, role: "assistant", content: answer, webSearch: webSearchState }]);
        }
        const chunk = event.delta ?? event.token;
        if (chunk) {
          answer += chunk; onDelta?.(chunk);
          if (webSearchState && !webSearchState.done) {
            webSearchState = { ...webSearchState, done: true };
          }
          setMessages([...base, { id: -2, role: "assistant", content: answer, ...(webSearchState ? { webSearch: webSearchState } : {}) }]);
        }
        if (event.type === "tool_start") setToolStatus(`Using ${event.name?.replace(/_/g, " ")}…`);
        if (event.type === "tool_result") {
          setToolStatus("");
          if (webSearchState) {
            webSearchState = { ...webSearchState, done: true };
            setMessages([...base, { id: -2, role: "assistant", content: answer, webSearch: webSearchState }]);
          }
          const action = event.result?.action;
          if (action && typeof action === "object" && "name" in action && "args" in action) setActions((current) => [...current, action as Action]);
        }
        if (event.type === "completed" && event.conversation_id && event.message_id) {
          completed = true; answer = event.response ?? answer;
          if (webSearchState) webSearchState = { ...webSearchState, done: true };
          const completedId = event.conversation_id;
          setActive(completedId);
          if (typeof window !== "undefined" && currentChatId() !== completedId) {
            replaceBrowserUrl(chatPath(completedId));
          }
          const savedBase = regenerate ? base : [...previous, { id: event.user_message_id ?? -1, role: "user" as const, content: question, metadata: { webToolsSnapshot } }];
          setMessages([...savedBase, { id: event.message_id, role: "assistant", content: answer, ...(webSearchState ? { webSearch: webSearchState } : {}) }]);
          const shownTitle = event.title || (regenerate ? undefined : fallbackConversationTitle(question));
          if (shownTitle) {
            applyConversationTitle(completedId, shownTitle);
            optimisticChat = { id: completedId, title: shownTitle, projectId: null };
            if (!regenerate && event.title_pending) pendingTitleId = completedId;
          }
        }
      });
      if (isVoice) {
        void refresh(controller.signal).catch(() => {});
      } else {
        try { await refresh(controller.signal); }
        catch { if (!controller.signal.aborted) setNotice("Your reply was saved, but history could not be refreshed. Reload to try again."); }
      }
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
  function switchAccount(next: string) { if (busy.current) return; reset(); clearChatOrderState(true); setAccount(null); setConversations([]); setPins([]); setProjects(defaultProjects); localStorage.setItem("chatops_token", next); setToken(next); }
  return { token, setToken, account, setAccount, authStatus, sessionStatus, retrySession, backendReachable, setBackendReachable, conversations, active, setActive, refresh, applyConversationTitle, moveConversationToProject, orderByGroup, setChatOrderGroup, messages, setMessages, draft, setDraft, mode, setMode, webTools, setWebTools, selectedCustomModelId, setSelectedCustomModelId, notice, setNotice, loading, sending, toolStatus, actions, setActions, documents, pins, setPins, projects, setProjects, newChat, open, send, rename, remove, upload, clearDocument, signOut, switchAccount, stop: () => { turnIdRef.current += 1; request.current?.abort(); } };
}
export type WorkspaceState = ReturnType<typeof useWorkspace>;
