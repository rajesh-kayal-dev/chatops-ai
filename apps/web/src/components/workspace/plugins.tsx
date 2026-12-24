"use client";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Globe, Loader2, Plus, RefreshCw, Search, X } from "lucide-react";
import { apiRequest } from "../../lib/api";

interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  reconnect_required?: boolean;
  email: string | null;
}

interface PluginDef {
  id: "gmail" | "calendar" | "drive" | "web" | "notion" | "firecrawl" | "exa" | "github";
  name: string;
  description: string;
  badgeBg: string;
  icon: ReactNode;
  bullets: string[];
  oauthGroup?: "google";
}

function GmailLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M20 18h-2V9.25L12 13 6 9.25V18H4V6h1.2l6.8 4.25L18.8 6H20z" />
      <path fill="#4285F4" d="M4 6h2v12H4z" />
      <path fill="#34A853" d="M18 6h2v12h-2z" />
      <path fill="#FBBC05" d="M12 13 4 8V6l8 5 8-5v2z" />
    </svg>
  );
}

function CalendarLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="17" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="1.5" />
      <path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v1H3V8Z" fill="#4285F4" />
      <text x="12" y="17.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1967D2" fontFamily="Arial, sans-serif">31</text>
    </svg>
  );
}

function DriveLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#34A853" d="M8.7 4h6.6l6.2 10.7-3.3 5.7L12 9.7 8.7 4Z" />
      <path fill="#FBBC05" d="M2.5 14.7 8.7 4l3.3 5.7-6.2 10.7-3.3-5.7Z" />
      <path fill="#4285F4" d="M5.8 20.4 9.1 14.7h12.4l-3.3 5.7H5.8Z" />
    </svg>
  );
}

function NotionLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#181816" strokeWidth="1.6" />
      <path d="M7.5 16.5V7.5h2.1l4.9 6.3V7.5h2v9h-2.1l-4.9-6.3v6.3h-2Z" fill="#181816" />
    </svg>
  );
}

function FirecrawlLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#F97316"
        d="M12.6 2.2c.2 2.9-1.1 4.9-2.8 6.8C8 11 6.2 13.1 6.2 16a5.8 5.8 0 0 0 11.6 0c0-2.5-1.3-4.6-2.9-6.1.1 1.6-.6 2.9-1.7 3.7.3-2.5-.5-4.9-.6-11.4Z"
      />
      <path
        fill="#FDE047"
        d="M12.2 12.2c-.8 1.2-1.9 2.3-1.9 4a2.9 2.9 0 0 0 5.8 0c0-1.4-.8-2.4-1.6-3.2-.1.9-.6 1.5-1.2 1.8.2-1-.4-1.9-1.1-2.6Z"
      />
    </svg>
  );
}

function ExaLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#1F40FF" />
      <path
        d="M7 7.5h10M7 12h7.5M7 16.5h10"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function GitHubLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="#181816" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.74.08-.74 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.6-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

const PLUGINS: PluginDef[] = [
  {
    id: "gmail",
    name: "Gmail",
    description: "Read and manage Gmail messages",
    badgeBg: "#fef2f2",
    icon: <GmailLogo />,
    oauthGroup: "google",
    bullets: [
      "Search and summarize email threads",
      "Draft replies for your review before sending",
      "Read attachments referenced in chats",
    ],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    description: "Read and manage calendar events",
    badgeBg: "#eff6ff",
    icon: <CalendarLogo />,
    oauthGroup: "google",
    bullets: [
      "Check upcoming meetings and availability",
      "Create and update calendar events with your confirmation",
      "Summarize your daily and weekly schedule",
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    description: "Search and read files in Google Drive",
    badgeBg: "#f0fdf4",
    icon: <DriveLogo />,
    oauthGroup: "google",
    bullets: [
      "Find documents, sheets, and PDFs across Drive",
      "Pull relevant context directly into conversations",
      "Respect your Google account sharing permissions",
    ],
  },
  {
    id: "web",
    name: "Web & Travel Search",
    description: "Live web search, flights, hotels, and movies",
    badgeBg: "#e0f2fe",
    icon: <Globe size={19} color="#0284c7" aria-hidden="true" />,
    bullets: [
      "Search live web results with source citations",
      "Look up flights, hotels, and movie showtimes",
      "Available automatically when server keys are configured",
    ],
  },
  {
    id: "notion",
    name: "Notion",
    description: "Search pages, databases, and team wikis",
    badgeBg: "#f5f5f4",
    icon: <NotionLogo />,
    bullets: [
      "Search and read your Notion workspace pages",
      "Pull specs and meeting notes directly into chat",
      "Create structured summaries and drafts",
    ],
  },
  {
    id: "firecrawl",
    name: "Firecrawl",
    description: "Crawl and extract clean markdown from any URL",
    badgeBg: "#fff7ed",
    icon: <FirecrawlLogo />,
    bullets: [
      "Turn any webpage into clean LLM-ready markdown",
      "Extract structured data across documentation sites",
      "Bypass noisy layouts and pull core content fast",
    ],
  },
  {
    id: "exa",
    name: "Exa",
    description: "Neural web search for developers and AI agents",
    badgeBg: "#eef2ff",
    icon: <ExaLogo />,
    bullets: [
      "Find semantically relevant technical articles and papers",
      "Search repos, docs, and blogs with high precision",
      "Retrieve clean page highlights for grounded answers",
    ],
  },
  {
    id: "github",
    name: "GitHub",
    description: "Browse repositories, issues, and pull requests",
    badgeBg: "#f4f4f5",
    icon: <GitHubLogo />,
    bullets: [
      "Search code, issues, and pull requests in your repos",
      "Summarize PR diffs and review comments",
      "Draft issue descriptions and release notes",
    ],
  },
];

const MAX_CONNECT_ATTEMPTS = 3;
const CONNECT_COOLDOWN_MS = 30 * 60 * 1000;
const ATTEMPTS_STORAGE_KEY = "chatops_plugin_connect_attempts";

interface AttemptRecord {
  count: number;
  lockedUntil?: number;
}

function readAttemptRecord(pluginId: string): AttemptRecord {
  try {
    const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    if (!raw) return { count: 0 };
    const all = JSON.parse(raw) as Record<string, AttemptRecord>;
    const rec = all[pluginId];
    if (!rec) return { count: 0 };
    if (rec.lockedUntil && Date.now() >= rec.lockedUntil) {
      return { count: 0 };
    }
    return rec;
  } catch {
    return { count: 0 };
  }
}

function writeAttemptRecord(pluginId: string, record: AttemptRecord) {
  try {
    const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, AttemptRecord>) : {};
    all[pluginId] = record;
    localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* Ignore storage errors. */
  }
}

function registerFailedAttempt(pluginId: string): { locked: boolean } {
  const current = readAttemptRecord(pluginId);
  const nextCount = current.count + 1;
  if (nextCount >= MAX_CONNECT_ATTEMPTS) {
    writeAttemptRecord(pluginId, {
      count: nextCount,
      lockedUntil: Date.now() + CONNECT_COOLDOWN_MS,
    });
    return { locked: true };
  }
  writeAttemptRecord(pluginId, { count: nextCount });
  return { locked: false };
}

export function Plugins({
  token,
  back,
  onOpenAuth,
}: {
  token: string;
  back: () => void;
  onOpenAuth?: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [connectTarget, setConnectTarget] = useState<PluginDef | null>(null);
  const [connectState, setConnectState] = useState<"idle" | "connecting" | "failed" | "locked">("idle");
  const [connectMessage, setConnectMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const [status, caps] = await Promise.all([
        apiRequest<GoogleStatus>("/api/integrations/google/status", token),
        apiRequest<Record<string, boolean>>("/api/integrations/capabilities", token),
      ]);
      setGoogle(status);
      setCapabilities(caps);
    } catch {
      setError("Could not refresh plugin status. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function connectGoogle(pluginId: string) {
    if (!token) {
      setConnectTarget(null);
      onOpenAuth?.();
      return;
    }
    setConnectState("connecting");
    setConnectMessage("");
    setBusy(true);
    try {
      const [{ url }] = await Promise.all([
        apiRequest<{ url: string }>("/api/integrations/google/connect-url", token),
        new Promise((resolve) => window.setTimeout(resolve, 1400)),
      ]);
      if (new URL(url).origin !== "https://accounts.google.com") {
        throw new Error("Invalid URL");
      }
      writeAttemptRecord(pluginId, { count: 0 });
      window.location.assign(url);
    } catch {
      const { locked } = registerFailedAttempt(pluginId);
      setConnectState(locked ? "locked" : "failed");
      setConnectMessage(
        locked
          ? "Please try again after 30 minutes."
          : "Unable to complete connection. Please check your connection and try again."
      );
      setBusy(false);
    }
  }

  async function connectOtherPlugin(pluginId: string) {
    if (!token) {
      setConnectTarget(null);
      onOpenAuth?.();
      return;
    }
    setConnectState("connecting");
    setConnectMessage("");
    setBusy(true);
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
    const { locked } = registerFailedAttempt(pluginId);
    setConnectState(locked ? "locked" : "failed");
    setConnectMessage(
      locked
        ? "Please try again after 30 minutes."
        : "Unable to complete connection. Please check your connection and try again."
    );
    setBusy(false);
  }

  async function disconnectGoogle() {
    if (!window.confirm("Disconnect Gmail, Calendar and Drive for this account?")) return;
    setBusy(true);
    try {
      await apiRequest("/api/integrations/google/disconnect", token, {
        method: "POST",
      });
      await refresh();
    } catch {
      setError("Could not disconnect right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const webConfigured = Boolean(
    capabilities.tavily && capabilities.tmdb && capabilities.duffel
  );

  const visiblePlugins = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return PLUGINS;
    return PLUGINS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [filter]);

  return (
    <section className="tpl-plugins-page" aria-label="Plugins">
      <div className="tpl-plugins-inner">
        <header className="tpl-plugins-header">
          <div>
            <h1>Plugins</h1>
            <p>Connect apps to let ChatOps read emails, check schedules &amp; search files</p>
          </div>
          <div className="tpl-plugins-actions">
            <button
              type="button"
              className="tpl-plugins-btn"
              disabled={busy || !token}
              onClick={() => void refresh()}
            >
              <RefreshCw size={13} className={busy ? "tpl-spin" : ""} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="tpl-plugins-btn tpl-plugins-btn-light"
              onClick={back}
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Back to Chat</span>
            </button>
          </div>
        </header>

        {!token && (
          <p className="tpl-plugins-banner">
            <button type="button" className="inline-auth-link" onClick={onOpenAuth}>
              Sign in
            </button>{" "}
            to connect your apps.
          </p>
        )}
        {error && (
          <div className="tpl-plugins-error" role="alert" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span>{error}</span>
            <button
              type="button"
              className="inline-auth-link"
              onClick={() => void refresh()}
            >
              Try again
            </button>
          </div>
        )}

        <div className="tpl-plugins-search">
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Search plugins"
            placeholder="Search plugins..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <h2 className="tpl-plugins-section-title">Available Plugins ⌄</h2>

        <div className="tpl-plugins-grid">
          {visiblePlugins.map((card) => {
            const isWeb = card.id === "web";
            const isGoogle = card.oauthGroup === "google";
            const connected = isGoogle && Boolean(google?.connected);
            return (
              <article key={card.id} className="tpl-plugin-card">
                <span
                  className="tpl-plugin-icon"
                  style={{ background: card.badgeBg }}
                  aria-hidden="true"
                >
                  {card.icon}
                </span>
                <div className="tpl-plugin-copy">
                  <div className="tpl-plugin-title-row">
                    <strong>{card.name}</strong>
                    {isWeb && !webConfigured && (
                      <span className="tpl-plugin-tag">Not configured</span>
                    )}
                    {isWeb && webConfigured && (
                      <span className="tpl-plugin-tag is-ok">Configured</span>
                    )}
                  </div>
                  <p>{card.description}</p>
                  {connected && google?.email && <small>{google.email}</small>}
                </div>
                {connected ? (
                  <button
                    type="button"
                    className="tpl-plugin-disconnect"
                    disabled={busy}
                    onClick={() => void disconnectGoogle()}
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    className="tpl-plugin-plus"
                    aria-label={`Connect ${card.name}`}
                    onClick={() => {
                      const rec = readAttemptRecord(card.id);
                      const isLocked = Boolean(rec.lockedUntil && Date.now() < rec.lockedUntil);
                      setConnectState(isLocked ? "locked" : "idle");
                      setConnectMessage(isLocked ? "Please try again after 30 minutes." : "");
                      setConnectTarget(card);
                    }}
                  >
                    <Plus size={15} aria-hidden="true" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>

      {connectTarget && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConnectTarget(null);
          }}
        >
          <section
            className="tpl-connect-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-plugin-title"
          >
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Close connect modal"
              onClick={() => setConnectTarget(null)}
            >
              <X size={16} aria-hidden="true" />
            </button>
            {connectState === "connecting" ? (
              <div
                role="status"
                aria-live="polite"
                style={{
                  minHeight: 190,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 14,
                  textAlign: "center",
                  padding: "24px 16px",
                }}
              >
                <Loader2
                  size={34}
                  className="tpl-spin"
                  style={{ color: "var(--text-strong)" }}
                  aria-hidden="true"
                />
                <div style={{ display: "grid", gap: 4 }}>
                  <strong style={{ fontSize: 14, color: "var(--text-strong)" }}>
                    Connecting to {connectTarget.name}...
                  </strong>
                  <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Please wait a moment while we establish the connection.
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="tpl-connect-head">
                  <span
                    className="tpl-plugin-icon"
                    style={{ background: connectTarget.badgeBg }}
                    aria-hidden="true"
                  >
                    {connectTarget.icon}
                  </span>
                  <div>
                    <h3 id="connect-plugin-title">Connect {connectTarget.name}</h3>
                    <p>{connectTarget.description}</p>
                  </div>
                </div>
                <ul className="tpl-connect-bullets">
                  {connectTarget.bullets.map((line) => (
                    <li key={line}>
                      <Check size={14} className="tpl-connect-check" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                {(connectState === "failed" || connectState === "locked") && connectMessage && (
                  <p className="tpl-plugins-error" role="alert" style={{ marginTop: 12 }}>
                    {connectMessage}
                  </p>
                )}
                <footer className="tpl-connect-footer">
                  <button
                    type="button"
                    className="compact-btn-dark"
                    onClick={() => {
                      setConnectState("idle");
                      setConnectMessage("");
                      setConnectTarget(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="compact-btn-light"
                    disabled={busy || connectState === "locked"}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                    onClick={() => {
                      if (connectTarget.oauthGroup === "google") {
                        void connectGoogle(connectTarget.id);
                        return;
                      }
                      void connectOtherPlugin(connectTarget.id);
                    }}
                  >
                    {connectState === "locked" ? (
                      <span>Try again later</span>
                    ) : connectState === "failed" ? (
                      <span>Try again</span>
                    ) : (
                      <span>Connect</span>
                    )}
                  </button>
                </footer>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
