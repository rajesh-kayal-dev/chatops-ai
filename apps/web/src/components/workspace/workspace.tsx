"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import { AgentModal, type AgentMode } from "../agent-modal";
import { useWorkspace } from "./use-workspace";
import { Sidebar } from "./sidebar";
import { UserAvatar } from "./user-avatar";
import { GlobalSearch } from "./global-search";
import { Plugins } from "./plugins";
import { ApiView } from "./api-view";
import { InboxView } from "./inbox-view";
import { AuthModal } from "./auth-modal";
import { Settings } from "./settings";
import { VoiceMode } from "./voice-mode";
import { CreateProjectModal } from "./create-project-modal";
import { AddModelModal, type CustomModelRecord } from "./add-model-modal";
import { PromptComposer } from "./composer";
import {
  CapabilitiesFooter,
  type CapAction,
  type InfoModalType,
} from "./capabilities-footer";
import { Overlay } from "./overlay";
import { apiRequest, isNetworkError, requestError } from "../../lib/api";
import { chatIdFromHref, chatPath, currentChatId, pushBrowserUrl, replaceBrowserUrl } from "../../lib/app-url";
import {
  clearIntendedPage,
  exchangeGoogleCode,
  readIntendedPage,
  takeLoginNotice,
} from "../../lib/auth";
import { ActionCard, Message } from "./message";
import type { Project } from "./types";
import { Announcement } from "./announcement";
import { Suggestions } from "./suggestions";
import { SnowfallBackground } from "./snowfall-background";
import { SantaShowcase } from "./santa-popup";
import { usePwaInstall } from "../pwa/pwa-manager";
import {
  ImagePreviewPanel,
  type GeneratedImageItem,
  type ImageModelChoice,
  type ImageModelsConfig,
} from "./image-generation";

const SETTINGS_RETURN_KEY = "chatops_settings_return";

const INFO_CONTENT: Record<InfoModalType, { title: string; body: string }> = {
  about: {
    title: "About ChatOps",
    body: "ChatOps is a calm, unified AI workspace for chat, agentic workflows, code generation, plugins, and voice.",
  },
  terms: {
    title: "Terms of Use",
    body: "Use ChatOps responsibly in accordance with your workspace policies and applicable laws.",
  },
  privacy: {
    title: "Privacy Policy",
    body: "Your conversations, projects, and connected plugin tokens remain scoped to your authenticated ChatOps account.",
  },
  cookies: {
    title: "Cookies",
    body: "ChatOps uses local storage and essential session tokens to preserve your theme, drafts, and signed-in workspace.",
  },
};

function WorkspaceHydrationSkeleton({ authStatus }: { authStatus: string }) {
  return (
    <main
      className="workspace-loader-screen workspace-hydration-screen"
      role="status"
      aria-live="polite"
      data-auth-status={authStatus}
    >
      <div className="workspace-hydration-skeleton" aria-hidden="true">
        <aside className="workspace-hydration-sidebar">
          <span className="workspace-skeleton-block workspace-skeleton-logo" />
          <span className="workspace-skeleton-block workspace-skeleton-nav" />
          <span className="workspace-skeleton-block workspace-skeleton-nav short" />
          <span className="workspace-skeleton-block workspace-skeleton-nav" />
          <span className="workspace-skeleton-block workspace-skeleton-nav wide" />
        </aside>
        <section className="workspace-hydration-main">
          <div className="workspace-hydration-topbar">
            <span className="workspace-skeleton-block workspace-skeleton-pill" />
          </div>
          <div className="workspace-hydration-chat">
            <span className="workspace-skeleton-block workspace-skeleton-title" />
            <span className="workspace-skeleton-block workspace-skeleton-line" />
            <span className="workspace-skeleton-block workspace-skeleton-line short" />
            <span className="workspace-skeleton-block workspace-skeleton-bubble" />
            <span className="workspace-skeleton-block workspace-skeleton-line" />
          </div>
          <div className="workspace-hydration-composer">
            <span className="workspace-skeleton-block workspace-skeleton-composer-box" />
          </div>
        </section>
      </div>
      <div className="workspace-loader">
        <span className="workspace-loader-spinner" aria-hidden="true" />
        <span>Loading workspace…</span>
      </div>
    </main>
  );
}

export function Workspace() {
  const router = useRouter();
  const pathname = usePathname();
  const w = useWorkspace();
  const [sidebar, setSidebar] = useState(false);
  const [view, setView] = useState<"chat" | "api" | "plugins" | "inbox">("chat");
  const [settings, setSettings] = useState(() => pathname === "/settings");
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "register" | null>(
    () => (pathname === "/login" ? "login" : null)
  );
  const [getAppsOpen, setGetAppsOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [voice, setVoice] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [chatAgentMode, setChatAgentMode] = useState<AgentMode>("chat");
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [generateImage, setGenerateImage] = useState(false);
  const [imageModelChoice, setImageModelChoice] = useState<ImageModelChoice>("auto");
  const [imageModels, setImageModels] = useState<ImageModelsConfig | null>(null);
  const [previewImage, setPreviewImage] = useState<GeneratedImageItem | null>(null);
  const [openModelMenuSignal, setOpenModelMenuSignal] = useState(0);
  const [addModelOpen, setAddModelOpen] = useState(false);
  const [customModels, setCustomModels] = useState<CustomModelRecord[]>([]);
  const [serverFreeAiModels, setServerFreeAiModels] = useState<CustomModelRecord[]>([]);
  const [infoModal, setInfoModal] = useState<InfoModalType | null>(null);
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState<"dark" | "light" | "system">("dark");
  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">("dark");
  const { installed: pwaInstalled, promptInstall } = usePwaInstall();
  const end = useRef<HTMLDivElement>(null);
  const chatStreamRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const authStatusRef = useRef(w.authStatus);
  authStatusRef.current = w.authStatus;
  const hasRedirectedRef = useRef(false);
  const redirectTargetRef = useRef<string | null>(null);
  const pendingRedirectRef = useRef<string | null>(null);
  const skipAuthCloseRedirectRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2400);
  }, []);

  function navigateWorkspace(target: string): boolean {
    if (typeof window === "undefined") return false;
    if (authStatusRef.current === "loading") {
      pendingRedirectRef.current = target;
      return false;
    }
    const current = `${window.location.pathname}${window.location.search}`;
    const currentPath = pathnameRef.current || window.location.pathname;
    const targetPath = target.split(/[?#]/)[0] || "/";
    if (current === target) return true;
    if (targetPath === "/" && currentPath === "/") return true;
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

  useEffect(() => {
    if (w.authStatus === "loading") return;
    const target = pendingRedirectRef.current;
    if (!target) return;
    pendingRedirectRef.current = null;
    navigateWorkspace(target);
  }, [w.authStatus, pathname]);

  function openSettings() {
    if (typeof window !== "undefined" && window.location.pathname !== "/settings") {
      try {
        sessionStorage.setItem(
          SETTINGS_RETURN_KEY,
          `${window.location.pathname}${window.location.search}`
        );
      } catch {
        /* Storage may be blocked. */
      }
      pushBrowserUrl(`/settings${window.location.search}`);
    }
    setSettings(true);
  }

  function closeSettings() {
    setSettings(false);
    if (typeof window === "undefined" || window.location.pathname !== "/settings") return;
    let returnTo = "/";
    try {
      returnTo = sessionStorage.getItem(SETTINGS_RETURN_KEY) || "/";
      sessionStorage.removeItem(SETTINGS_RETURN_KEY);
    } catch {
      /* Storage may be blocked. */
    }
    replaceBrowserUrl(returnTo);
    const id = chatIdFromHref(returnTo);
    if (id && w.active !== id && w.sessionStatus === "authenticated") {
      void w.open(id, { syncUrl: false });
    }
  }

  function finishAuthNavigation(includeSavedReturn: boolean) {
    if (typeof window === "undefined") return;
    const current = `${window.location.pathname}${window.location.search}`;
    const onLoginRoute = window.location.pathname === "/login";
    const target =
      onLoginRoute || includeSavedReturn ? readIntendedPage() : current;
    clearIntendedPage();
    if (onLoginRoute || target !== current) {
      navigateWorkspace(target);
    }
  }

  const runImageGeneration = useCallback(
    async (
      prompt: string,
      model: ImageModelChoice,
      loaderId: number,
      retryErrorMessageId?: number,
      userTempId?: number
    ): Promise<void> => {
      try {
        const res = await apiRequest<{
          jobId: string;
          conversationId: number;
          title: string;
          userMessageId: number;
          userCreatedAt?: string;
        }>("/api/images/generate", w.token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt,
            model,
            ...(w.active ? { conversationId: w.active } : {}),
          }),
        });

        w.setActive(res.conversationId);
        if (typeof window !== "undefined" && currentChatId() !== res.conversationId) {
          replaceBrowserUrl(chatPath(res.conversationId));
        }
        w.applyConversationTitle(res.conversationId, res.title);
        if (userTempId) {
          w.setMessages((prev) =>
            prev.map((m) =>
              m.id === userTempId
                ? {
                  ...m,
                  id: res.userMessageId,
                  ...(res.userCreatedAt ? { created_at: res.userCreatedAt } : {}),
                }
                : m
            )
          );
        }

        const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
        const sseRes = await fetch(
          `${baseUrl}/api/images/jobs/${encodeURIComponent(res.jobId)}/events`,
          { headers: { Authorization: `Bearer ${w.token}` }, credentials: "include" }
        );
        if (!sseRes.ok || !sseRes.body) {
          throw new Error("The image could not be created. Try again or select a different model.");
        }
        const reader = sseRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const chunk of parts) {
            const dataLine = chunk.split("\n").find((l) => l.startsWith("data: "));
            if (!dataLine) continue;
            const payload = JSON.parse(dataLine.slice(6)) as {
              type: "progress" | "done" | "error";
              progress?: number;
              stage?: string;
              image?: GeneratedImageItem;
              error?: string;
              code?: string;
              retryable?: boolean;
              prompt?: string;
              messageId?: number;
            };
            if (payload.type === "progress") {
              w.setMessages((prev) =>
                prev.map((m) =>
                  m.id === loaderId
                    ? {
                      ...m,
                      progress: payload.progress ?? 10,
                      stage: payload.stage ?? "Creating image",
                    }
                    : m
                )
              );
            } else if (payload.type === "done" && payload.image) {
              w.setMessages((prev) =>
                prev.map((m) => {
                  if (m.id === loaderId) {
                    return {
                      id: payload.messageId ?? loaderId,
                      role: "assistant",
                      content: prompt,
                      kind: "image",
                      image_id: payload.image!.id,
                      image: payload.image!,
                    };
                  }
                  if (retryErrorMessageId && m.id === retryErrorMessageId) {
                    return {
                      ...m,
                      metadata: { ...(m.metadata ?? {}), retried: true },
                    };
                  }
                  return m;
                })
              );
            } else if (payload.type === "error") {
              w.setMessages((prev) =>
                prev.map((m) =>
                  m.id === loaderId
                    ? {
                      id: payload.messageId ?? loaderId,
                      role: "assistant",
                      content:
                        payload.error ??
                        "The image could not be created. Try again or select a different model.",
                      kind: "error",
                      metadata: {
                        code: payload.code ?? "IMAGE_UNAVAILABLE",
                        retryable: payload.retryable ?? true,
                        prompt: payload.prompt ?? prompt,
                      },
                    }
                    : m
                )
              );
            }
          }
        }
      } catch {
        w.setMessages((prev) =>
          prev.map((m) =>
            m.id === loaderId
              ? {
                ...m,
                role: "assistant",
                content:
                  "The image could not be created. Try again or select a different model.",
                kind: "error",
                metadata: {
                  code: "IMAGE_UNAVAILABLE",
                  retryable: true,
                  prompt,
                },
              }
              : m
          )
        );
      }
    },
    [w]
  );

  const handleSend = useCallback(
    async (text?: string): Promise<string> => {
      const prompt = (text ?? w.draft).trim();
      if (!generateImage || !prompt) {
        return await w.send(text);
      }
      if (!w.token) {
        setAuthModalMode("login");
        return "";
      }
      const now = Date.now();
      const userMsgId = now;
      const loaderId = now + 1;
      w.setDraft("");
      w.setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: "user",
          content: prompt,
          kind: "text",
          created_at: new Date().toISOString(),
        },
        {
          id: loaderId,
          role: "assistant",
          content: prompt,
          kind: "image-loading",
          progress: 8,
          stage: "Creating image",
          created_at: new Date().toISOString(),
        },
      ]);
      await runImageGeneration(prompt, imageModelChoice, loaderId, undefined, userMsgId);
      return "";
    },
    [generateImage, imageModelChoice, runImageGeneration, w]
  );

  const handleRetryImage = useCallback(
    (errorMessageId: number, prompt: string, modelOverride?: "cloudflare") => {
      const now = Date.now();
      const userMsgId = now;
      const loaderId = now + 1;
      const modelToUse = modelOverride ?? imageModelChoice;
      w.setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: "user",
          content: prompt,
          kind: "text",
          created_at: new Date().toISOString(),
        },
        {
          id: loaderId,
          role: "assistant",
          content: prompt,
          kind: "image-loading",
          progress: 8,
          stage: "Creating image",
          created_at: new Date().toISOString(),
        },
      ]);
      void runImageGeneration(prompt, modelToUse, loaderId, errorMessageId);
    },
    [imageModelChoice, runImageGeneration, w]
  );

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [w.messages]);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;
    const loadImageModels = async (attempt: number) => {
      try {
        const cfg = await apiRequest<ImageModelsConfig>("/api/images/models", "");
        if (cancelled) return;
        w.setBackendReachable(true);
        w.setNotice((prev) => (prev === "Backend reconnecting..." ? "" : prev));
        if (cfg && typeof cfg.gemini === "string" && typeof cfg.cloudflare === "string") {
          setImageModels(cfg);
        }
      } catch (err) {
        if (cancelled) return;
        if (isNetworkError(err) && attempt === 0) {
          w.setNotice((prev) => prev || "Backend reconnecting...");
          retryTimer = window.setTimeout(() => {
            if (!cancelled) void loadImageModels(1);
          }, 2000);
        }
      }
    };
    void loadImageModels(0);
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!w.token || !w.backendReachable) {
      if (!w.token) setCustomModels([]);
      return;
    }
    let cancelled = false;
    void apiRequest<CustomModelRecord[]>("/api/workspace/custom-models", w.token)
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setCustomModels(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [w.token, w.backendReachable]);

  useEffect(() => {
    if (!w.backendReachable) return;
    let cancelled = false;
    void apiRequest<CustomModelRecord[]>("/api/workspace/freeai-models", "")
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setServerFreeAiModels(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [w.backendReachable]);

  const mergedCustomModels = (() => {
    const seen = new Set<string>();
    const combined: CustomModelRecord[] = [];
    for (const m of [...customModels, ...serverFreeAiModels]) {
      const key = `${m.provider}:${m.model_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(m);
    }
    return combined;
  })();

  useEffect(() => {
    if (pathname === "/login") setAuthModalMode((mode) => mode ?? "login");
    if (pathname === "/settings") setSettings(true);
  }, [pathname]);

  useEffect(() => {
    const notice = takeLoginNotice();
    if (notice) w.setNotice(notice);
  }, []);

  useEffect(() => {
    setSidebar(window.matchMedia("(min-width: 901px)").matches);
    const savedTheme = localStorage.getItem("chatops_theme");
    if (
      savedTheme === "light" ||
      savedTheme === "dark" ||
      savedTheme === "system"
    ) {
      setTheme(savedTheme);
    }

    const params = new URLSearchParams(window.location.search);
    const authCode = params.get("auth_code");
    const authError = params.get("auth_error");
    if (authCode || authError) {
      params.delete("auth_code");
      params.delete("auth_error");
      const query = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
      );
    }
    if (authError) {
      showToast(
        authError === "google_denied"
          ? "Google sign-in was cancelled."
          : authError
      );
    } else if (authCode) {
      void exchangeGoogleCode(authCode)
        .then((session) => {
          w.setToken(session.access_token);
          w.setAccount(session.user);
          showToast("Signed in with Google");
          finishAuthNavigation(true);
        })
        .catch((err) => {
          showToast(requestError(err));
        });
    }
  }, []);

  useEffect(() => {
    const apply = () => {
      const actual: "dark" | "light" =
        theme === "system"
          ? window.matchMedia("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark"
          : theme;
      document.documentElement.dataset.theme = actual;
      setResolvedTheme(actual);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute(
          "content",
          actual === "light" ? "#f7f6f2" : "#181816"
        );
      }
    };
    apply();
    try {
      localStorage.setItem("chatops_theme", theme);
    } catch {
      /* Storage may be disabled. */
    }
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  // Dynamic browser tab title based on active view, modal, or conversation
  useEffect(() => {
    const activeChatTitle = w.active
      ? w.conversations.find((item) => item.id === w.active)?.title?.trim()
      : "";

    let pageTitle = "ChatOps";
    if (voice) {
      pageTitle = "Voice Mode";
    } else if (settings) {
      pageTitle = "Settings";
    } else if (accountModalOpen) {
      pageTitle = "Account";
    } else if (view === "plugins") {
      pageTitle = "Plugins";
    } else if (view === "api") {
      pageTitle = "API";
    } else if (view === "inbox") {
      pageTitle = "Inbox";
    } else if (activeChatTitle) {
      pageTitle = activeChatTitle;
    } else if (w.messages.length > 0) {
      pageTitle = "New Chat";
    }

    document.title = pageTitle;
  }, [accountModalOpen, settings, view, voice, w.active, w.conversations, w.messages.length]);

  // Listen for chatops:open-agent-modal & chatops:agent-modal-result
  useEffect(() => {
    const onOpenAgent = () => setAgentModalOpen(true);
    const onAgentResult = (event: Event) => {
      const accepted = Boolean(
        (event as CustomEvent<{ accepted?: boolean }>).detail?.accepted
      );
      if (accepted) {
        setChatAgentMode("agent");
        showToast("Agent mode enabled");
      } else {
        setChatAgentMode("chat");
      }
    };
    window.addEventListener("chatops:open-agent-modal", onOpenAgent);
    window.addEventListener("chatops:agent-modal-result", onAgentResult);
    return () => {
      window.removeEventListener("chatops:open-agent-modal", onOpenAgent);
      window.removeEventListener("chatops:agent-modal-result", onAgentResult);
    };
  }, [showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      } else if (event.key === "Escape") {
        if (searchOpen) setSearchOpen(false);
        else if (agentModalOpen) {
          setAgentModalOpen(false);
          window.dispatchEvent(
            new CustomEvent("chatops:agent-modal-result", {
              detail: { accepted: false },
            })
          );
        } else if (projectModalOpen) setProjectModalOpen(false);
        else if (infoModal) setInfoModal(null);
        else setSidebar(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, agentModalOpen, projectModalOpen, infoModal]);

  function focusComposer() {
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      document
        .querySelector<HTMLTextAreaElement>(".workspace-composer textarea")
        ?.focus();
    }, 350);
  }

  function handleCapAction(action: CapAction) {
    switch (action) {
      case "top":
        focusComposer();
        break;
      case "build":
        w.setDraft(
          "Build a warm editorial bakery landing page with a menu section, daily specials, and an order form."
        );
        focusComposer();
        break;
      case "agent":
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.dispatchEvent(new CustomEvent("chatops:open-agent-modal"));
        break;
      case "image":
        setGenerateImage(true);
        focusComposer();
        showToast("Generate image enabled");
        break;
      case "plugins":
        setView("plugins");
        setSidebar(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        break;
      case "api":
        setView("api");
        setSidebar(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        break;
      case "models":
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.setTimeout(() => {
          setOpenModelMenuSignal((n) => n + 1);
        }, 320);
        break;
      case "voice":
        setVoice(true);
        break;
      case "apps":
        setGetAppsOpen(true);
        break;
      case "github":
        setGithubOpen(true);
        break;
    }
  }

  const onChatDeepLink = /^\/chat\/\d+\/?$/.test(pathname);
  const isEmptyHome =
    !w.messages.length &&
    !(w.loading && w.account) &&
    !(onChatDeepLink && w.sessionStatus === "unverified");

  if (w.authStatus === "loading") {
    return <WorkspaceHydrationSkeleton authStatus={w.authStatus} />;
  }

  return (
    <main
      className={`workspace-app ${sidebar ? "sidebar-open" : ""}`}
      data-auth-status={w.authStatus}
    >
      {sidebar && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebar(false)}
        />
      )}
      <Sidebar
        state={w}
        resolvedTheme={resolvedTheme}
        activeView={view}
        isOpen={sidebar}
        onExpand={() => setSidebar(true)}
        close={() => setSidebar(false)}
        onSearch={() => setSearchOpen(true)}
        onNewChat={() => setView("chat")}
        onApi={() => setView("api")}
        onPlugins={() => setView("plugins")}
        onInbox={() => setView("inbox")}
        onOpenAuth={() => setAuthModalMode("login")}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenSettings={openSettings}
        onOpenGetApps={() => setGetAppsOpen(true)}
        onOpenGitHub={() => setGithubOpen(true)}
        onOpenInfo={(info) => setInfoModal(info)}
        onCreateProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onEditProject={(project) => {
          setEditingProject(project);
          setProjectModalOpen(true);
        }}
      />
      <section className="workspace-main">
        <SnowfallBackground theme={resolvedTheme} />
        <SantaShowcase sidebarOpen={sidebar} />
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
                src={
                  resolvedTheme === "light"
                    ? "/assets/chatops-logo-light.svg"
                    : "/assets/chatops-logo.svg"
                }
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
          {w.sessionStatus === "anonymous" && (
            <nav className="topbar-auth" aria-label="Account">
              <button
                type="button"
                className="topbar-login"
                onClick={() => setAuthModalMode("login")}
              >
                Log in
              </button>
              <button
                type="button"
                className="topbar-signup"
                onClick={() => setAuthModalMode("register")}
              >
                Sign up for free
              </button>
            </nav>
          )}
        </header>

        {view === "api" ? (
          <ApiView
            token={w.token}
            resolvedTheme={resolvedTheme}
            onBack={() => setView("chat")}
            onRequireAuth={() => setAuthModalMode("login")}
            onToast={showToast}
          />
        ) : view === "inbox" ? (
          <InboxView token={w.token} onBack={() => setView("chat")} />
        ) : view === "plugins" ? (
          <Plugins
            token={w.token}
            back={() => setView("chat")}
            onOpenAuth={() => setAuthModalMode("login")}
          />
        ) : (
          <>
            <div
              className={`chat-workspace ${!isEmptyHome ? "has-messages" : ""}`}
            >
              {isEmptyHome ? (
                <>
                  <div className="bottom-grid" aria-hidden="true" />
                  <Announcement />
                  <div className="workspace-hero-stage">
                    <div className="workspace-hero-column">
                      <div className="workspace-hero">
                        <h1>
                          Make <em>anything</em> happen
                        </h1>
                        <p>
                          Build, create, and explore what&apos;s possible with
                          the best AI models
                        </p>
                      </div>
                      {w.notice && (
                        <p className="workspace-notice" role="status">
                          {w.notice}{" "}
                          {!w.token && (
                            <button
                              type="button"
                              className="inline-auth-link"
                              onClick={() => setAuthModalMode("login")}
                            >
                              Sign in
                            </button>
                          )}
                          {w.sessionStatus === "unverified" && (
                            <button
                              type="button"
                              className="inline-auth-link"
                              onClick={w.retrySession}
                            >
                              Retry
                            </button>
                          )}
                        </p>
                      )}
                      <PromptComposer
                        draft={w.draft}
                        setDraft={w.setDraft}
                        sending={w.sending}
                        loading={w.loading}
                        setMode={w.setMode}
                        webTools={w.webTools}
                        setWebTools={w.setWebTools}
                        generateImage={generateImage}
                        setGenerateImage={setGenerateImage}
                        imageModelChoice={imageModelChoice}
                        setImageModelChoice={setImageModelChoice}
                        imageModels={imageModels}
                        documents={w.documents}
                        onUpload={w.upload}
                        onClearDocument={w.clearDocument}
                        onSend={handleSend}
                        onStop={w.stop}
                        chatAgentMode={chatAgentMode}
                        onSelectChatMode={() => setChatAgentMode("chat")}
                        onOpenVoiceMode={() => setVoice(true)}
                        onToast={showToast}
                        onOpenPlugins={() => setView("plugins")}
                        openModelMenuSignal={openModelMenuSignal}
                        customModels={mergedCustomModels}
                        selectedCustomModelId={w.selectedCustomModelId}
                        onSelectCustomModel={w.setSelectedCustomModelId}
                        onOpenAddModel={() => {
                          if (!w.token) {
                            setAuthModalMode("login");
                            return;
                          }
                          setAddModelOpen(true);
                        }}
                      />
                      {!w.notice && (
                        <Suggestions
                          onSelect={(prompt) => {
                            w.setDraft(prompt);
                            document
                              .querySelector<HTMLTextAreaElement>(
                                ".workspace-composer textarea"
                              )
                              ?.focus();
                          }}
                        />
                      )}
                    </div>
                  </div>
                  <div className="learn-more-wrap">
                    <button
                      type="button"
                      className="learn-more-btn"
                      id="learn-more-btn"
                      onClick={() => {
                        document
                          .getElementById("capabilities-section")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      <span>Learn more</span>
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <polyline points="7 14 12 19 17 14" />
                      </svg>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div
                    ref={chatStreamRef}
                    className="chat-stream"
                    aria-live="polite"
                    aria-busy={w.sending || w.loading}
                    style={{ overflowX: "auto" }}
                    onScroll={() => {
                      const el = chatStreamRef.current;
                      if (!el) return;
                      setShowScrollDown(
                        el.scrollHeight - el.scrollTop - el.clientHeight > 120
                      );
                    }}
                  >
                    {w.loading && w.account && (
                      <p role="status">Loading conversation…</p>
                    )}
                    {w.messages.map((message, index) => (
                      <Message
                        key={message.id}
                        message={message}
                        token={w.token}
                        last={index === w.messages.length - 1}
                        pending={w.sending}
                        regenerate={() => void w.send("", undefined, true)}
                        onOpenImage={(item) => setPreviewImage(item)}
                        onShareImage={(item) => {
                          if (navigator.share) {
                            void navigator.share({ title: "ChatOps Image", url: item.url });
                          } else {
                            void navigator.clipboard?.writeText(item.url);
                            showToast("Image link copied");
                          }
                        }}
                        onRetryImage={handleRetryImage}
                      />
                    ))}
                    {w.toolStatus && (
                      <p role="status" className="tool-status">
                        {w.toolStatus}
                      </p>
                    )}
                    {w.actions.map((action, index) => (
                      <ActionCard
                        key={`${action.name}-${index}`}
                        action={action}
                        token={w.token}
                      />
                    ))}
                    <div ref={end} />
                  </div>

                  <div className="composer-wrapper relative">
                    {showScrollDown && (
                      <button
                        type="button"
                        aria-label="Scroll to latest message"
                        onClick={() =>
                          end.current?.scrollIntoView({ behavior: "smooth", block: "end" })
                        }
                        className="absolute -top-11 left-1/2 z-20 flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-[#171717]/90 text-neutral-200 shadow-lg backdrop-blur-md transition hover:bg-[#222222] hover:text-white"
                      >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <line x1="12" y1="5" x2="12" y2="19" />
                          <polyline points="19 12 12 19 5 12" />
                        </svg>
                      </button>
                    )}
                    {w.notice && (
                      <p className="workspace-notice" role="status">
                        {w.notice}{" "}
                        {!w.token && (
                          <button
                            type="button"
                            className="inline-auth-link"
                            onClick={() => setAuthModalMode("login")}
                          >
                            Sign in
                          </button>
                        )}
                        {w.sessionStatus === "unverified" && (
                          <button
                            type="button"
                            className="inline-auth-link"
                            onClick={w.retrySession}
                          >
                            Retry
                          </button>
                        )}
                      </p>
                    )}
                    <PromptComposer
                      draft={w.draft}
                      setDraft={w.setDraft}
                      sending={w.sending}
                      loading={w.loading}
                      setMode={w.setMode}
                      webTools={w.webTools}
                      setWebTools={w.setWebTools}
                      generateImage={generateImage}
                      setGenerateImage={setGenerateImage}
                      imageModelChoice={imageModelChoice}
                      setImageModelChoice={setImageModelChoice}
                      imageModels={imageModels}
                      documents={w.documents}
                      onUpload={w.upload}
                      onClearDocument={w.clearDocument}
                      onSend={handleSend}
                      onStop={w.stop}
                      chatAgentMode={chatAgentMode}
                      onSelectChatMode={() => setChatAgentMode("chat")}
                      onOpenVoiceMode={() => setVoice(true)}
                      onToast={showToast}
                      onOpenPlugins={() => setView("plugins")}
                      openModelMenuSignal={openModelMenuSignal}
                      customModels={mergedCustomModels}
                      selectedCustomModelId={w.selectedCustomModelId}
                      onSelectCustomModel={w.setSelectedCustomModelId}
                      onOpenAddModel={() => {
                        if (!w.token) {
                          setAuthModalMode("login");
                          return;
                        }
                        setAddModelOpen(true);
                      }}
                    />
                  </div>
                </>
              )}
            </div>

            {isEmptyHome && (
              <CapabilitiesFooter
                resolvedTheme={resolvedTheme}
                onCapAction={handleCapAction}
                onInfoModal={(info) => setInfoModal(info)}
                onSupportAction={(kind) =>
                  showToast(
                    kind === "help"
                      ? "Help Center documentation is available in docs/"
                      : "Bug reports can be submitted on GitHub"
                  )
                }
                onSocial={(network) => {
                  const urls: Record<string, string> = {
                    X: "https://x.com",
                    LinkedIn: "https://www.linkedin.com",
                    YouTube: "https://www.youtube.com",
                    Discord: "https://discord.com",
                  };
                  const url = urls[network];
                  if (url) window.open(url, "_blank", "noopener,noreferrer");
                }}
              />
            )}
          </>
        )}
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
      {settings && w.account && (
        <Settings
          token={w.token}
          account={w.account}
          updated={w.setAccount}
          close={closeSettings}
          theme={theme}
          setTheme={setTheme}
          onSignOut={w.signOut}
          onToast={showToast}
          customModels={mergedCustomModels}
          onOpenAddModel={() => setAddModelOpen(true)}
          onDeleteCustomModel={(id) => {
            setCustomModels((prev) => prev.filter((m) => m.id !== id));
            if (w.token) {
              void apiRequest(`/api/workspace/custom-models/${id}`, w.token, {
                method: "DELETE",
              }).catch(() => undefined);
            }
            showToast("Custom model removed");
          }}
        />
      )}
      {accountModalOpen && w.account && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAccountModalOpen(false);
          }}
        >
          <section
            className="compact-modal-card account-only-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Account"
          >
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Close account modal"
              onClick={() => setAccountModalOpen(false)}
            >
              ×
            </button>
            <div className="settings-account-row">
              <UserAvatar
                src={w.account.avatar_url}
                name={w.account.name}
                className="settings-avatar-lg"
              />
              <div className="settings-account-info">
                <strong>{w.account.name}</strong>
                <div className="settings-email-row">
                  <span className="settings-email-pill">
                    <img src="/assets/google-g.svg" alt="" width={13} height={13} />
                    <span>{w.account.email}</span>
                  </span>
                  <button
                    type="button"
                    className="settings-dots-btn"
                    aria-label="Open settings"
                    onClick={() => {
                      setAccountModalOpen(false);
                      openSettings();
                    }}
                  >
                    ···
                  </button>
                </div>
              </div>
            </div>
            <label className="checkbox-row account-only-check">
              <input type="checkbox" defaultChecked />
              <span>Yes, keep me posted on what&apos;s new</span>
            </label>
            <button
              type="button"
              className="account-signout-full"
              onClick={() => {
                setAccountModalOpen(false);
                w.signOut();
              }}
            >
              <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign Out</span>
            </button>
          </section>
        </div>
      )}
      {getAppsOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGetAppsOpen(false);
          }}
        >
          <section
            className="compact-modal-card apps-github-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="get-apps-title"
          >
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Close Get ChatOps Apps"
              onClick={() => setGetAppsOpen(false)}
            >
              ×
            </button>
            <h2 id="get-apps-title" className="compact-modal-title">
              Get ChatOps Apps
            </h2>
            <p className="compact-modal-sub">
              Use ChatOps everywhere — install the web app, browser extension, or
              desktop companion.
            </p>
            <div className="compact-item-list">
              <div className="compact-item-row">
                <span className="compact-item-icon" aria-hidden="true">▭</span>
                <div className="compact-item-copy">
                  <strong>Web App (PWA)</strong>
                  <span>Install directly to your dock or home screen</span>
                </div>
                <button
                  type="button"
                  className="compact-btn-light"
                  disabled={pwaInstalled}
                  onClick={async () => {
                    const result = await promptInstall();
                    if (result === "accepted") {
                      showToast("ChatOps installed!");
                      setGetAppsOpen(false);
                    } else if (result === "unavailable") {
                      showToast("Click the Install icon in your browser URL bar");
                    }
                  }}
                >
                  {pwaInstalled ? "Installed" : "Install"}
                </button>
              </div>
              <div className="compact-item-row">
                <span className="compact-item-icon" aria-hidden="true">⚒</span>
                <div className="compact-item-copy">
                  <strong>Browser Extension</strong>
                  <span>Quick sidebar access across Chrome, Edge &amp; Arc</span>
                </div>
                <button
                  type="button"
                  className="compact-btn-dark"
                  onClick={() => showToast("Browser extension coming soon")}
                >
                  Add
                </button>
              </div>
              <div className="compact-item-row">
                <span className="compact-item-icon" aria-hidden="true">▯</span>
                <div className="compact-item-copy">
                  <strong>Mobile &amp; Desktop</strong>
                  <span>macOS, Windows, iOS &amp; Android builds</span>
                </div>
                <button type="button" className="compact-btn-dark" disabled>
                  Soon
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {githubOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGithubOpen(false);
          }}
        >
          <section
            className="compact-modal-card apps-github-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="github-modal-title"
          >
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Close GitHub modal"
              onClick={() => setGithubOpen(false)}
            >
              ×
            </button>
            <div className="github-modal-head">
              <span className="compact-item-icon" aria-hidden="true">
                <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 .5a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.74.08-.74 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.6-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
                </svg>
              </span>
              <div>
                <h2 id="github-modal-title" className="compact-modal-title">
                  ChatOps on GitHub
                </h2>
                <p className="compact-modal-sub" style={{ margin: 0 }}>
                  Explore the source code or star the repo to support us.
                </p>
              </div>
            </div>
            <div className="compact-item-list">
              <div className="compact-item-row">
                <div className="compact-item-copy">
                  <strong>Rate us with a star</strong>
                  <span>Help others discover the ChatOps workspace</span>
                </div>
                <a
                  href="https://github.com/rajesh-kayal-dev/chatops-ai"
                  target="_blank"
                  rel="noreferrer"
                  className="compact-btn-light"
                  style={{ textDecoration: "none" }}
                >
                  ★ Star
                </a>
              </div>
              <div className="compact-item-row">
                <div className="compact-item-copy">
                  <strong>Source code</strong>
                  <span>github.com/rajesh-kayal-dev/chatops-ai</span>
                </div>
                <button
                  type="button"
                  className="compact-btn-dark"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      "https://github.com/rajesh-kayal-dev/chatops-ai"
                    );
                    showToast("Repository URL copied");
                  }}
                >
                  Copy URL
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {previewImage && (
        <ImagePreviewPanel
          image={previewImage}
          onClose={() => setPreviewImage(null)}
          onToast={showToast}
        />
      )}
      <AddModelModal
        open={addModelOpen}
        token={w.token}
        onClose={() => setAddModelOpen(false)}
        onRequireAuth={() => setAuthModalMode("login")}
        onAdded={(model) => {
          setCustomModels((prev) => [
            model,
            ...prev.filter((m) => m.id !== model.id),
          ]);
          w.setSelectedCustomModelId(model.id);
          showToast(`${model.display_name} added to your models`);
        }}
      />
      <AuthModal
        open={authModalMode !== null}
        initialMode={authModalMode ?? "login"}
        resolvedTheme={resolvedTheme}
        onClose={() => {
          setAuthModalMode(null);
          if (skipAuthCloseRedirectRef.current) {
            skipAuthCloseRedirectRef.current = false;
            return;
          }
          if (typeof window !== "undefined" && window.location.pathname === "/login") {
            const target = readIntendedPage();
            clearIntendedPage();
            navigateWorkspace(target);
          }
        }}
        onAuthenticated={(token, user) => {
          skipAuthCloseRedirectRef.current = true;
          w.setToken(token);
          w.setAccount(user);
          finishAuthNavigation(false);
        }}
        onToast={showToast}
        onOpenInfo={(info) => setInfoModal(info)}
      />
      <VoiceMode
        open={voice}
        token={w.token}
        resolvedTheme={resolvedTheme}
        messages={w.messages}
        lastReply={
          w.messages
            .filter((message) => message.role === "assistant")
            .at(-1)?.content ?? ""
        }
        onClose={() => setVoice(false)}
        onSend={w.send}
        onStop={w.stop}
      />
      <CreateProjectModal
        open={projectModalOpen}
        editingProject={editingProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSave={({ name, iconId, color, memory }) => {
          if (editingProject) {
            w.setProjects((items) =>
              items.map((p) =>
                p.id === editingProject.id
                  ? { ...p, name, iconId, color, memory }
                  : p
              )
            );
            if (w.token && /^[0-9a-f-]{36}$/i.test(editingProject.id)) {
              void apiRequest(`/api/workspace/projects/${editingProject.id}`, w.token, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, iconId, color, memory }),
              }).catch(() => undefined);
            }
          } else {
            const tempId = crypto.randomUUID();
            w.setProjects((items) => [
              ...items,
              {
                id: tempId,
                name,
                iconId,
                color,
                memory,
                chat_ids: [],
              },
            ]);
            if (w.token) {
              void apiRequest<Project>("/api/workspace/projects", w.token, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, iconId, color, memory, chat_ids: [] }),
              })
                .then((saved) => {
                  w.setProjects((items) =>
                    items.map((p) => (p.id === tempId ? saved : p))
                  );
                })
                .catch(() => undefined);
            }
          }
        }}
      />
      {infoModal && (
        <Overlay
          title={INFO_CONTENT[infoModal].title}
          close={() => setInfoModal(null)}
        >
          <p>{INFO_CONTENT[infoModal].body}</p>
        </Overlay>
      )}
      <div id="agent-modal-root">
        <AgentModal
          isOpen={agentModalOpen}
          onClose={() => {
            setAgentModalOpen(false);
            window.dispatchEvent(
              new CustomEvent("chatops:agent-modal-result", {
                detail: { accepted: false },
              })
            );
          }}
          onTryAgent={() => {
            setAgentModalOpen(false);
            window.dispatchEvent(
              new CustomEvent("chatops:agent-modal-result", {
                detail: { accepted: true },
              })
            );
          }}
        />
      </div>
      {toast && (
        <div className="toast" id="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </main>
  );
}
