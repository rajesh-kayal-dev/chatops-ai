"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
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
  FolderMinus,
  GripVertical,
  LayoutGrid,
  Library,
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

const EXPANDED_PROJECTS_STORAGE_KEY = "chatops_expanded_project_ids";
const PROJECT_CHAT_PREVIEW_LIMIT = 5;

type ChatDragPayload = {
  id: number;
  projectId: string | null;
  groupKey: string;
};
type RowDropIndicator = {
  groupKey: string;
  chatId: number;
  position: "before" | "after";
};

function applySavedOrder(chats: Conversation[], orderedIds: number[] | undefined): Conversation[] {
  if (!orderedIds?.length) return chats;
  const byId = new Map(chats.map((chat) => [chat.id, chat]));
  const ordered: Conversation[] = [];
  const seen = new Set<number>();
  for (const id of orderedIds) {
    const chat = byId.get(id);
    if (!chat || seen.has(id)) continue;
    ordered.push(chat);
    seen.add(id);
  }
  for (const chat of chats) {
    if (seen.has(chat.id)) continue;
    ordered.push(chat);
    seen.add(chat.id);
  }
  return ordered;
}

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
  const [expandedProjectIds, setExpandedProjectIds] = useState<string[]>([]);
  const [expandedProjectsHydrated, setExpandedProjectsHydrated] = useState(false);
  const [showAllProjectChats, setShowAllProjectChats] = useState<string[]>([]);
  const [draggingChat, setDraggingChat] = useState<ChatDragPayload | null>(null);
  const [rowDropIndicator, setRowDropIndicator] = useState<RowDropIndicator | null>(null);
  const [dragOverProjectId, setDragOverProjectId] = useState<string | null>(null);
  const [recentsDragOver, setRecentsDragOver] = useState(false);
  const [moveToast, setMoveToast] = useState<{
    message: string;
    undo?: { chatId: number; projectId: string | null };
  } | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const moveToastTimerRef = useRef<number | null>(null);
  const draggingChatRef = useRef<ChatDragPayload | null>(null);
  const closeAccountMenu = useCallback(() => setAccountMenuOpen(false), []);

  useClickOutside(accountMenuRef, accountMenuOpen, closeAccountMenu);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(EXPANDED_PROJECTS_STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) {
        setExpandedProjectIds(stored.filter((id): id is string => typeof id === "string"));
      }
    } catch {
      /* Ignore corrupt or unavailable storage. */
    }
    setExpandedProjectsHydrated(true);
  }, []);

  useEffect(() => {
    if (!expandedProjectsHydrated) return;
    try {
      window.localStorage.setItem(EXPANDED_PROJECTS_STORAGE_KEY, JSON.stringify(expandedProjectIds));
    } catch {
      /* Storage may be blocked. */
    }
  }, [expandedProjectIds, expandedProjectsHydrated]);

  useEffect(() => () => {
    if (moveToastTimerRef.current !== null) window.clearTimeout(moveToastTimerRef.current);
  }, []);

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
    const pinnedOrder = w.orderByGroup.pinned ?? [];
    if (isPinned) {
      if (pinnedOrder.includes(chatId)) {
        w.setChatOrderGroup(
          "pinned",
          pinnedOrder.filter((id) => id !== chatId)
        );
      }
    } else {
      w.setChatOrderGroup("pinned", [
        chatId,
        ...pinnedOrder.filter((id) => id !== chatId),
      ]);
    }
    if (w.token) {
      void apiRequest(`/api/workspace/pins/${chatId}`, w.token, {
        method: isPinned ? "DELETE" : "POST",
      }).catch(() => undefined);
    }
  };

  const showMoveToast = (next: {
    message: string;
    undo?: { chatId: number; projectId: string | null };
  }) => {
    if (moveToastTimerRef.current !== null) window.clearTimeout(moveToastTimerRef.current);
    setMoveToast(next);
    moveToastTimerRef.current = window.setTimeout(() => {
      setMoveToast(null);
      moveToastTimerRef.current = null;
    }, next.undo ? 6500 : 3500);
  };

  const expandProject = (projectId: string) => {
    setExpandedProjectIds((current) =>
      current.includes(projectId) ? current : [...current, projectId]
    );
  };

  const toggleProjectExpanded = (projectId: string) => {
    setExpandedProjectIds((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId]
    );
  };

  const moveChatToProject = async (chatId: number, projectId: string | null) => {
    const chat = w.conversations.find((item) => item.id === chatId);
    const previousProjectId = chat?.projectId ?? null;
    if (!chat || previousProjectId === projectId) return;
    if (projectId) expandProject(projectId);
    const result = await w.moveConversationToProject(chatId, projectId);
    if (result.stale) return;
    if (!result.ok) {
      showMoveToast({ message: "Couldn't move chat. Reverted." });
      return;
    }
    const previousProject = previousProjectId
      ? w.projects.find((project) => project.id === previousProjectId)
      : null;
    const targetProject = projectId
      ? w.projects.find((project) => project.id === projectId)
      : null;
    const message = targetProject
      ? `Moved to ${targetProject.name}`
      : previousProject
        ? `Removed from ${previousProject.name}`
        : "Moved to Recents";
    const fallbackNotice = result.fallback
      ? " · Saved locally (server sync unavailable)"
      : "";
    showMoveToast({
      message: `${message}${fallbackNotice}`,
      undo: { chatId, projectId: previousProjectId },
    });
  };

  const undoMove = async () => {
    const undo = moveToast?.undo;
    if (!undo) return;
    if (moveToastTimerRef.current !== null) {
      window.clearTimeout(moveToastTimerRef.current);
      moveToastTimerRef.current = null;
    }
    setMoveToast(null);
    if (undo.projectId) expandProject(undo.projectId);
    const result = await w.moveConversationToProject(undo.chatId, undo.projectId);
    if (result.stale) return;
    if (result.ok) {
      showMoveToast({
        message: result.fallback
          ? "Move undone · Saved locally (server sync unavailable)"
          : "Move undone",
      });
    } else {
      showMoveToast({ message: "Couldn't undo move. Reverted." });
    }
  };

  const clearDragState = () => {
    draggingChatRef.current = null;
    setDraggingChat(null);
    setRowDropIndicator(null);
    setDragOverProjectId(null);
    setRecentsDragOver(false);
  };

  const draggedChatIdFromEvent = (event: DragEvent<HTMLElement>) => {
    const raw =
      event.dataTransfer.getData("application/x-chatops-chat-id") ||
      event.dataTransfer.getData("text/plain");
    const parsed = Number(raw);
    return raw.trim() && Number.isInteger(parsed) ? parsed : null;
  };

  const startChatDrag = (
    event: DragEvent<HTMLDivElement>,
    chat: Conversation,
    groupKey: string
  ) => {
    if (editingChatId === chat.id) {
      event.preventDefault();
      return;
    }
    setOpenMenu(null);
    setOpenProjectMenu(null);
    const nextDrag = { id: chat.id, projectId: chat.projectId, groupKey };
    draggingChatRef.current = nextDrag;
    setDraggingChat(nextDrag);
    setRowDropIndicator(null);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-chatops-chat-id", String(chat.id));
    event.dataTransfer.setData("application/x-chatops-source-group", groupKey);
    event.dataTransfer.setData("text/plain", String(chat.id));
    const ghost = document.createElement("div");
    ghost.className = "chat-drag-ghost";
    ghost.textContent = chat.title;
    ghost.style.width = `${Math.max(150, Math.min(220, event.currentTarget.offsetWidth))}px`;
    document.body.appendChild(ghost);
    event.dataTransfer.setDragImage(ghost, 18, 18);
    window.setTimeout(() => ghost.remove(), 0);
  };

  const groupChatsFor = (groupKey: string): Conversation[] => {
    if (groupKey === "pinned") {
      return applySavedOrder(
        w.conversations.filter((chat) => w.pins.includes(chat.id)),
        w.orderByGroup.pinned
      );
    }
    if (groupKey === "recents") {
      return applySavedOrder(
        w.conversations.filter(
          (chat) =>
            !chat.projectId &&
            !w.pins.includes(chat.id) &&
            !archivedIds.includes(chat.id)
        ),
        w.orderByGroup.recents
      );
    }
    if (groupKey.startsWith("project:")) {
      const projectId = groupKey.slice("project:".length);
      return applySavedOrder(
        w.conversations.filter(
          (chat) =>
            chat.projectId === projectId && !archivedIds.includes(chat.id)
        ),
        w.orderByGroup[groupKey]
      );
    }
    return [];
  };

  const handleRowDragOver = (
    event: DragEvent<HTMLDivElement>,
    chat: Conversation,
    groupKey: string
  ) => {
    const drag = draggingChatRef.current ?? draggingChat;
    if (!drag || drag.groupKey !== groupKey) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (drag.id === chat.id) {
      setRowDropIndicator((current) =>
        current && current.groupKey === groupKey ? null : current
      );
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const position: "before" | "after" =
      event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    setRowDropIndicator((current) =>
      current &&
      current.groupKey === groupKey &&
      current.chatId === chat.id &&
      current.position === position
        ? current
        : { groupKey, chatId: chat.id, position }
    );
    if (dragOverProjectId) setDragOverProjectId(null);
    if (recentsDragOver) setRecentsDragOver(false);
  };

  const handleRowDragLeave = (
    event: DragEvent<HTMLDivElement>,
    chat: Conversation,
    groupKey: string
  ) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setRowDropIndicator((current) =>
      current && current.groupKey === groupKey && current.chatId === chat.id
        ? null
        : current
    );
  };

  const handleRowDrop = (
    event: DragEvent<HTMLDivElement>,
    chat: Conversation,
    groupKey: string
  ) => {
    const drag = draggingChatRef.current ?? draggingChat;
    if (!drag || drag.groupKey !== groupKey) return;
    event.preventDefault();
    event.stopPropagation();
    if (drag.id === chat.id) {
      clearDragState();
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerPosition: "before" | "after" =
      event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    const position =
      rowDropIndicator &&
      rowDropIndicator.groupKey === groupKey &&
      rowDropIndicator.chatId === chat.id
        ? rowDropIndicator.position
        : pointerPosition;
    const orderedIds = groupChatsFor(groupKey)
      .map((item) => item.id)
      .filter((id) => id !== drag.id);
    const targetIndex = orderedIds.indexOf(chat.id);
    clearDragState();
    if (targetIndex === -1) return;
    orderedIds.splice(targetIndex + (position === "after" ? 1 : 0), 0, drag.id);
    w.setChatOrderGroup(groupKey, orderedIds);
  };

  const handleProjectDragOver = (event: DragEvent<HTMLElement>, projectId: string) => {
    const drag = draggingChat ?? draggingChatRef.current;
    if (!drag || drag.projectId === projectId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverProjectId !== projectId) setDragOverProjectId(projectId);
    if (recentsDragOver) setRecentsDragOver(false);
  };

  const handleProjectDragLeave = (event: DragEvent<HTMLElement>, projectId: string) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setDragOverProjectId((current) => (current === projectId ? null : current));
  };

  const handleProjectDrop = (event: DragEvent<HTMLElement>, projectId: string) => {
    const drag = draggingChat ?? draggingChatRef.current;
    if (!drag) return;
    event.preventDefault();
    event.stopPropagation();
    const chatId = draggedChatIdFromEvent(event) ?? drag.id;
    clearDragState();
    if (drag.projectId === projectId) return;
    const chat = w.conversations.find((item) => item.id === chatId);
    if (chat && chat.projectId === projectId) return;
    void moveChatToProject(chatId, projectId);
  };

  const handleRecentsDragOver = (event: DragEvent<HTMLElement>) => {
    const drag = draggingChat ?? draggingChatRef.current;
    if (!drag?.projectId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (!recentsDragOver) setRecentsDragOver(true);
    if (dragOverProjectId) setDragOverProjectId(null);
  };

  const handleRecentsDragLeave = (event: DragEvent<HTMLElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setRecentsDragOver(false);
  };

  const handleRecentsDrop = (event: DragEvent<HTMLElement>) => {
    const drag = draggingChat ?? draggingChatRef.current;
    if (!drag?.projectId) return;
    event.preventDefault();
    event.stopPropagation();
    const chatId = draggedChatIdFromEvent(event) ?? drag.id;
    clearDragState();
    void moveChatToProject(chatId, null);
  };

  const activeMenuChat = openMenu
    ? w.conversations.find((c) => c.id === openMenu.chatId) ?? null
    : null;

  const row = (
    chat: Conversation,
    options: { inProject?: boolean; groupKey: string }
  ) => {
    const isPinned = w.pins.includes(chat.id);
    const isMenuOpen = openMenu?.chatId === chat.id;
    const isEditing = editingChatId === chat.id;
    const isDragging = draggingChat?.id === chat.id;
    const dropPosition =
      rowDropIndicator &&
      rowDropIndicator.groupKey === options.groupKey &&
      rowDropIndicator.chatId === chat.id
        ? rowDropIndicator.position
        : null;
    return (
      <div
        className={`conversation-row ${w.active === chat.id ? "active" : ""}${isMenuOpen ? " menu-open" : ""}${isDragging ? " is-dragging" : ""}${options.inProject ? " project-chat-row" : ""}${dropPosition ? ` has-drop-indicator drop-indicator-${dropPosition}` : ""}`}
        key={chat.id}
        draggable={!isEditing}
        onDragStart={(e) => startChatDrag(e, chat, options.groupKey)}
        onDragOver={(e) => handleRowDragOver(e, chat, options.groupKey)}
        onDragLeave={(e) => handleRowDragLeave(e, chat, options.groupKey)}
        onDrop={(e) => handleRowDrop(e, chat, options.groupKey)}
        onDragEnd={clearDragState}
        data-chat-id={chat.id}
        data-project-id={chat.projectId ?? undefined}
        data-group-key={options.groupKey}
        data-drop-position={dropPosition ?? undefined}
      >
        <span className="row-drag-handle" data-drag-handle aria-hidden="true">
          <GripVertical size={12} />
        </span>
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
            title={chat.title}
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

  const pinnedChats = applySavedOrder(
    w.conversations.filter((chat) => w.pins.includes(chat.id)),
    w.orderByGroup.pinned
  );
  const recent = applySavedOrder(
    w.conversations.filter(
      (item) =>
        !item.projectId &&
        !w.pins.includes(item.id) &&
        !archivedIds.includes(item.id)
    ),
    w.orderByGroup.recents
  );

  function handleCreateProject() {
    if (!w.account) {
      onOpenAuth();
      if (window.matchMedia("(max-width: 900px)").matches) close();
      return;
    }
    onCreateProject();
  }

  const isCollapsed = !isOpen;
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
    setExpandedProjectIds((current) => current.filter((id) => id !== project.id));
    setShowAllProjectChats((current) => current.filter((id) => id !== project.id));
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
          title="New chat"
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
          title="API"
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
          title="Plugins"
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
        <Link
          id="nav-library"
          href="/library"
          aria-label="Library"
          title="Library"
          data-nav="library"
          className={`nav-item flex items-center gap-2.5 whitespace-nowrap overflow-hidden${
            isCollapsed ? " w-10 h-10 justify-center shrink-0" : ""
          }`}
          onClick={() => {
            if (window.matchMedia("(max-width: 900px)").matches) close();
          }}
        >
          <Library size={17} aria-hidden="true" className="shrink-0" />
          {!isCollapsed && <span className="min-w-0 truncate">Library</span>}
        </Link>
        {w.account && (
          <button
            id="nav-inbox"
            aria-label="Inbox"
            title="Inbox"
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
            pinnedChats.map((chat) => row(chat, { groupKey: "pinned" }))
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
              const isExpanded = expandedProjectIds.includes(project.id);
              const projectGroupKey = `project:${project.id}`;
              const projectChats = applySavedOrder(
                w.conversations.filter(
                  (chat) =>
                    chat.projectId === project.id &&
                    !archivedIds.includes(chat.id)
                ),
                w.orderByGroup[projectGroupKey]
              );
              const isShowingAllChats = showAllProjectChats.includes(project.id);
              const visibleProjectChats = isShowingAllChats
                ? projectChats
                : projectChats.slice(0, PROJECT_CHAT_PREVIEW_LIMIT);
              const projectDropAvailable = Boolean(
                draggingChat && draggingChat.projectId !== project.id
              );
              const projectDropOver = dragOverProjectId === project.id;
              return (
                <details
                  key={project.id}
                  className={`project${isExpanded ? " is-expanded" : ""}${projectDropAvailable ? " is-drop-available" : ""}${projectDropOver ? " is-drop-over" : ""}`}
                  open={isExpanded}
                  data-project-id={project.id}
                  onDragOver={(e) => handleProjectDragOver(e, project.id)}
                  onDragLeave={(e) => handleProjectDragLeave(e, project.id)}
                  onDrop={(e) => handleProjectDrop(e, project.id)}
                >
                  <summary
                    className="section-toggle project-summary-row"
                    aria-expanded={isExpanded}
                    onClick={(e) => {
                      if (
                        (e.target as HTMLElement).closest(
                          ".project-row-icon-btn, .project-menu-trigger"
                        )
                      ) {
                        return;
                      }
                      e.preventDefault();
                      setOpenProjectMenu(null);
                      toggleProjectExpanded(project.id);
                    }}
                  >
                    <span className="project-row-lead">
                      <ChevronRight
                        size={12}
                        className="project-expand-chevron"
                        aria-hidden="true"
                      />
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
                      <span className="project-row-name">{project.name}</span>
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
                  {isExpanded && (
                    <div className="project-chat-list">
                      {visibleProjectChats.map((chat) =>
                        row(chat, {
                          inProject: true,
                          groupKey: projectGroupKey,
                        })
                      )}
                      {!projectChats.length && (
                        <p className="project-chat-empty">No chats in this project</p>
                      )}
                      {projectChats.length > PROJECT_CHAT_PREVIEW_LIMIT && (
                        <button
                          type="button"
                          className="project-show-more"
                          aria-expanded={isShowingAllChats}
                          onClick={() =>
                            setShowAllProjectChats((current) =>
                              current.includes(project.id)
                                ? current.filter((id) => id !== project.id)
                                : [...current, project.id]
                            )
                          }
                        >
                          {isShowingAllChats ? "Show less" : "Show more"}
                        </button>
                      )}
                    </div>
                  )}
                </details>
              );
            })
          )}
        </details>

        <details
          open
          className={`recents-collapsible${draggingChat?.projectId ? " is-drop-available" : ""}${recentsDragOver ? " is-drop-over" : ""}`}
          onDragOver={handleRecentsDragOver}
          onDragLeave={handleRecentsDragLeave}
          onDrop={handleRecentsDrop}
        >
          <summary className="section-toggle section-toggle-inline">
            <span>Recents</span>
            <ChevronDown size={12} aria-hidden="true" />
          </summary>
          {draggingChat?.projectId && (
            <div className={`recents-drop-zone${recentsDragOver ? " is-drop-over" : ""}`}>
              <span>Drop here to remove from project</span>
            </div>
          )}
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
            recent
              .slice(0, showAll ? undefined : 8)
              .map((chat) => row(chat, { groupKey: "recents" }))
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
                <span>Move to project...</span>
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
                      disabled={p.id === activeMenuChat.projectId}
                      onClick={() => {
                        if (p.id !== activeMenuChat.projectId) {
                          void moveChatToProject(activeMenuChat.id, p.id);
                        }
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
          {activeMenuChat.projectId && (
            <button
              type="button"
              className="chat-menu-item"
              onClick={() => {
                const id = activeMenuChat.id;
                setOpenMenu(null);
                void moveChatToProject(id, null);
              }}
            >
              <span className="chat-menu-lead">
                <FolderMinus size={14} aria-hidden="true" />
                <span>Remove from project</span>
              </span>
            </button>
          )}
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

      {moveToast && (
        <div className="project-move-toast" role="status" aria-live="polite">
          <span title={moveToast.message}>{moveToast.message}</span>
          {moveToast.undo && (
            <button
              type="button"
              className="project-move-undo"
              onClick={() => void undoMove()}
            >
              Undo
            </button>
          )}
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
