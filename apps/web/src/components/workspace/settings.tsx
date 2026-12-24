"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  Bug,
  Check,
  ChevronRight,
  Cpu,
  Globe,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  Monitor,
  Moon,
  MoreHorizontal,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";
import type { CustomModelRecord } from "./add-model-modal";
import {
  DEFAULT_LANGUAGE_PREFS,
  LanguagePickerModal,
  getLanguageLabel,
  readLanguagePrefs,
  writeLanguagePrefs,
  type LanguagePrefs,
} from "./language-picker";
import type { Account } from "./types";

interface Preferences {
  newsletter: boolean;
  notify_replies: boolean;
  notify_digest: boolean;
  theme: "dark" | "light" | "system";
}

interface GoogleStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
}

const CONNECTORS = [
  { id: "drive", name: "Drive", desc: "Find and manage files in Google Drive.", badge: "▲", color: "#22c55e" },
  { id: "docs", name: "Docs", desc: "Create, read, and edit Google Docs.", badge: "≡", color: "#3b82f6" },
  { id: "notion", name: "Notion", desc: "Look up your documents.", badge: "N", color: "#e5e5e5", darkText: true },
  { id: "gmail", name: "Gmail", desc: "Connect your email account.", badge: "M", color: "#ef4444" },
  { id: "linear", name: "Linear", desc: "Track issues, projects, and cycles.", badge: "◐", color: "#6366f1" },
  { id: "calendar", name: "Calendar", desc: "Connect your Google Calendar.", badge: "31", color: "#2563eb" },
  { id: "slides", name: "Slides", desc: "Read and edit slides in your presentations.", badge: "□", color: "#eab308", darkText: true },
  { id: "sheets", name: "Sheets", desc: "Read, edit, and format your spreadsheets.", badge: "⊞", color: "#16a34a" },
];

export function Settings({
  token,
  account,
  updated,
  close,
  theme,
  setTheme,
  onSignOut,
  onToast,
  customModels = [],
  onOpenAddModel,
  onDeleteCustomModel,
}: {
  token: string;
  account: Account;
  updated: (user: Account) => void;
  close: () => void;
  theme: "dark" | "light" | "system";
  setTheme: (value: "dark" | "light" | "system") => void;
  onSignOut?: () => void;
  onToast?: (message: string) => void;
  customModels?: CustomModelRecord[];
  onOpenAddModel?: () => void;
  onDeleteCustomModel?: (id: string) => void;
}) {
  const [tab, setTab] = useState<"general" | "notifications" | "connectors" | "models" | "language">("general");
  const [langPrefs, setLangPrefs] = useState<LanguagePrefs>(DEFAULT_LANGUAGE_PREFS);
  const [langPickerTarget, setLangPickerTarget] = useState<keyof LanguagePrefs | null>(null);
  useEffect(() => {
    setLangPrefs(readLanguagePrefs());
  }, []);
  function updateLanguage(target: keyof LanguagePrefs, code: string) {
    const next = { ...langPrefs, [target]: code };
    setLangPrefs(next);
    writeLanguagePrefs(next);
    onToast?.(`${target === "app" ? "App" : target === "voice" ? "Voice" : "Chat response"} language set to ${getLanguageLabel(code)}`);
  }
  const [prefs, setPrefs] = useState<Preferences>({
    newsletter: false,
    notify_replies: true,
    notify_digest: true,
    theme,
  });
  const [notifyInApp, setNotifyInApp] = useState(true);
  const [notifyEmailFinish, setNotifyEmailFinish] = useState(true);
  const [notifyDailyDigest, setNotifyDailyDigest] = useState(true);
  const [newsInApp, setNewsInApp] = useState(true);
  const [newsEmail, setNewsEmail] = useState(false);
  const [connectorQuery, setConnectorQuery] = useState("");
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(account.name);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [close]);

  useEffect(() => {
    if (!token) return;
    void apiRequest<Preferences>("/api/workspace/preferences", token)
      .then((data) => {
        setPrefs(data);
        setNotifyInApp(data.notify_replies);
        setNotifyDailyDigest(data.notify_digest);
        setNewsEmail(data.newsletter);
      })
      .catch(() => undefined);
    void apiRequest<GoogleStatus>("/api/integrations/google/status", token)
      .then((data) => setGoogle(data))
      .catch(() => undefined);
  }, [token]);

  async function savePrefs(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (!token) return;
    try {
      await apiRequest("/api/workspace/preferences", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch {
      /* Ignore offline/mocked errors */
    }
  }

  async function saveName() {
    const trimmed = draftName.trim();
    if (trimmed.length < 2 || !token) {
      setEditingName(false);
      return;
    }
    setBusy(true);
    try {
      const user = await apiRequest<Account>("/api/auth/profile", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      updated(user);
      setEditingName(false);
      onToast?.("Name updated");
    } catch (err) {
      onToast?.(requestError(err));
    } finally {
      setBusy(false);
    }
  }

  const filteredConnectors = useMemo(() => {
    const q = connectorQuery.trim().toLowerCase();
    if (!q) return CONNECTORS;
    return CONNECTORS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    );
  }, [connectorQuery]);

  const initial = (account.name.trim()[0] || "U").toUpperCase();

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className="settings-shell-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-shell-title"
      >
        <header className="settings-shell-header">
          <h2 id="settings-shell-title">Settings</h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close Account & Profile Settings"
            onClick={close}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="settings-shell-body">
          <aside className="settings-shell-nav" role="tablist" aria-label="Settings sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "general"}
              className={`settings-nav-item${tab === "general" ? " is-active" : ""}`}
              onClick={() => setTab("general")}
            >
              <Sun size={15} aria-hidden="true" />
              <span>General</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "notifications"}
              className={`settings-nav-item${tab === "notifications" ? " is-active" : ""}`}
              onClick={() => setTab("notifications")}
            >
              <Bell size={15} aria-hidden="true" />
              <span>Notifications</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "connectors"}
              className={`settings-nav-item${tab === "connectors" ? " is-active" : ""}`}
              onClick={() => setTab("connectors")}
            >
              <LayoutGrid size={15} aria-hidden="true" />
              <span>Connectors</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "models"}
              className={`settings-nav-item${tab === "models" ? " is-active" : ""}`}
              onClick={() => setTab("models")}
            >
              <Cpu size={15} aria-hidden="true" />
              <span>Models</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "language"}
              className={`settings-nav-item${tab === "language" ? " is-active" : ""}`}
              onClick={() => setTab("language")}
            >
              <Globe size={15} aria-hidden="true" />
              <span>Language</span>
            </button>

            <div className="settings-nav-divider" />

            {onSignOut && (
              <button
                type="button"
                className="settings-nav-item settings-nav-signout"
                onClick={() => {
                  close();
                  onSignOut();
                }}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            )}
          </aside>

          <div className="settings-shell-content">
            {tab === "general" && (
              <div className="settings-pane">
                <div className="settings-pane-head">
                  <h3>General</h3>
                  <p>Your account, the look of ChatOps, and support.</p>
                </div>

                <div className="settings-section-label">ACCOUNT</div>
                <div className="settings-account-card">
                  <div className="settings-account-row">
                    <div className="settings-avatar-lg">
                      {account.avatar_url ? (
                        <img src={account.avatar_url} alt="" />
                      ) : (
                        initial
                      )}
                    </div>
                    <div className="settings-account-info">
                      {editingName ? (
                        <div className="settings-name-edit">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            maxLength={100}
                            autoFocus
                          />
                          <button
                            type="button"
                            className="btn-light"
                            disabled={busy}
                            onClick={() => void saveName()}
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <strong>{account.name}</strong>
                      )}
                      <div className="settings-email-row">
                        <span className="settings-email-pill">
                          <img src="/assets/google-g.svg" alt="" width={13} height={13} />
                          <span>{account.email}</span>
                        </span>
                        <div className="menu-anchor">
                          <button
                            type="button"
                            className="settings-dots-btn"
                            aria-label="Account actions"
                            onClick={() => setMenuOpen((v) => !v)}
                          >
                            <MoreHorizontal size={15} aria-hidden="true" />
                          </button>
                          {menuOpen && (
                            <div className="popover-menu popover-align-right">
                              <button
                                type="button"
                                className="menu-option"
                                onClick={() => {
                                  setMenuOpen(false);
                                  setDraftName(account.name);
                                  setEditingName(true);
                                }}
                              >
                                Edit name
                              </button>
                              <button
                                type="button"
                                className="menu-option"
                                onClick={() => {
                                  setMenuOpen(false);
                                  void navigator.clipboard?.writeText(account.email);
                                  onToast?.("Email copied");
                                }}
                              >
                                Copy email
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <label className="checkbox-row settings-newsletter-row">
                    <input
                      type="checkbox"
                      checked={prefs.newsletter}
                      onChange={(e) => {
                        setNewsEmail(e.target.checked);
                        void savePrefs({ newsletter: e.target.checked });
                      }}
                    />
                    <span>Yes, keep me posted on what&apos;s new</span>
                  </label>
                </div>

                <div className="settings-section-label">THEME</div>
                <div className="settings-theme-group" role="radiogroup" aria-label="Appearance">
                  {(
                    [
                      { id: "system", label: "System", Icon: Monitor },
                      { id: "light", label: "Light", Icon: Sun },
                      { id: "dark", label: "Dark", Icon: Moon },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={theme === id}
                      className={`settings-theme-btn${theme === id ? " is-active" : ""}`}
                      onClick={() => {
                        setTheme(id);
                        void savePrefs({ theme: id });
                      }}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="settings-section-label">SUPPORT</div>
                <div className="settings-support-list">
                  <button
                    type="button"
                    className="settings-support-row"
                    onClick={() => onToast?.("Help Center documentation is in docs/")}
                  >
                    <span className="settings-support-lead">
                      <HelpCircle size={15} aria-hidden="true" />
                      <span>Help Center</span>
                    </span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="settings-support-row"
                    onClick={() => onToast?.("All systems operational")}
                  >
                    <span className="settings-support-lead">
                      <Activity size={15} aria-hidden="true" />
                      <span>Status</span>
                    </span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="settings-support-row"
                    onClick={() => onToast?.("Report bugs on GitHub")}
                  >
                    <span className="settings-support-lead">
                      <Bug size={15} aria-hidden="true" />
                      <span>Report Bugs</span>
                    </span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {tab === "notifications" && (
              <div className="settings-pane">
                <div className="settings-pane-head">
                  <h3>Notifications</h3>
                  <p>Choose what ChatOps tells you about, and where.</p>
                </div>

                <div className="settings-notify-card">
                  <div className="settings-notify-block">
                    <div className="settings-notify-head">
                      <MessageSquare size={15} aria-hidden="true" />
                      <div>
                        <strong>Session and chat updates</strong>
                        <p>Get notified when a session or chat needs your input, completes, or could not complete.</p>
                      </div>
                    </div>
                    <div className="settings-toggle-row">
                      <span>In-app</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyInApp}
                        className={`ui-switch${notifyInApp ? " is-on" : ""}`}
                        onClick={() => {
                          const next = !notifyInApp;
                          setNotifyInApp(next);
                          void savePrefs({ notify_replies: next });
                        }}
                      >
                        <span className="ui-switch-thumb">{notifyInApp && <Check size={9} />}</span>
                      </button>
                    </div>
                  </div>

                  <div className="settings-notify-block">
                    <div className="settings-notify-head">
                      <Mail size={15} aria-hidden="true" />
                      <div>
                        <strong>Finished session email</strong>
                        <p>An email when a session finishes while you are away</p>
                      </div>
                    </div>
                    <div className="settings-toggle-row">
                      <span>Email</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyEmailFinish}
                        className={`ui-switch${notifyEmailFinish ? " is-on" : ""}`}
                        onClick={() => setNotifyEmailFinish((v) => !v)}
                      >
                        <span className="ui-switch-thumb">{notifyEmailFinish && <Check size={9} />}</span>
                      </button>
                    </div>
                  </div>

                  <div className="settings-notify-block">
                    <div className="settings-notify-head">
                      <Mail size={15} aria-hidden="true" />
                      <div>
                        <strong>Daily digest</strong>
                        <p>A daily email of sessions and chats that you haven&apos;t interacted with</p>
                      </div>
                    </div>
                    <div className="settings-toggle-row">
                      <span>Email</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={notifyDailyDigest}
                        className={`ui-switch${notifyDailyDigest ? " is-on" : ""}`}
                        onClick={() => {
                          const next = !notifyDailyDigest;
                          setNotifyDailyDigest(next);
                          void savePrefs({ notify_digest: next });
                        }}
                      >
                        <span className="ui-switch-thumb">{notifyDailyDigest && <Check size={9} />}</span>
                      </button>
                    </div>
                  </div>

                  <div className="settings-notify-block">
                    <div className="settings-notify-head">
                      <Megaphone size={15} aria-hidden="true" />
                      <div>
                        <strong>Product news and updates</strong>
                        <p>Yes, keep me posted on new features and announcements</p>
                      </div>
                    </div>
                    <div className="settings-toggle-row">
                      <span>In-app</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={newsInApp}
                        className={`ui-switch${newsInApp ? " is-on" : ""}`}
                        onClick={() => setNewsInApp((v) => !v)}
                      >
                        <span className="ui-switch-thumb">{newsInApp && <Check size={9} />}</span>
                      </button>
                    </div>
                    <div className="settings-toggle-row">
                      <span>Email</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={newsEmail}
                        className={`ui-switch${newsEmail ? " is-on" : ""}`}
                        onClick={() => {
                          const next = !newsEmail;
                          setNewsEmail(next);
                          void savePrefs({ newsletter: next });
                        }}
                      >
                        <span className="ui-switch-thumb">{newsEmail && <Check size={9} />}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "connectors" && (
              <div className="settings-pane">
                <div className="settings-pane-head">
                  <h3>Connectors</h3>
                  <p>Connect services so ChatOps can use them in Agent chats</p>
                </div>

                <div className="settings-search-box">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search connectors"
                    aria-label="Search connectors"
                    value={connectorQuery}
                    onChange={(e) => setConnectorQuery(e.target.value)}
                  />
                </div>

                <div className="settings-connectors-grid">
                  {filteredConnectors.map((item) => {
                    const isConnected =
                      google?.connected &&
                      ["drive", "gmail", "calendar"].includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="settings-connector-card"
                        onClick={() =>
                          onToast?.(
                            isConnected
                              ? `${item.name} is already connected`
                              : `Connect ${item.name} in Plugins`
                          )
                        }
                      >
                        <div className="settings-connector-top">
                          <span
                            className="settings-connector-badge"
                            style={{
                              backgroundColor: item.color,
                              color: item.darkText ? "#181816" : "#ffffff",
                            }}
                          >
                            {item.badge}
                          </span>
                          <Plus size={14} className="settings-connector-plus" aria-hidden="true" />
                        </div>
                        <strong>{item.name}</strong>
                        <p>{item.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === "models" && (
              <div className="settings-pane">
                <div
                  className="settings-pane-head"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div>
                    <h3>Models</h3>
                    <p>Add your own API keys and manage custom BYOK models.</p>
                  </div>
                  <button
                    type="button"
                    className="compact-btn-light"
                    onClick={() => onOpenAddModel?.()}
                  >
                    + Add Model
                  </button>
                </div>

                {customModels.length === 0 ? (
                  <div
                    className="settings-account-card"
                    style={{
                      textAlign: "center",
                      padding: "32px 20px",
                      placeItems: "center",
                      gap: 8,
                    }}
                  >
                    <KeyRound size={22} aria-hidden="true" />
                    <strong>No custom models added</strong>
                    <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Click &ldquo;+ Add Model&rdquo; to connect a Gemini, OpenAI, or Claude API key.
                    </p>
                  </div>
                ) : (
                  <div className="compact-item-list">
                    {customModels.map((cm) => (
                      <div key={cm.id} className="compact-item-row">
                        <span className="compact-item-icon" aria-hidden="true">
                          <Cpu size={15} />
                        </span>
                        <div className="compact-item-copy">
                          <strong>{cm.display_name}</strong>
                          <span>
                            {cm.provider.toUpperCase()} · {cm.model_id} · {cm.key_hint}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="api-revoke-btn"
                          onClick={() => onDeleteCustomModel?.(cm.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {tab === "language" && (
              <div className="settings-pane">
                <div className="settings-pane-head">
                  <h3>Language</h3>
                  <p>Choose languages for the app, voice input/output, and chat responses.</p>
                </div>

                <div className="compact-item-list">
                  {(
                    [
                      {
                        key: "app" as const,
                        title: "App language",
                        desc: "Language used for interface menus and labels.",
                      },
                      {
                        key: "voice" as const,
                        title: "Voice language",
                        desc: "Language used for voice typing and Voice Mode.",
                      },
                      {
                        key: "chat" as const,
                        title: "Chat response language",
                        desc: "Language ChatOps uses when replying in chat.",
                      },
                    ]
                  ).map((item) => (
                    <div key={item.key} className="compact-item-row">
                      <span className="compact-item-icon" aria-hidden="true">
                        <Globe size={15} />
                      </span>
                      <div className="compact-item-copy">
                        <strong>{item.title}</strong>
                        <span>{item.desc}</span>
                      </div>
                      <button
                        type="button"
                        className="compact-btn-dark"
                        onClick={() => setLangPickerTarget(item.key)}
                      >
                        {getLanguageLabel(langPrefs[item.key])}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <LanguagePickerModal
        open={langPickerTarget !== null}
        title="Choose your language"
        value={langPickerTarget ? langPrefs[langPickerTarget] : "auto"}
        onClose={() => setLangPickerTarget(null)}
        onSelect={(code) => {
          if (langPickerTarget) updateLanguage(langPickerTarget, code);
        }}
      />
    </div>
  );
}
