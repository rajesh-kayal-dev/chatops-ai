"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClickOutside } from "../../lib/use-click-outside";
import { UserAvatar } from "./user-avatar";
import {
  Archive,
  Bell,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code,
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  LayoutGrid,
  LogOut,
  MessageSquarePlus,
  Pencil,
  Pin,
  Plus,
  Settings as SettingsIcon,
  Share,
  Shield,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { savedAccounts, type SavedAccount } from "../../lib/accounts";
import { apiRequest } from "../../lib/api";
import { getProjectIcon } from "./create-project-modal";
import type { InfoModalType } from "./capabilities-footer";
import type { WorkspaceState } from "./use-workspace";
import type { Conversation, Project } from "./types";

interface SidebarProps {
  state: WorkspaceState;
  resolvedTheme: "dark" | "light";
  activeView: "chat" | "api" | "plugins" | "inbox";
  isOpen: boolean;
  onExpand: () => void;
  close: () => void;
  onSearch: () => void;
  onNewChat: () => void;
  onApi: () => void;
  onPlugins: () => void;
  onInbox: () => void;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
  onOpenGetApps: () => void;
  onOpenGitHub: () => void;
  onOpenInfo: (info: InfoModalType) => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
}

export function Sidebar({
  state: w,
  resolvedTheme,
  activeView,
  isOpen,
  onExpand,
  close,
  onSearch,
  onNewChat,
  onApi,
  onPlugins,
  onInbox,
  onOpenAuth,
  onOpenAccount,
  onOpenSettings,
  onOpenGetApps,
  onOpenGitHub,
  onOpenInfo,
  onCreateProject,
  onEditProject,
}: SidebarProps) {
  const [showAll, setShowAll] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [openMenu, setOpenMenu] = useState<{ chatId: number; top: number; left: number } | null>(null);
  const [moveSubmenuOpen, setMoveSubmenuOpen] = useState(false);
  const [editingChatId, setEditingChatId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [archivedIds, setArchivedIds] = useState<number[]>([]);
  const [linkToast, setLinkToast] = useState<string | null>(null);
  const [openProjectMenu, setOpenProjectMenu] = useState<{
    projectId: string;
    top: number;
    left: number;
  } | null>(null);
  const [pinnedProjectIds, setPinnedProjectIds] = useState<string[]>([]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [draggingChatId, setDraggingChatId] = useState<number | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const closeAccountMenu = useCallback(() => setAccountMenuOpen(false), []);

  useClickOutside(accountMenuRef, accountMenuOpen, closeAccountMenu);

  useEffect(() => {
    if (!openProjectMenu) return;
    const closeProjMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target?.closest(".project-menu-floating") &&
        !target?.closest(".project-menu-trigger")
      ) {
        setOpenProjectMenu(null);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenProjectMenu(null);
    };
    document.addEventListener("mousedown", closeProjMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", closeProjMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [openProjectMenu]);

  async function saveInlineRename(chatId: number) {
    const trimmed = editingTitle.trim();
    setEditingChatId(null);
    if (!trimmed) return;
    if (w.token) {
      try {
        await apiRequest(`/api/conversations/${chatId}`, w.token, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: trimmed }),
        });
        window.location.reload();
      } catch {
        /* Keep UI responsive */
      }
    }
  }

  function copyPublicLink(chatId: number) {
    const url = `${window.location.origin}/chat/${chatId}`;
    void navigator.clipboard?.writeText(url);
    setLinkToast(url);
    window.setTimeout(() => setLinkToast(null), 5000);
  }
  useEffect(() => {
    setAccounts(savedAccounts());
  }, [w.account?.id]);
  useEffect(() => {
    if (!openMenu) {
      setMoveSubmenuOpen(false);
      return;
    }
    const closeMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest(".chat-menu-popover") && !target?.closest(".chat-menu-trigger")) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", closeMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const select = (id: number) => {
    void w.open(id);
    onNewChat();
    if (window.matchMedia("(max-width: 900px)").matches) close();
  };

  const togglePin = (chatId: number) => {
    const isPinned = w.pins.includes(chatId);
    w.setPins((items) =>
      isPinned ? items.filter((id) => id !== chatId) : [chatId, ...items]
    );
    if (w.token) {
      void apiRequest(`/api/workspace/pins/${chatId}`, w.token, {
        method: isPinned ? "DELETE" : "POST",
      }).catch(() => undefined);
    }
  };

  const moveToProject = (chatId: number, projectId: string) => {
    w.setProjects((items) =>
      items.map((p) => {
        const nextChats = [
          ...p.chat_ids.filter((value) => value !== chatId),
          ...(p.id === projectId ? [chatId] : []),
        ];
        if (w.token && /^[0-9a-f-]{36}$/i.test(p.id)) {
          void apiRequest(`/api/workspace/projects/${p.id}`, w.token, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_ids: nextChats }),
          }).catch(() => undefined);
        }
        return { ...p, chat_ids: nextChats };
      })
    );
  };

  const activeMenuChat = openMenu
    ? w.conversations.find((c) => c.id === openMenu.chatId) ?? null
    : null;

  const row = (chat: Conversation) => {
    const isPinned = w.pins.includes(chat.id);
    const isMenuOpen = openMenu?.chatId === chat.id;
    const isEditing = editingChatId === chat.id;
    const isDragging = draggingChatId === chat.id;
    return (
      <div
        className={`conversation-row ${w.active === chat.id ? "active" : ""}${isMenuOpen ? " menu-open" : ""}${isDragging ? " is-dragging" : ""}`}
        key={chat.id}
        onDragStart={(e) => {
          e.dataTransfer?.setData("text/plain", String(chat.id));
          setDraggingChatId(chat.id);
        }}
        onDragEnd={() => setDraggingChatId(null)}
      >
        {isEditing ? (
          <input
            type="text"
            className="inline-rename-input"
            value={editingTitle}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setEditingTitle(e.target.value)}
            onBlur={() => void saveInlineRename(chat.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void saveInlineRename(chat.id);
              } else if (e.key === "Escape") {
                setEditingChatId(null);
              }
            }}
          />
        ) : (
          <button
            disabled={w.sending}
            className="conversation-title"
            onClick={() => select(chat.id)}
            aria-current={w.active === chat.id ? "page" : undefined}
          >
            {chat.title}
          </button>
        )}
        <button
          type="button"
          className={`row-pin-btn${isPinned ? " is-pinned" : ""}`}
          aria-label={isPinned ? `Unpin ${chat.title}` : `Pin ${chat.title}`}
          disabled={w.sending}
          onClick={() => togglePin(chat.id)}
        >
          <Pin size={12} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="chat-menu-trigger"
          aria-label={`Actions for ${chat.title}`}
          aria-expanded={isMenuOpen}
          onClick={(e) => {
            e.stopPropagation();
            if (isMenuOpen) {
              setOpenMenu(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const top = Math.min(rect.top, window.innerHeight - 310);
            const left = rect.right + 10;
            setOpenMenu({ chatId: chat.id, top: Math.max(12, top), left });
          }}
        >
          ···
        </button>
      </div>
    );
  };

  const recent = w.conversations.filter(
    (item) => !w.pins.includes(item.id) && !archivedIds.includes(item.id)
  );

  function handleCreateProject() {
    if (!w.account) {
      onOpenAuth();
      if (window.matchMedia("(max-width: 900px)").matches) close();
      return;
    }
    onCreateProject();
  }

  const activeProjectMenu = openProjectMenu
    ? w.projects.find((p) => p.id === openProjectMenu.projectId) ?? null
    : null;

  const toggleProjectPin = (projectId: string) => {
    setPinnedProjectIds((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [projectId, ...prev]
    );
  };

  function deleteProject(project: Project) {
    if (
      !window.confirm(
        `Remove project ${project.name}? Its conversations will be kept.`
      )
    ) {
      return;
    }
    w.setProjects((items) => items.filter((p) => p.id !== project.id));
    if (w.token && /^[0-9a-f-]{36}$/i.test(project.id)) {
      void apiRequest(`/api/workspace/projects/${project.id}`, w.token, {
        method: "DELETE",
      }).catch(() => undefined);
    }
  }

  return (
    <aside
      className="workspace-sidebar"
      id="workspace-navigation"
      aria-label="Workspace navigation"
    >
      <header className="sidebar-header">
        {!isOpen && (
          <button
            type="button"
            className="sidebar-rail-expand-btn"
            aria-label="Expand sidebar"
            onClick={onExpand}
          >
            <img
              src={
                resolvedTheme === "light"
                  ? "/assets/chatops-logo-light.svg"
                  : "/assets/chatops-logo.svg"
              }
              alt="ChatOps"
              className="rail-logo-img"
              width={20}
              height={20}
            />
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="rail-expand-svg"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
              <path d="m14 9 3 3-3 3" />
            </svg>
          </button>
        )}
        <div className="sidebar-brand">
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
          <strong>ChatOps</strong>
        </div>
        <div className="sidebar-header-actions">
          <button
            type="button"
            id="header-search-btn"
            className="sidebar-icon-btn"
            aria-label="Search chats"
            onClick={onSearch}
          >
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
          <button
            type="button"
            id="sidebar-collapse-btn"
            className="sidebar-icon-btn"
            aria-label="Close sidebar"
            onClick={close}
          >
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
            </svg>
          </button>
        </div>
      </header>

      <nav>
        <button
          aria-label="New chat"
          data-nav="new-chat"
          className={`nav-item new-chat${activeView === "chat" ? " is-active" : ""}`}
          disabled={w.sending}
          onClick={() => {
            w.newChat();
            onNewChat();
            if (window.matchMedia("(max-width: 900px)").matches) close();
          }}
        >
          <MessageSquarePlus size={16} aria-hidden="true" />
          <span>New Chat</span>
        </button>
        <button
          aria-label="API"
          data-nav="api"
          className={`nav-item${activeView === "api" ? " is-active" : ""}`}
          onClick={() => {
            onApi();
            if (window.matchMedia("(max-width: 900px)").matches) close();
          }}
        >
          <Code size={16} aria-hidden="true" />
          <span className="nav-label-with-badge">
            <span>API</span>
            <span className="nav-new-badge">NEW</span>
          </span>
        </button>
        <button
          aria-label="Plugins"
          data-nav="plugins"
          className={`nav-item${activeView === "plugins" ? " is-active" : ""}`}
          onClick={() => {
            onPlugins();
            if (window.matchMedia("(max-width: 900px)").matches) close();
          }}
        >
          <LayoutGrid size={17} aria-hidden="true" />
          <span>Plugins</span>
        </button>
        <a
          id="nav-library"
          href="/library"
          aria-label="Library"
          data-nav="library"
          className="nav-item"
          onClick={() => {
            if (window.matchMedia("(max-width: 900px)").matches) close();
          }}
        >
          <svg
            width={17}
            height={17}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
          </svg>
          <span>Library</span>
        </a>
        {w.account && (
          <button
            id="nav-inbox"
            aria-label="Inbox"
            data-nav="inbox"
            className={`nav-item${activeView === "inbox" ? " is-active" : ""}`}
            onClick={() => {
              onInbox();
              if (window.matchMedia("(max-width: 900px)").matches) close();
            }}
          >
            <Bell size={17} aria-hidden="true" />
            <span>Inbox</span>
          </button>
        )}
      </nav>

      <div className="sidebar-lists">
        <details open>
          <summary className="section-toggle section-toggle-inline">
            <span>Pinned</span>
            <ChevronDown size={12} aria-hidden="true" />
          </summary>
          {w.account ? (
            w.conversations.filter((chat) => w.pins.includes(chat.id)).map(row)
          ) : (
            <p className="sidebar-auth-hint">
              <button type="button" className="inline-auth-link" onClick={onOpenAuth}>
                Sign in
              </button>{" "}
              to view pinned chats.
            </p>
          )}
          {w.account && !w.pins.length && <p>No pinned chats</p>}
        </details>

        <details open className="projects-collapsible">
          <summary className="project-heading">
            <span className="section-toggle-inline">
              <span>Projects</span>
              <ChevronDown size={12} className="projects-chevron" aria-hidden="true" />
            </span>
            <button
              type="button"
              aria-label="New project"
              className="section-add-btn"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleCreateProject();
              }}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </summary>
          {w.sessionStatus === "anonymous" ? (
            <p className="sidebar-auth-hint">
              <button type="button" className="inline-auth-link" onClick={onOpenAuth}>
                Log in
              </button>{" "}
              to use projects.
            </p>
          ) : !w.account ? null : (
            w.projects.map((project) => {
              const ProjectIcon = getProjectIcon(project.iconId);
              const isProjMenuOpen = openProjectMenu?.projectId === project.id;
              return (
                <details key={project.id} className="project">
                  <summary className="section-toggle project-summary-row">
                    <span className="project-row-lead">
                      <button
                        type="button"
                        className="project-row-icon-btn"
                        aria-label={`Edit ${project.name} icon`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onEditProject(project);
                        }}
                      >
                        <ProjectIcon
                          size={13}
                          style={{ color: project.color || "var(--text-secondary)" }}
                        />
                      </button>
                      <span>{project.name}</span>
                    </span>
                    <button
                      type="button"
                      className={`chat-menu-trigger project-menu-trigger${isProjMenuOpen ? " is-open" : ""}`}
                      aria-label={`Actions for project ${project.name}`}
                      aria-expanded={isProjMenuOpen}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (isProjMenuOpen) {
                          setOpenProjectMenu(null);
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        const top = Math.min(rect.top, window.innerHeight - 240);
                        setOpenProjectMenu({
                          projectId: project.id,
                          top: Math.max(12, top),
                          left: rect.right + 10,
                        });
                      }}
                    >
                      ···
                    </button>
                  </summary>
                  {w.conversations
                    .filter((chat) => project.chat_ids.includes(chat.id))
                    .map(row)}
                </details>
              );
            })
          )}
        </details>

        <details open>
          <summary className="section-toggle section-toggle-inline">
            <span>Recents</span>
            <ChevronDown size={12} aria-hidden="true" />
          </summary>
          {w.sessionStatus === "loading" && !w.account ? (
            <p>Loading workspace…</p>
          ) : w.sessionStatus === "unverified" && !w.account ? (
            <p>Could not verify your session yet.</p>
          ) : !w.account ? (
            <p className="sidebar-auth-hint">
              <button type="button" className="inline-auth-link" onClick={onOpenAuth}>
                Log in
              </button>{" "}
              to view your chats.
            </p>
          ) : !recent.length ? (
            <p>No chats yet</p>
          ) : (
            recent.slice(0, showAll ? undefined : 8).map(row)
          )}
          {recent.length > 8 && (
            <button
              className="text-button"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? "Show less" : "Show all chats"}
            </button>
          )}
        </details>
      </div>

      {w.account ? (
        <div
          ref={accountMenuRef}
          className="account-menu sidebar-account"
          style={{ position: "relative" }}
        >
          <button
            type="button"
            onClick={() => setAccountMenuOpen((open) => !open)}
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              width: "100%",
              padding: "6px 8px",
              borderRadius: "10px",
              border: "none",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <span
              style={{
                width: "28px",
                height: "28px",
                minWidth: "28px",
                borderRadius: "9999px",
                overflow: "hidden",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <UserAvatar
                src={w.account.avatar_url}
                name={w.account.name}
                className="avatar"
              />
            </span>
            <div className="account-identity" style={{ display: "flex", alignItems: "center", gap: "4px", minWidth: 0, flex: 1 }}>
              <strong style={{ fontSize: "13px", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {w.account.name}
              </strong>
              <small style={{ fontSize: "11px", opacity: 0.7, whiteSpace: "nowrap" }}>· Free</small>
            </div>
            <ChevronUp
              size={13}
              aria-hidden="true"
              style={{
                transform: accountMenuOpen ? "rotate(180deg)" : "none",
                transition: "transform 150ms ease",
              }}
            />
          </button>
          {accountMenuOpen && (
          <div className="account-popover" role="menu">
            <p className="account-popover-email">{w.account.email}</p>
            <button
              type="button"
              className="account-menu-item"
              onClick={onOpenAccount}
            >
              <span className="account-menu-lead">
                <User size={14} aria-hidden="true" />
                <span>Account</span>
              </span>
            </button>
            <button
              type="button"
              className="account-menu-item"
              aria-label="Account & Profile Settings"
              onClick={onOpenSettings}
            >
              <span className="account-menu-lead">
                <SettingsIcon size={14} aria-hidden="true" />
                <span>Settings</span>
              </span>
            </button>
            <div className="menu-separator" role="separator" />
            <button
              type="button"
              className="account-menu-item"
              onClick={onOpenGetApps}
            >
              <span className="account-menu-lead">
                <Download size={14} aria-hidden="true" />
                <span>Get apps</span>
              </span>
            </button>
            <button
              type="button"
              className="account-menu-item account-menu-between"
              onClick={onOpenGitHub}
            >
              <span className="account-menu-lead">
                <svg
                  width={14}
                  height={14}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                  <path d="M9 18c-4.51 2-5-2-7-2" />
                </svg>
                <span>GitHub</span>
              </span>
              <span className="account-menu-badge">
                Rate us <ExternalLink size={11} aria-hidden="true" />
              </span>
            </button>
            {w.account.role === "ADMIN" && (
              <Link href="/admin" className="account-menu-item">
                <span className="account-menu-lead">
                  <Shield size={14} aria-hidden="true" />
                  <span>Admin dashboard</span>
                </span>
              </Link>
            )}
            {accounts
              .filter((item) => item.user.id !== w.account!.id)
              .map((item) => (
                <button
                  key={item.user.id}
                  type="button"
                  className="account-menu-item"
                  disabled={w.sending}
                  onClick={() => w.switchAccount(item.token)}
                >
                  <span className="account-menu-lead">
                    <User size={14} aria-hidden="true" />
                    <span>Switch to {item.user.email}</span>
                  </span>
                </button>
              ))}
            <button
              type="button"
              className="account-menu-item"
              onClick={onOpenAuth}
            >
              <span className="account-menu-lead">
                <UserPlus size={14} aria-hidden="true" />
                <span>Add account</span>
              </span>
            </button>
            <button
              type="button"
              className="account-menu-item btn-light account-signout-btn"
              onClick={w.signOut}
            >
              <span className="account-menu-lead">
                <LogOut size={14} aria-hidden="true" />
                <span>Sign out</span>
              </span>
            </button>
          </div>
          )}
        </div>
      ) : (
        <div className="guest-promo">
          <strong>Unlock more with ChatOps</strong>
          <p>
            Sign up for free to access the world&apos;s top AI models for
            chatting, coding, and creating, all in one place.
          </p>
          <button
            type="button"
            className="btn-light guest-login-btn"
            onClick={onOpenAuth}
          >
            Log In
          </button>
          <div className="guest-legal-links">
            <button type="button" onClick={() => onOpenInfo("terms")}>Terms of Use</button>
            <button type="button" onClick={() => onOpenInfo("privacy")}>Privacy Policy</button>
            <button type="button" onClick={() => onOpenInfo("cookies")}>Cookies</button>
          </div>
        </div>
      )}

      {openMenu && activeMenuChat && (
        <div
          className="chat-menu-popover chat-menu-floating"
          style={{ top: openMenu.top, left: openMenu.left }}
          role="menu"
          aria-label={`Actions for ${activeMenuChat.title}`}
        >
          <button
            type="button"
            className="chat-menu-item"
            disabled={w.sending}
            onClick={() => {
              togglePin(activeMenuChat.id);
              setOpenMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Pin size={14} aria-hidden="true" />
              <span>{w.pins.includes(activeMenuChat.id) ? "Unpin" : "Pin"}</span>
            </span>
            <span className="chat-menu-kbd">P</span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            disabled={w.sending}
            onClick={() => {
              setEditingChatId(activeMenuChat.id);
              setEditingTitle(activeMenuChat.title);
              setOpenMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Pencil size={14} aria-hidden="true" />
              <span>Rename</span>
            </span>
            <span className="chat-menu-kbd">R</span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              copyPublicLink(activeMenuChat.id);
              setOpenMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Share size={14} aria-hidden="true" />
              <span>Share</span>
            </span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              copyPublicLink(activeMenuChat.id);
              setOpenMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Copy size={14} aria-hidden="true" />
              <span>Copy link</span>
            </span>
          </button>
          <div className="menu-separator" role="separator" />
          <div
            className="chat-menu-submenu-anchor"
            onMouseEnter={() => setMoveSubmenuOpen(true)}
          >
            <button
              type="button"
              className="chat-menu-item"
              aria-expanded={moveSubmenuOpen}
              onClick={() => setMoveSubmenuOpen((v) => !v)}
            >
              <span className="chat-menu-lead">
                <FolderInput size={14} aria-hidden="true" />
                <span>Move to project</span>
              </span>
              <ChevronRight size={13} aria-hidden="true" />
            </button>
            {moveSubmenuOpen && (
              <div className="chat-menu-flyout" role="menu">
                {w.projects.map((p) => {
                  const ProjectIcon = getProjectIcon(p.iconId);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="chat-menu-item"
                      onClick={() => {
                        moveToProject(activeMenuChat.id, p.id);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="chat-menu-lead">
                        <ProjectIcon
                          size={14}
                          style={{ color: p.color || "var(--text-secondary)" }}
                          aria-hidden="true"
                        />
                        <span>{p.name}</span>
                      </span>
                    </button>
                  );
                })}
                <div className="menu-separator" role="separator" />
                <button
                  type="button"
                  className="chat-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    handleCreateProject();
                  }}
                >
                  <span className="chat-menu-lead">
                    <Plus size={14} aria-hidden="true" />
                    <span>New project</span>
                  </span>
                </button>
              </div>
            )}
          </div>
          <div className="menu-separator" role="separator" />
          <button
            type="button"
            className="chat-menu-item"
            disabled={w.sending}
            onClick={() => {
              setArchivedIds((prev) => [...prev, activeMenuChat.id]);
              setOpenMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Archive size={14} aria-hidden="true" />
              <span>Archive</span>
            </span>
            <span className="chat-menu-kbd">A</span>
          </button>
          <button
            type="button"
            className="chat-menu-item danger"
            disabled={w.sending}
            onClick={() => {
              const id = activeMenuChat.id;
              setOpenMenu(null);
              void w.remove(id);
            }}
          >
            <span className="chat-menu-lead">
              <Trash2 size={14} aria-hidden="true" />
              <span>Delete</span>
            </span>
          </button>
        </div>
      )}

      {openProjectMenu && activeProjectMenu && (
        <div
          className="chat-menu-popover chat-menu-floating project-menu-floating"
          style={{ top: openProjectMenu.top, left: openProjectMenu.left }}
          role="menu"
          aria-label={`Actions for project ${activeProjectMenu.name}`}
        >
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              const p = activeProjectMenu;
              setOpenProjectMenu(null);
              onEditProject(p);
            }}
          >
            <span className="chat-menu-lead">
              <SettingsIcon size={14} aria-hidden="true" />
              <span>Project settings</span>
            </span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              toggleProjectPin(activeProjectMenu.id);
              setOpenProjectMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Pin size={14} aria-hidden="true" />
              <span>
                {pinnedProjectIds.includes(activeProjectMenu.id)
                  ? "Unpin project"
                  : "Pin project"}
              </span>
            </span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              const url = `${window.location.origin}/?project=${activeProjectMenu.id}`;
              void navigator.clipboard?.writeText(url);
              setLinkToast(url);
              window.setTimeout(() => setLinkToast(null), 5000);
              setOpenProjectMenu(null);
            }}
          >
            <span className="chat-menu-lead">
              <Share size={14} aria-hidden="true" />
              <span>Share project</span>
            </span>
          </button>
          <button
            type="button"
            className="chat-menu-item"
            onClick={() => {
              const p = activeProjectMenu;
              setOpenProjectMenu(null);
              onEditProject(p);
            }}
          >
            <span className="chat-menu-lead">
              <Pencil size={14} aria-hidden="true" />
              <span>Rename project</span>
            </span>
          </button>
          <div className="menu-separator" role="separator" />
          <button
            type="button"
            className="chat-menu-item danger"
            onClick={() => {
              const p = activeProjectMenu;
              setOpenProjectMenu(null);
              deleteProject(p);
            }}
          >
            <span className="chat-menu-lead">
              <Trash2 size={14} aria-hidden="true" />
              <span>Delete project</span>
            </span>
          </button>
        </div>
      )}

      {linkToast && (
        <div className="public-link-toast" role="status" aria-live="polite">
          <span className="public-link-toast-icon" aria-hidden="true">✓</span>
          <div className="public-link-toast-copy">
            <strong>Public link copied</strong>
            <span>
              Anyone with the link can view this conversation.{" "}
              <button type="button" onClick={() => onOpenInfo("privacy")}>
                Learn more
              </button>
            </span>
          </div>
          <button
            type="button"
            className="public-link-manage-btn"
            onClick={() => {
              setLinkToast(null);
              onOpenSettings();
            }}
          >
            Manage links
          </button>
          <button
            type="button"
            className="public-link-close-btn"
            aria-label="Dismiss"
            onClick={() => setLinkToast(null)}
          >
            ×
          </button>
        </div>
      )}
    </aside>
  );
}
