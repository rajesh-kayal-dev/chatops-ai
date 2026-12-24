(() => {
  "use strict";

  const appShell = document.getElementById("app-shell");
  const sidebar = document.getElementById("sidebar");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const sidebarCollapseBtn = document.getElementById("sidebar-collapse-btn");
  const collapsedToggleBtn = document.getElementById("collapsed-toggle-btn");
  const headerSearchBtn = document.getElementById("header-search-btn");
  const topbarAuth = document.getElementById("topbar-auth");

  const navInbox = document.getElementById("nav-inbox");

  const pinnedToggleBtn = document.getElementById("pinned-toggle-btn");
  const pinnedSectionBody = document.getElementById("pinned-section-body");
  const pinnedEmpty = document.getElementById("pinned-empty");
  const recentsToggleBtn = document.getElementById("recents-toggle-btn");
  const recentsSectionBody = document.getElementById("recents-section-body");
  const recentsEmpty = document.getElementById("recents-empty");
  const recentsList = document.getElementById("recents-list");
  const projectsAddBtn = document.getElementById("projects-add-btn");
  const projectsEmpty = document.getElementById("projects-empty");
  const projectsList = document.getElementById("projects-list");

  const sidebarLoggedOut = document.getElementById("sidebar-logged-out");
  const sidebarLoggedIn = document.getElementById("sidebar-logged-in");
  const accountMenuBtn = document.getElementById("account-menu-btn");
  const accountMenu = document.getElementById("account-menu");
  const accountAvatar = document.getElementById("account-avatar");
  const accountName = document.getElementById("account-name");
  const accountPlan = document.getElementById("account-plan");
  const accountDevicesBtn = document.getElementById("account-devices-btn");
  const openAccountModalBtn = document.getElementById("open-account-modal-btn");
  const openSettingsModalBtn = document.getElementById("open-settings-modal-btn");

  const accountModalBackdrop = document.getElementById("account-modal-backdrop");
  const accountModal = document.getElementById("account-modal");
  const accountModalCloseBtn = document.getElementById("account-modal-close-btn");
  const accountModalAvatar = document.getElementById("account-modal-avatar");
  const accountModalName = document.getElementById("account-modal-name");
  const accountModalEmail = document.getElementById("account-modal-email");
  const accountModalProviderIcon = document.getElementById("account-modal-provider-icon");
  const accountUpdatesCheckbox = document.getElementById("account-updates-checkbox");
  const accountModalSignoutBtn = document.getElementById("account-modal-signout-btn");

  const settingsModalBackdrop = document.getElementById("settings-modal-backdrop");
  const settingsModal = document.getElementById("settings-modal");
  const settingsCloseBtn = document.getElementById("settings-close-btn");
  const settingsSignoutBtn = document.getElementById("settings-signout-btn");
  const settingsAvatar = document.getElementById("settings-avatar");
  const settingsProfileName = document.getElementById("settings-profile-name");
  const settingsProfileEmail = document.getElementById("settings-profile-email");
  const settingsProviderIcon = document.getElementById("settings-provider-icon");
  const settingsUpdatesCheckbox = document.getElementById("settings-updates-checkbox");
  const profileEditForm = document.getElementById("profile-edit-form");
  const profileEditInput = document.getElementById("profile-edit-input");
  const profileEditCancel = document.getElementById("profile-edit-cancel");
  const connectorsSearchInput = document.getElementById("connectors-search-input");
  const connectorsGrid = document.getElementById("connectors-grid");
  const connectorsEmpty = document.getElementById("connectors-empty");

  const announcementBanner = document.getElementById("announcement-banner");
  const announcementClose = document.getElementById("announcement-close");

  const promptForm = document.getElementById("prompt-form");
  const promptInput = document.getElementById("prompt-input");
  const submitBtn = document.getElementById("submit-btn");
  const attachmentsWrap = document.getElementById("composer-attachments");
  const submissionLog = document.getElementById("submission-log");

  const modelLabel = document.getElementById("model-label");
  const presetLabel = document.getElementById("preset-label");

  const fileUploadInput = document.getElementById("file-upload-input");
  const menuUploadBtn = document.getElementById("menu-upload-btn");
  const menuPluginsBtn = document.getElementById("menu-plugins-btn");
  const pluginsSubmenu = document.getElementById("plugins-submenu");
  const voiceTypeBtn = document.getElementById("voice-type-btn");
  const voiceModeBtn = document.getElementById("voice-mode-btn");
  const voiceBackdrop = document.getElementById("voice-mode-backdrop");
  const voiceCloseBtn = document.getElementById("voice-close-btn");
  const voiceEndBtn = document.getElementById("voice-end-btn");
  const voiceMuteBtn = document.getElementById("voice-mute-btn");
  const voiceTalkBtn = document.getElementById("voice-talk-btn");
  const voiceSpeakBtn = document.getElementById("voice-speak-btn");
  const voiceGlobeTrigger = document.getElementById("voice-globe-trigger");
  const voiceGlobeCanvas = document.getElementById("voice-globe-canvas");
  const voiceTitleText = document.getElementById("voice-dialog-title");
  const voiceStatusText = document.getElementById("voice-status-text");

  const extraSuggestions = document.getElementById("extra-suggestions");
  const viewMoreBtn = document.getElementById("view-more-btn");
  const viewMoreLabel = document.getElementById("view-more-label");

  const authBackdrop = document.getElementById("auth-modal-backdrop");
  const authDialog = document.getElementById("auth-dialog");
  const authCloseBtn = document.getElementById("auth-close-btn");
  const googleAuthBtn = document.getElementById("google-auth-btn");
  const authForm = document.getElementById("auth-form");
  const authEmailInput = document.getElementById("auth-email-input");
  const authError = document.getElementById("auth-error");
  const authUpdatesCheckbox = document.getElementById("auth-updates-checkbox");

  const infoBackdrop = document.getElementById("info-modal-backdrop");
  const infoCloseBtn = document.getElementById("info-close-btn");
  const infoOkBtn = document.getElementById("info-ok-btn");
  const infoTitle = document.getElementById("info-dialog-title");
  const infoBody = document.getElementById("info-dialog-body");

  const toastEl = document.getElementById("toast");

  const state = {
    mode: "Chat",
    preset: "Auto",
    model: "Model",
    webSearch: true,
    generateImage: false,
    plugins: [],
    projects: [],
    attachments: [],
    submissions: [],
    userEmail: null,
    userName: "",
    userProvider: "google", // "google" | "email"
    userPlan: "free", // "free" | "plus"
    theme: "dark", // "system" | "light" | "dark"
    notifications: {
      sessionInApp: true,
      finishedEmail: true,
      dailyDigest: true,
      productInApp: true,
      productEmail: false,
    },
    connectedConnectors: [],
    connectedPlugins: [],
    webTravelConfig: {
      web: true,
      travel: true,
      movies: true,
      configured: false,
    },
    githubStarred: false,
  };

  const STORAGE_KEY = "chatops_workspace_state";

  function loadPersistedState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        if (typeof saved.userEmail === "string" || saved.userEmail === null) {
          state.userEmail = saved.userEmail;
        }
        if (typeof saved.userName === "string") state.userName = saved.userName;
        if (saved.userProvider === "google" || saved.userProvider === "email") {
          state.userProvider = saved.userProvider;
        }
        if (saved.userPlan === "free" || saved.userPlan === "plus") {
          state.userPlan = saved.userPlan;
        }
        if (saved.theme === "system" || saved.theme === "light" || saved.theme === "dark") {
          state.theme = saved.theme;
        }
        if (saved.notifications && typeof saved.notifications === "object") {
          state.notifications = { ...state.notifications, ...saved.notifications };
        }
        if (Array.isArray(saved.connectedConnectors)) {
          state.connectedConnectors = saved.connectedConnectors.filter((id) => typeof id === "string");
        }
        if (Array.isArray(saved.connectedPlugins)) {
          state.connectedPlugins = saved.connectedPlugins.filter((id) => typeof id === "string");
        }
        if (saved.webTravelConfig && typeof saved.webTravelConfig === "object") {
          state.webTravelConfig = {
            web: saved.webTravelConfig.web !== false,
            travel: saved.webTravelConfig.travel !== false,
            movies: saved.webTravelConfig.movies !== false,
            configured: Boolean(saved.webTravelConfig.configured),
          };
        }
        if (Array.isArray(saved.projects)) {
          state.projects = saved.projects
            .map((item, idx) => {
              if (typeof item === "string") {
                return { id: `proj-legacy-${idx}`, name: item, iconId: "folder", color: "#3b9eff" };
              }
              if (item && typeof item === "object" && typeof item.name === "string") {
                return {
                  id: typeof item.id === "string" ? item.id : `proj-${idx}`,
                  name: item.name,
                  iconId: typeof item.iconId === "string" ? item.iconId : "folder",
                  color: typeof item.color === "string" ? item.color : "#ecebe6",
                  memory: typeof item.memory === "string" ? item.memory : "Default memory",
                };
              }
              return null;
            })
            .filter(Boolean);
        }
        if (typeof saved.githubStarred === "boolean") {
          state.githubStarred = saved.githubStarred;
        }
      }
    } catch {
      // Ignore storage access or parse errors
    }
  }

  function savePersistedState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          userEmail: state.userEmail,
          userName: state.userName,
          userProvider: state.userProvider,
          userPlan: state.userPlan,
          theme: state.theme,
          notifications: state.notifications,
          connectedConnectors: state.connectedConnectors,
          connectedPlugins: state.connectedPlugins,
          webTravelConfig: state.webTravelConfig,
          projects: state.projects,
          githubStarred: state.githubStarred,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  function deriveNameFromEmail(email) {
    if (!email) return "User";
    const local = email.split("@")[0] || "User";
    const cleaned = local.replace(/[._-]+/g, " ").replace(/\d+/g, "").trim();
    if (!cleaned) return "User";
    return cleaned
      .split(/\s+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }

  function getFirstName(fullName) {
    const trimmed = (fullName || "User").trim();
    return trimmed.split(/\s+/)[0] || "User";
  }

  const connectorsCatalog = [
    {
      id: "drive",
      name: "Drive",
      desc: "Find and manage files in Google Drive.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#4285F4" d="M8.2 3.5l6.8 11.7H22L15.2 3.5z"/><path fill="#0F9D58" d="M2 15.2L8.2 3.5l3.5 6L5.5 21.2z"/><path fill="#F4B400" d="M5.5 21.2l3.5-6h13l-3.5 6z"/></svg>',
    },
    {
      id: "docs",
      name: "Docs",
      desc: "Create, read, and edit Google Docs.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="4.5" y="2.5" width="15" height="19" rx="2" fill="#4285F4"/><rect x="8" y="8" width="8" height="1.7" rx="0.8" fill="#fff"/><rect x="8" y="11.5" width="8" height="1.7" rx="0.8" fill="#fff"/><rect x="8" y="15" width="5.5" height="1.7" rx="0.8" fill="#fff"/></svg>',
    },
    {
      id: "notion",
      name: "Notion",
      desc: "Look up your documents.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3.5" y="3" width="17" height="18" rx="2.5" fill="#fff"/><path d="M8.2 7.5h2.2l4.4 6.6V7.5h1.9v9h-2l-4.6-6.8v6.8H8.2v-9z" fill="#181818"/></svg>',
    },
    {
      id: "gmail",
      name: "Gmail",
      desc: "Connect your email account.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#EA4335" d="M3 7.5v10a1.5 1.5 0 0 0 1.5 1.5H6V10l6 4.5L18 10v9h1.5A1.5 1.5 0 0 0 21 17.5v-10L12 14 3 7.5z"/><path fill="#FBBC05" d="M18 10v9h1.5A1.5 1.5 0 0 0 21 17.5v-10L18 10z"/><path fill="#34A853" d="M3 7.5L6 10v9H4.5A1.5 1.5 0 0 1 3 17.5v-10z"/><path fill="#4285F4" d="M18 5.5L12 10 6 5.5H4.5A1.5 1.5 0 0 0 3 7v.5L12 14l9-6.5V7a1.5 1.5 0 0 0-1.5-1.5H18z"/></svg>',
    },
    {
      id: "linear",
      name: "Linear",
      desc: "Track issues, projects, and cycles.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" fill="#5E6AD2"/><path d="M5.2 14.4l4.4 4.4M4.1 10.6l9.3 9.3M6.2 7.1l10.7 10.7" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>',
    },
    {
      id: "calendar",
      name: "Calendar",
      desc: "Connect your Google Calendar.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="4" width="18" height="17" rx="2.5" fill="#fff"/><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5V9H3V6.5z" fill="#4285F4"/><rect x="16" y="16" width="5" height="5" rx="1" fill="#34A853"/><text x="12" y="17.2" text-anchor="middle" font-size="8.2" font-weight="700" font-family="sans-serif" fill="#1F2937">31</text></svg>',
    },
    {
      id: "slides",
      name: "Slides",
      desc: "Read and edit slides in your presentations.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="4.5" y="2.5" width="15" height="19" rx="2" fill="#F4B400"/><rect x="7.5" y="8" width="9" height="7" rx="1" fill="#fff"/></svg>',
    },
    {
      id: "sheets",
      name: "Sheets",
      desc: "Read, edit, and format your spreadsheets.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><rect x="4.5" y="2.5" width="15" height="19" rx="2" fill="#0F9D58"/><rect x="7.5" y="8" width="9" height="8" rx="0.8" fill="none" stroke="#fff" stroke-width="1.4"/><line x1="7.5" y1="12" x2="16.5" y2="12" stroke="#fff" stroke-width="1.3"/><line x1="12" y1="8" x2="12" y2="16" stroke="#fff" stroke-width="1.3"/></svg>',
    },
    {
      id: "dropbox",
      name: "Dropbox",
      desc: "Browse, read, and organize your Dropbox files.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#0061FF" d="M7.5 4L3 7l4.5 3L12 7 7.5 4zm9 0L12 7l4.5 3L21 7l-4.5-3zM3 13l4.5 3L12 13l-4.5-3L3 13zm13.5-3L12 13l4.5 3 4.5-3-4.5-3zM7.5 17.5L12 20.5l4.5-3-4.5-3-4.5 3z"/></svg>',
    },
    {
      id: "vercel",
      name: "Vercel",
      desc: "Manage deployments and projects.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><polygon points="12 4 21.5 20 2.5 20" fill="currentColor"/></svg>',
    },
    {
      id: "supabase",
      name: "Supabase",
      desc: "Query databases and manage backend services.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#3ECF8E" d="M13.3 2.6c.4-.5 1.3-.2 1.3.5v7.5h6c.8 0 1.2.9.7 1.5l-10.6 10c-.4.5-1.3.2-1.3-.5v-7.5H3.4c-.8 0-1.2-.9-.7-1.5L13.3 2.6z"/></svg>',
    },
    {
      id: "wordpress",
      name: "WordPress",
      desc: "Draft, publish, and organize site posts.",
      icon: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="12" r="9" fill="#21759B"/><path d="M6.8 9.2l3.1 8.2M11.6 9.2l2.9 8.2M16.9 9.2l-2.4 8.2M6.8 9.2h2.1M11 9.2h1.6" stroke="#fff" stroke-width="1.35" stroke-linecap="round"/></svg>',
    },
  ];

  const infoCopy = {
    about: {
      title: "About this workspace",
      body: "ChatOps is a minimal, local HTML/CSS/JavaScript workspace template designed for comparing prompts, switching interaction modes, and exploring AI ideas without clutter or external dependencies.",
    },
    terms: {
      title: "Terms of Use",
      body: "This static template runs entirely in your browser. No data is transmitted to a server, and no external account is created when you test the sign-in dialog.",
    },
    privacy: {
      title: "Privacy Policy",
      body: "Prompts, selected options, and sample login state remain strictly inside local browser memory and reset when you refresh the page.",
    },
    cookies: {
      title: "Cookies",
      body: "This page does not set tracking cookies or connect to third-party analytics services.",
    },
  };

  let lastFocusedElement = null;
  let toastTimer = null;

  const isMobileViewport = () => window.matchMedia("(max-width: 900px)").matches;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  /* Sidebar & Responsive Drawer */
  function setDrawerOpen(open) {
    appShell.classList.toggle("is-drawer-open", open);
    drawerBackdrop.hidden = !open;
    mobileMenuBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      sidebarCollapseBtn.focus();
    } else if (isMobileViewport()) {
      mobileMenuBtn.focus();
    }
  }

  function setDesktopSidebarCollapsed(collapsed, viaKeyboard = false) {
    appShell.classList.toggle("is-sidebar-collapsed", collapsed);
    sidebarCollapseBtn.setAttribute("aria-expanded", String(!collapsed));
    collapsedToggleBtn.setAttribute("aria-expanded", String(!collapsed));
    if (viaKeyboard) {
      if (collapsed) {
        collapsedToggleBtn.focus();
      } else {
        sidebarCollapseBtn.focus();
      }
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  sidebarCollapseBtn.addEventListener("click", (event) => {
    const viaKeyboard = event.detail === 0;
    if (isMobileViewport()) {
      setDrawerOpen(false);
    } else {
      setDesktopSidebarCollapsed(true, viaKeyboard);
    }
  });

  collapsedToggleBtn.addEventListener("click", (event) => {
    setDesktopSidebarCollapsed(false, event.detail === 0);
  });

  headerSearchBtn.addEventListener("click", () => {
    if (isMobileViewport()) {
      setDrawerOpen(false);
    }
    promptInput.focus();
    showToast("Search ready — type to find or start a chat");
  });

  mobileMenuBtn.addEventListener("click", () => {
    const isOpen = appShell.classList.contains("is-drawer-open");
    setDrawerOpen(!isOpen);
  });

  drawerBackdrop.addEventListener("click", () => setDrawerOpen(false));

  window.addEventListener("resize", () => {
    if (!isMobileViewport() && appShell.classList.contains("is-drawer-open")) {
      appShell.classList.remove("is-drawer-open");
      drawerBackdrop.hidden = true;
      mobileMenuBtn.setAttribute("aria-expanded", "false");
    }
  });

  /* Sidebar nav selection */
  const navButtons = Array.from(sidebar.querySelectorAll(".nav-item[data-nav]"));
  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      navButtons.forEach((other) => {
        other.classList.remove("is-active");
        other.removeAttribute("aria-current");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-current", "page");

      const target = btn.getAttribute("data-nav");
      if (target === "new-chat") {
        hideApiViews();
        hidePluginsView();
        state.submissions = [];
        state.attachments = [];
        promptInput.value = "";
        renderAttachments();
        renderSubmissions();
        renderSidebarSections();
        updateSubmitState();
        promptInput.focus();
      } else if (target === "api") {
        hidePluginsView();
        showApiView("landing");
      } else if (target === "plugins") {
        hideApiViews();
        showPluginsView();
      } else {
        hideApiViews();
        hidePluginsView();
        const label = btn.querySelector(".nav-label")?.textContent || target;
        showToast(`${label} view selected`);
      }

      if (isMobileViewport()) {
        setDrawerOpen(false);
      }
    });
  });

  function bindSectionToggle(btn, body) {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!expanded));
      body.hidden = expanded;
    });
  }

  bindSectionToggle(pinnedToggleBtn, pinnedSectionBody);
  bindSectionToggle(recentsToggleBtn, recentsSectionBody);

  function renderSidebarSections() {
    const isSignedIn = Boolean(state.userEmail);

    if (!isSignedIn) {
      pinnedEmpty.innerHTML =
        '<button type="button" class="section-auth-link" data-open-auth="login">Sign in</button> to view pinned chats.';
      recentsEmpty.innerHTML =
        '<button type="button" class="section-auth-link" data-open-auth="login">Log in</button> to view your chats.';
      recentsEmpty.hidden = false;
      recentsList.hidden = true;
      projectsEmpty.innerHTML =
        '<button type="button" class="section-auth-link" data-open-auth="login">Log in</button> to use projects.';
      projectsEmpty.hidden = false;
      projectsList.hidden = true;
      return;
    }

    pinnedEmpty.textContent = "No pinned chats yet.";

    recentsList.innerHTML = "";
    if (state.submissions.length === 0) {
      recentsEmpty.textContent = "No recent chats yet.";
      recentsEmpty.hidden = false;
      recentsList.hidden = true;
    } else {
      recentsEmpty.hidden = true;
      recentsList.hidden = false;
      state.submissions.forEach((entry) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "section-list-item";
        item.textContent = entry.text;
        item.title = entry.text;
        item.addEventListener("click", () => {
          promptInput.value = entry.text;
          resizeTextarea();
          updateSubmitState();
          promptInput.focus();
          if (isMobileViewport()) setDrawerOpen(false);
        });
        recentsList.appendChild(item);
      });
    }

    projectsList.innerHTML = "";
    if (state.projects.length === 0) {
      projectsEmpty.textContent = "No projects yet.";
      projectsEmpty.hidden = false;
      projectsList.hidden = true;
    } else {
      projectsEmpty.hidden = true;
      projectsList.hidden = false;
      state.projects.forEach((proj, index) => {
        const name = typeof proj === "string" ? proj : proj.name;
        const iconId = typeof proj === "string" ? "folder" : proj.iconId;
        const color = typeof proj === "string" ? "#ecebe6" : proj.color;
        const item = document.createElement("button");
        item.type = "button";
        item.className = "section-list-item is-project";

        const displayColor =
          color === "#ecebe6" && document.documentElement.dataset.theme === "light"
            ? "#1e1e1c"
            : color;
        const badge = document.createElement("span");
        badge.className = "project-row-icon";
        badge.title = "Change icon & color";
        const alphaColor = typeof hexToRgba === "function" ? hexToRgba(displayColor, 0.14) : "rgba(30,30,28,0.12)";
        badge.style.backgroundColor = alphaColor;
        badge.style.color = displayColor;
        badge.innerHTML =
          typeof getProjectIconSvg === "function"
            ? getProjectIconSvg(iconId)
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
        badge.addEventListener("click", (event) => {
          event.stopPropagation();
          openProjectModal(index, true);
        });

        const label = document.createElement("span");
        label.className = "project-row-label";
        label.textContent = name;

        item.append(badge, label);
        item.addEventListener("click", () => {
          showToast(`${name} opened`);
          if (isMobileViewport()) setDrawerOpen(false);
        });
        projectsList.appendChild(item);
      });
    }
  }

  projectsAddBtn.addEventListener("click", () => {
    if (!state.userEmail) {
      authError.hidden = true;
      authError.textContent = "";
      openModal(authBackdrop, authCloseBtn);
      return;
    }
    openProjectModal();
  });

  sidebar.addEventListener("click", (event) => {
    const authLink = event.target.closest(".section-auth-link[data-open-auth]");
    if (authLink) {
      if (isMobileViewport() && appShell.classList.contains("is-drawer-open")) {
        setDrawerOpen(false);
      }
      authError.hidden = true;
      authError.textContent = "";
      openModal(authBackdrop, authCloseBtn);
    }
  });

  /* Announcement Banner */
  announcementClose.addEventListener("click", () => {
    announcementBanner.hidden = true;
  });

  document.querySelectorAll(".social-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const platform = btn.getAttribute("data-social");
      showToast(`${platform} link placeholder (offline template)`);
    });
  });

  /* Popover Menus */
  const menuPairs = [
    { trigger: document.getElementById("attach-btn"), menu: document.getElementById("attach-menu") },
    { trigger: document.getElementById("action-btn"), menu: document.getElementById("action-menu") },
    { trigger: document.getElementById("model-btn"), menu: document.getElementById("model-menu") },
    { trigger: accountMenuBtn, menu: accountMenu },
  ];

  function closeAllMenus(returnFocusTo = null) {
    menuPairs.forEach(({ trigger, menu }) => {
      if (!menu.hidden) {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        if (returnFocusTo && trigger === returnFocusTo) {
          trigger.focus();
        }
      }
    });
  }

  function openMenu(trigger, menu, focusFirst = false) {
    const wasOpen = !menu.hidden;
    closeAllMenus();
    if (wasOpen) return;
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    if (focusFirst) {
      const firstItem = menu.querySelector("button[role^='menuitem']");
      if (firstItem) firstItem.focus();
    }
  }

  menuPairs.forEach(({ trigger, menu }) => {
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      openMenu(trigger, menu, false);
    });

    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        if (menu.hidden) {
          event.preventDefault();
          openMenu(trigger, menu, true);
        }
      }
    });

    menu.addEventListener("keydown", (event) => {
      const items = Array.from(menu.querySelectorAll("button[role^='menuitem']"));
      const idx = items.indexOf(document.activeElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1]?.focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeAllMenus(trigger);
      } else if (event.key === "Tab") {
        closeAllMenus();
      }
    });
  });

  document.addEventListener("click", (event) => {
    const clickedInsideMenu = menuPairs.some(
      ({ trigger, menu }) => trigger.contains(event.target) || menu.contains(event.target)
    );
    if (!clickedInsideMenu) {
      closeAllMenus();
    }
  });

  /* Attachment Menu */
  function renderAttachments() {
    attachmentsWrap.innerHTML = "";
    if (state.attachments.length === 0) {
      attachmentsWrap.hidden = true;
      return;
    }
    attachmentsWrap.hidden = false;
    state.attachments.forEach((name, index) => {
      const chip = document.createElement("span");
      chip.className = "attachment-chip";
      const label = document.createElement("span");
      label.textContent = name;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "attachment-remove";
      removeBtn.setAttribute("aria-label", `Remove ${name}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        state.attachments.splice(index, 1);
        renderAttachments();
      });
      chip.append(label, removeBtn);
      attachmentsWrap.appendChild(chip);
    });
  }

  const CHECK_ICON_SVG =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" /></svg>';

  /* Add Menu: Upload, Plugins, Generate image, Web search */
  menuUploadBtn.addEventListener("click", () => {
    closeAllMenus();
    fileUploadInput.click();
  });

  fileUploadInput.addEventListener("change", () => {
    const files = Array.from(fileUploadInput.files || []);
    files.forEach((file) => {
      if (!state.attachments.includes(file.name)) {
        state.attachments.push(file.name);
      }
    });
    fileUploadInput.value = "";
    renderAttachments();
    if (files.length > 0) {
      promptInput.focus();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "u") {
      event.preventDefault();
      fileUploadInput.click();
    }
  });

  menuPluginsBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    const expanded = menuPluginsBtn.getAttribute("aria-expanded") === "true";
    menuPluginsBtn.setAttribute("aria-expanded", String(!expanded));
    pluginsSubmenu.hidden = expanded;
  });

  document.querySelectorAll("[data-plugin]").forEach((option) => {
    option.addEventListener("click", (event) => {
      event.stopPropagation();
      const plugin = option.getAttribute("data-plugin");
      const active = state.plugins.includes(plugin);
      if (active) {
        state.plugins = state.plugins.filter((p) => p !== plugin);
      } else {
        state.plugins.push(plugin);
      }
      const next = !active;
      option.setAttribute("aria-checked", String(next));
      option.classList.toggle("is-checked", next);
      const checkEl = option.querySelector(".menu-check");
      if (checkEl) checkEl.innerHTML = next ? CHECK_ICON_SVG : "";
      showToast(`${plugin} plugin ${next ? "enabled" : "disabled"}`);
    });
  });

  document.querySelectorAll("[data-toggle-tool]").forEach((option) => {
    option.addEventListener("click", (event) => {
      event.stopPropagation();
      const tool = option.getAttribute("data-toggle-tool");
      const key = tool === "Web search" ? "webSearch" : "generateImage";
      state[key] = !state[key];
      const next = state[key];
      option.setAttribute("aria-checked", String(next));
      option.classList.toggle("is-checked", next);
      const checkEl = option.querySelector(".menu-check");
      if (checkEl) checkEl.innerHTML = next ? CHECK_ICON_SVG : "";
      showToast(`${tool} ${next ? "enabled" : "disabled"}`);
    });
  });

  /* Segmented Chat / Agent Toggle */
  function setWorkspaceMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".mode-segment[data-mode]").forEach((other) => {
      const active = other.getAttribute("data-mode") === mode;
      other.classList.toggle("is-active", active);
      other.setAttribute("aria-checked", String(active));
    });
  }

  document.querySelectorAll(".mode-segment[data-mode]").forEach((segment) => {
    segment.addEventListener("click", () => {
      const mode = segment.getAttribute("data-mode");
      if (mode === "Agent" && state.mode !== "Agent") {
        // Open the React + Framer Motion AgentModal over the workspace
        window.dispatchEvent(new CustomEvent("chatops:open-agent-modal"));
        return;
      }
      setWorkspaceMode(mode);
    });
  });

  window.addEventListener("chatops:agent-modal-result", (event) => {
    const accepted = Boolean(event.detail && event.detail.accepted);
    if (accepted) {
      setWorkspaceMode("Agent");
      showToast("Agent mode enabled");
    } else {
      setWorkspaceMode("Chat");
    }
  });

  /* Thunder Response Mode Menu (Auto, Deep think, Quick answer, Balanced, Research) */
  document.querySelectorAll("[data-preset]").forEach((option) => {
    option.addEventListener("click", () => {
      const preset = option.getAttribute("data-preset");
      state.preset = preset;
      if (presetLabel) presetLabel.textContent = preset;
      document.querySelectorAll("[data-preset]").forEach((other) => {
        const selected = other === option;
        other.classList.toggle("is-selected", selected);
        other.setAttribute("aria-checked", String(selected));
        const checkEl = other.querySelector(".menu-check");
        if (checkEl) checkEl.innerHTML = selected ? CHECK_ICON_SVG : "";
      });
      closeAllMenus(document.getElementById("action-btn"));
    });
  });

  /* Model Menu (Hide Auto / preset badge when a specific model is selected) */
  function syncPresetBadgeVisibility() {
    if (!presetLabel) return;
    presetLabel.hidden = state.model !== "Model";
  }

  document.querySelectorAll("[data-model]").forEach((option) => {
    option.addEventListener("click", () => {
      const model = option.getAttribute("data-model");
      state.model = model;
      modelLabel.textContent = model;
      syncPresetBadgeVisibility();
      document.querySelectorAll("[data-model]").forEach((other) => {
        const selected = other === option;
        other.classList.toggle("is-selected", selected);
        other.setAttribute("aria-checked", String(selected));
      });
      closeAllMenus(document.getElementById("model-btn"));
    });
  });

  syncPresetBadgeVisibility();

  /* Inline Voice Typing with Dotted Waveform & Live Transcript */
  const composerToolbar = document.querySelector(".composer-toolbar");
  const voiceInlineBar = document.getElementById("voice-inline-bar");
  const voiceInlineWave = document.getElementById("voice-inline-wave");
  const voiceInlineStopBtn = document.getElementById("voice-inline-stop");
  const voiceInlineSendBtn = document.getElementById("voice-inline-send");

  let recognition = null;
  let isListening = false;
  let inlineWaveFrame = null;
  let inlineAudioCtx = null;
  let inlineAnalyser = null;
  let inlineFreqData = null;
  let inlineMediaStream = null;
  let inlineFallbackTimer = null;
  let inlineWavePhase = 0;
  let inlineBaseText = "";
  let inlineFinalText = "";
  let inlineLevels = new Array(46).fill(0.08);

  function setListeningState(active) {
    isListening = active;
    voiceTypeBtn.classList.toggle("is-listening", active);
    voiceTypeBtn.setAttribute("aria-pressed", String(active));
    voiceTypeBtn.setAttribute(
      "aria-label",
      active ? "Stop voice typing" : "Voice typing"
    );
    if (composerToolbar) composerToolbar.classList.toggle("is-voice-typing", active);
    if (voiceInlineBar) voiceInlineBar.hidden = !active;
  }

  function releaseInlineAudio() {
    if (inlineFallbackTimer) {
      window.clearInterval(inlineFallbackTimer);
      inlineFallbackTimer = null;
    }
    if (inlineWaveFrame !== null) {
      window.cancelAnimationFrame(inlineWaveFrame);
      inlineWaveFrame = null;
    }
    if (inlineMediaStream) {
      inlineMediaStream.getTracks().forEach((t) => t.stop());
      inlineMediaStream = null;
    }
    if (inlineAudioCtx) {
      try {
        inlineAudioCtx.close();
      } catch {
        // Ignore close errors
      }
      inlineAudioCtx = null;
      inlineAnalyser = null;
      inlineFreqData = null;
    }
  }

  function drawInlineWave() {
    if (!voiceInlineWave) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = voiceInlineWave.clientWidth || 300;
    const height = voiceInlineWave.clientHeight || 28;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (voiceInlineWave.width !== targetW || voiceInlineWave.height !== targetH) {
      voiceInlineWave.width = targetW;
      voiceInlineWave.height = targetH;
    }

    const ctx = voiceInlineWave.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const barCount = Math.max(24, Math.min(54, Math.floor(width / 7.2)));
    if (inlineLevels.length !== barCount) {
      inlineLevels = new Array(barCount).fill(0.08);
    }

    let sample = 0;
    if (inlineAnalyser && inlineFreqData) {
      inlineAnalyser.getByteFrequencyData(inlineFreqData);
      let sum = 0;
      const bins = Math.min(26, inlineFreqData.length);
      for (let i = 1; i < bins; i += 1) sum += inlineFreqData[i];
      sample = Math.min(1, (sum / Math.max(1, bins - 1) / 255) * 2.5);
    } else {
      inlineWavePhase += 0.14;
      const speechPulse =
        Math.max(0, Math.sin(inlineWavePhase * 0.9)) *
        (0.32 + 0.45 * Math.abs(Math.sin(inlineWavePhase * 0.47)));
      sample = speechPulse * (0.45 + 0.55 * Math.random());
    }

    inlineLevels.shift();
    inlineLevels.push(Math.max(0.06, sample));

    const isLight = document.documentElement.dataset.theme === "light";
    const step = width / barCount;
    const midY = height / 2;
    const maxHalf = height * 0.36;

    for (let i = 0; i < barCount; i += 1) {
      const level = inlineLevels[i];
      const barH = Math.max(2.4, level * maxHalf * 2);
      const x = i * step + step * 0.5;
      const alpha = level < 0.14 ? 0.36 : Math.min(0.95, 0.45 + level * 0.55);
      ctx.fillStyle = isLight
        ? `rgba(28, 28, 26, ${alpha.toFixed(2)})`
        : `rgba(232, 231, 224, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      const radius = 1.2;
      const top = midY - barH / 2;
      ctx.roundRect(x - 1.15, top, 2.3, barH, radius);
      ctx.fill();
    }
  }

  function startInlineWaveLoop() {
    inlineLevels = inlineLevels.map(() => 0.08);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    drawInlineWave();
    if (reduced) return;
    const tick = () => {
      if (!isListening) {
        inlineWaveFrame = null;
        return;
      }
      drawInlineWave();
      inlineWaveFrame = window.requestAnimationFrame(tick);
    };
    inlineWaveFrame = window.requestAnimationFrame(tick);
  }

  async function tryAttachInlineMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isListening) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      inlineMediaStream = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        inlineAudioCtx = new AudioCtx();
        const source = inlineAudioCtx.createMediaStreamSource(stream);
        inlineAnalyser = inlineAudioCtx.createAnalyser();
        inlineAnalyser.fftSize = 128;
        inlineFreqData = new Uint8Array(inlineAnalyser.frequencyBinCount);
        source.connect(inlineAnalyser);
      }
    } catch {
      // Smooth animated wave fallback runs automatically when mic is unavailable
    }
  }

  function stopInlineVoiceTyping({ sendAfter = false } = {}) {
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
      recognition = null;
    }
    releaseInlineAudio();
    setListeningState(false);
    updateSubmitState();
    if (sendAfter && promptInput.value.trim()) {
      submitPrompt();
    } else if (!sendAfter) {
      promptInput.focus();
    }
  }

  function startInlineVoiceTyping() {
    closeAllMenus();
    inlineBaseText = promptInput.value.trim();
    inlineFinalText = "";
    setListeningState(true);
    startInlineWaveLoop();
    tryAttachInlineMic();

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      // Live transcript preview fallback when browser speech API isn't supported
      const sample = "Hi, can you help me organize today's tasks?";
      let idx = 0;
      inlineFallbackTimer = window.setInterval(() => {
        if (!isListening) return;
        idx += 2;
        const partial = sample.slice(0, idx);
        promptInput.value = inlineBaseText ? `${inlineBaseText} ${partial}` : partial;
        resizeTextarea();
        updateSubmitState();
        if (idx >= sample.length) {
          window.clearInterval(inlineFallbackTimer);
          inlineFallbackTimer = null;
        }
      }, 95);
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i]?.[0]?.transcript || "";
        if (event.results[i].isFinal) {
          inlineFinalText = `${inlineFinalText} ${chunk}`.trim();
        } else {
          interim = `${interim} ${chunk}`.trim();
        }
      }
      const combined = [inlineBaseText, inlineFinalText, interim].filter(Boolean).join(" ");
      promptInput.value = combined;
      resizeTextarea();
      updateSubmitState();
    };
    recognition.onerror = () => {
      showToast("Voice wave active — microphone permission unavailable");
    };
    recognition.onend = () => {
      if (isListening) {
        stopInlineVoiceTyping({ sendAfter: false });
      }
    };
    try {
      recognition.start();
    } catch {
      // Keep waveform active if browser blocks recognition start
    }
  }

  voiceTypeBtn.addEventListener("click", () => {
    if (isListening) {
      stopInlineVoiceTyping({ sendAfter: false });
    } else {
      startInlineVoiceTyping();
    }
  });

  if (voiceInlineStopBtn) {
    voiceInlineStopBtn.addEventListener("click", () => {
      stopInlineVoiceTyping({ sendAfter: false });
    });
  }

  if (voiceInlineSendBtn) {
    voiceInlineSendBtn.addEventListener("click", () => {
      stopInlineVoiceTyping({ sendAfter: true });
    });
  }

  /* Composer Input & Submission */
  function resizeTextarea() {
    promptInput.style.height = "auto";
    promptInput.style.height = `${Math.min(promptInput.scrollHeight, 180)}px`;
  }

  function updateSubmitState() {
    const hasText = promptInput.value.trim().length > 0;
    submitBtn.disabled = !hasText;
    submitBtn.hidden = !hasText;
  }

  function renderSubmissions() {
    submissionLog.innerHTML = "";
    if (state.submissions.length === 0) {
      submissionLog.hidden = true;
      return;
    }
    submissionLog.hidden = false;
    state.submissions.forEach((entry, index) => {
      const card = document.createElement("div");
      card.className = "submission-card";

      const meta = document.createElement("div");
      meta.className = "submission-meta";
      const info = document.createElement("span");
      const modelDisplay = entry.model === "Model" ? "Auto model" : entry.model;
      const flags = [];
      if (entry.webSearch) flags.push("Web search");
      if (entry.generateImage) flags.push("Image");
      if (entry.plugins.length > 0) flags.push(entry.plugins.join(", "));
      const attachSuffix =
        entry.attachments.length > 0 ? ` · ${entry.attachments.length} file` : "";
      const flagSuffix = flags.length > 0 ? ` · ${flags.join(" · ")}` : "";
      info.textContent = `${entry.mode} · ${entry.preset} · ${modelDisplay}${attachSuffix}${flagSuffix}`;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "submission-clear";
      removeBtn.textContent = "Dismiss";
      removeBtn.addEventListener("click", () => {
        state.submissions.splice(index, 1);
        renderSubmissions();
      });

      meta.append(info, removeBtn);

      const text = document.createElement("p");
      text.className = "submission-text";
      text.textContent = entry.text;

      card.append(meta, text);
      submissionLog.appendChild(card);
    });
  }

  function submitPrompt() {
    const trimmed = promptInput.value.trim();
    if (!trimmed) return;

    state.submissions.unshift({
      text: trimmed,
      mode: state.mode,
      preset: state.preset,
      model: state.model,
      webSearch: state.webSearch,
      generateImage: state.generateImage,
      plugins: [...state.plugins],
      attachments: [...state.attachments],
    });
    if (state.submissions.length > 3) {
      state.submissions.pop();
    }

    promptInput.value = "";
    state.attachments = [];
    resizeTextarea();
    renderAttachments();
    renderSubmissions();
    renderSidebarSections();
    updateSubmitState();
    showToast("Prompt added to local preview");
  }

  promptInput.addEventListener("input", () => {
    resizeTextarea();
    updateSubmitState();
  });

  promptInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitPrompt();
    }
  });

  promptForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitPrompt();
  });

  /* Suggested Actions & View More */
  document.querySelectorAll(".suggestion-row").forEach((row) => {
    row.addEventListener("click", () => {
      const prompt = row.getAttribute("data-prompt");
      if (!prompt) return;
      promptInput.value = prompt;
      resizeTextarea();
      updateSubmitState();
      promptInput.focus();
      promptInput.setSelectionRange(prompt.length, prompt.length);
    });
  });

  viewMoreBtn.addEventListener("click", () => {
    const expanded = viewMoreBtn.getAttribute("aria-expanded") === "true";
    viewMoreBtn.setAttribute("aria-expanded", String(!expanded));
    extraSuggestions.hidden = expanded;
    viewMoreLabel.textContent = expanded ? "View more" : "View less";
  });

  /* Theme Management (System / Light / Dark) */
  function applyTheme(theme) {
    state.theme = theme;
    if (theme === "system") {
      const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
      document.documentElement.dataset.theme = prefersLight ? "light" : "dark";
    } else {
      document.documentElement.dataset.theme = theme;
    }
    const resolvedTheme = document.documentElement.dataset.theme || "dark";
    const logoSrc = resolvedTheme === "light"
      ? "./assets/chatops-logo-light.svg"
      : "./assets/chatops-logo.svg";
    document.querySelectorAll('img[src*="chatops-logo"]').forEach((img) => {
      if (img.closest(".cap-about-frame")) return;
      if (img.getAttribute("src") !== logoSrc) {
        img.setAttribute("src", logoSrc);
      }
    });
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", resolvedTheme === "light" ? "#f7f6f2" : "#181816");
    }
    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      const active = btn.getAttribute("data-theme-choice") === theme;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", String(active));
    });
    if (typeof updateProjectPreview === "function") {
      try { updateProjectPreview(); } catch { /* ignore before init */ }
    }
    if (typeof renderSidebarSections === "function") {
      try { renderSidebarSections(); } catch { /* ignore before init */ }
    }
    if (typeof renderApiWaveFrame === "function") {
      try {
        const apiView = document.getElementById("api-landing-view");
        if (apiView && !apiView.hidden) renderApiWaveFrame();
      } catch { /* ignore before init */ }
    }
    if (typeof renderVoiceGlobeFrame === "function") {
      try {
        if (voiceBackdrop && !voiceBackdrop.hidden) renderVoiceGlobeFrame(0.016);
      } catch { /* ignore before init */ }
    }
    savePersistedState();
  }

  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (state.theme === "system") applyTheme("system");
  });

  /* Account / Plan / Notifications Sync */
  function syncProfileUI() {
    const isSignedIn = Boolean(state.userEmail);
    sidebarLoggedOut.hidden = isSignedIn;
    sidebarLoggedIn.hidden = !isSignedIn;
    topbarAuth.hidden = isSignedIn;
    navInbox.hidden = !isSignedIn;

    if (!isSignedIn) {
      renderSidebarSections();
      return;
    }

    const fullName = state.userName || deriveNameFromEmail(state.userEmail);
    const firstName = getFirstName(fullName);
    const initial = firstName.charAt(0).toUpperCase();

    accountAvatar.textContent = initial;
    accountName.textContent = firstName;
    accountPlan.textContent = "· Free";
    accountPlan.classList.remove("is-plus");

    accountModalAvatar.textContent = initial;
    accountModalName.textContent = fullName;
    accountModalEmail.textContent = state.userEmail;
    accountModalProviderIcon.hidden = state.userProvider !== "google";

    settingsAvatar.textContent = initial;
    settingsProfileName.textContent = fullName;
    settingsProfileEmail.textContent = state.userEmail;
    settingsProviderIcon.hidden = state.userProvider !== "google";

    syncNotificationsUI();
    renderSidebarSections();
    if (typeof syncPluginsSigninBanner === "function") {
      syncPluginsSigninBanner();
    }
  }

  function syncNotificationsUI() {
    const updatesOn = Boolean(state.notifications.productEmail);
    accountUpdatesCheckbox.checked = updatesOn;
    settingsUpdatesCheckbox.checked = updatesOn;
    document.querySelectorAll("[data-notif-key]").forEach((btn) => {
      const key = btn.getAttribute("data-notif-key");
      btn.setAttribute("aria-checked", String(Boolean(state.notifications[key])));
    });
  }

  function setSignedIn(email, options = {}) {
    state.userEmail = email;
    if (email) {
      state.userName = options.fullName || deriveNameFromEmail(email);
      state.userProvider = options.provider || "email";
      state.userPlan = "free";
      if (typeof options.updates === "boolean") {
        state.notifications.productEmail = options.updates;
      }
    } else {
      state.userName = "";
      state.userPlan = "free";
      closeAllMenus();
      closeModal(accountModalBackdrop);
      closeModal(settingsModalBackdrop);
    }
    syncProfileUI();
    if (typeof syncPluginsSigninBanner === "function") {
      syncPluginsSigninBanner();
    }
    savePersistedState();
  }

  function closeProfileMoreMenus() {
    document.querySelectorAll(".profile-more-menu").forEach((menu) => {
      menu.hidden = true;
    });
    document.querySelectorAll("[data-profile-more-toggle]").forEach((btn) => {
      btn.setAttribute("aria-expanded", "false");
    });
  }

  function switchSettingsTab(tab) {
    document.querySelectorAll("[data-settings-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-settings-tab") === tab;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    ["general", "notifications", "connectors"].forEach((name) => {
      const panel = document.getElementById(`settings-panel-${name}`);
      if (panel) panel.hidden = name !== tab;
    });
  }

  function renderConnectors(query = "") {
    if (!connectorsGrid) return;
    const term = query.trim().toLowerCase();
    const filtered = connectorsCatalog.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.desc.toLowerCase().includes(term)
    );

    connectorsGrid.innerHTML = "";
    connectorsEmpty.hidden = filtered.length > 0;

    filtered.forEach((item) => {
      const connected = state.connectedConnectors.includes(item.id);
      const card = document.createElement("div");
      card.className = `connector-card${connected ? " is-connected" : ""}`;

      const top = document.createElement("div");
      top.className = "connector-top";

      const icon = document.createElement("span");
      icon.className = "connector-icon";
      icon.innerHTML = item.icon;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "connector-action-btn";
      btn.setAttribute("aria-label", connected ? `Disconnect ${item.name}` : `Connect ${item.name}`);
      btn.setAttribute("aria-pressed", String(connected));
      btn.innerHTML = connected
        ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>'
        : "+";

      btn.addEventListener("click", () => {
        if (connected) {
          state.connectedConnectors = state.connectedConnectors.filter((id) => id !== item.id);
          showToast(`${item.name} disconnected`);
        } else {
          state.connectedConnectors.push(item.id);
          showToast(`${item.name} connected`);
        }
        savePersistedState();
        renderConnectors(connectorsSearchInput.value);
      });

      top.append(icon, btn);

      const title = document.createElement("div");
      title.className = "connector-name";
      title.textContent = item.name;

      const desc = document.createElement("div");
      desc.className = "connector-desc";
      desc.textContent = item.desc;

      card.append(top, title, desc);
      connectorsGrid.appendChild(card);
    });
  }

  /* Sidebar Footer Account Popover Triggers */
  accountDevicesBtn.addEventListener("click", () => {
    showToast("ChatOps desktop and mobile apps coming soon");
  });

  openAccountModalBtn.addEventListener("click", () => {
    closeAllMenus();
    closeProfileMoreMenus();
    openModal(accountModalBackdrop, accountModalCloseBtn);
  });

  openSettingsModalBtn.addEventListener("click", () => {
    closeAllMenus();
    closeProfileMoreMenus();
    profileEditForm.hidden = true;
    switchSettingsTab("general");
    renderConnectors(connectorsSearchInput.value);
    openModal(settingsModalBackdrop, settingsCloseBtn);
  });

  accountModalCloseBtn.addEventListener("click", () => {
    closeProfileMoreMenus();
    closeModal(accountModalBackdrop);
  });
  accountModalBackdrop.addEventListener("click", (event) => {
    if (event.target === accountModalBackdrop) {
      closeProfileMoreMenus();
      closeModal(accountModalBackdrop);
    }
  });
  accountModal.addEventListener("keydown", (event) => trapFocus(event, accountModal));

  settingsCloseBtn.addEventListener("click", () => {
    closeProfileMoreMenus();
    closeModal(settingsModalBackdrop);
  });
  settingsModalBackdrop.addEventListener("click", (event) => {
    if (event.target === settingsModalBackdrop) {
      closeProfileMoreMenus();
      closeModal(settingsModalBackdrop);
    }
  });
  settingsModal.addEventListener("keydown", (event) => trapFocus(event, settingsModal));

  function handleSignOut() {
    setSignedIn(null);
    showToast("Signed out");
  }

  accountModalSignoutBtn.addEventListener("click", handleSignOut);
  settingsSignoutBtn.addEventListener("click", handleSignOut);

  /* Settings Tabs */
  document.querySelectorAll("[data-settings-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-settings-tab");
      switchSettingsTab(tab);
      if (tab === "connectors") {
        renderConnectors(connectorsSearchInput.value);
      }
    });
  });

  /* Profile Overflow Menus (Edit Name / Copy Email / Toggle Free↔Plus) */
  document.querySelectorAll("[data-profile-more-toggle]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const targetId = btn.getAttribute("data-profile-more-toggle");
      const menu = document.getElementById(targetId);
      if (!menu) return;
      const opening = menu.hidden;
      closeProfileMoreMenus();
      menu.hidden = !opening;
      btn.setAttribute("aria-expanded", String(opening));
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-more-wrap")) {
      closeProfileMoreMenus();
    }
  });

  document.querySelectorAll("[data-profile-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-profile-action");
      closeProfileMoreMenus();
      if (action === "copy-email" && state.userEmail) {
        copyText(state.userEmail, "Email copied");
      } else if (action === "edit-name") {
        if (!accountModalBackdrop.hidden) {
          closeModal(accountModalBackdrop);
        }
        switchSettingsTab("general");
        if (settingsModalBackdrop.hidden) {
          openModal(settingsModalBackdrop, profileEditInput);
        }
        profileEditInput.value = state.userName || deriveNameFromEmail(state.userEmail);
        profileEditForm.hidden = false;
        window.setTimeout(() => profileEditInput.focus(), 20);
      }
    });
  });

  profileEditForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const updated = profileEditInput.value.trim();
    if (!updated) return;
    state.userName = updated;
    profileEditForm.hidden = true;
    syncProfileUI();
    savePersistedState();
    showToast(`Profile updated to ${updated}`);
  });

  profileEditCancel.addEventListener("click", () => {
    profileEditForm.hidden = true;
  });

  /* Theme Segmented Controls */

  document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const theme = btn.getAttribute("data-theme-choice");
      applyTheme(theme);
      showToast(`Theme set to ${theme.charAt(0).toUpperCase() + theme.slice(1)}`);
    });
  });

  /* Newsletter Checkbox ↔ Notification Switch Sync */
  function setProductEmailUpdates(enabled) {
    state.notifications.productEmail = Boolean(enabled);
    syncNotificationsUI();
    savePersistedState();
  }

  accountUpdatesCheckbox.addEventListener("change", () => {
    setProductEmailUpdates(accountUpdatesCheckbox.checked);
  });

  settingsUpdatesCheckbox.addEventListener("change", () => {
    setProductEmailUpdates(settingsUpdatesCheckbox.checked);
  });

  document.querySelectorAll("[data-notif-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-notif-key");
      state.notifications[key] = !state.notifications[key];
      syncNotificationsUI();
      savePersistedState();
    });
  });

  /* Support Links */
  const supportMessages = {
    help: "ChatOps Help Center — Browse guides, shortcuts, and workspace tips.",
    status: "All ChatOps systems are running smoothly.",
    bugs: "Bug report noted locally. Thank you for helping improve ChatOps!",
  };
  document.querySelectorAll("[data-support-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-support-action");
      showToast(supportMessages[key] || "Support opened");
    });
  });

  /* Live Connector Search */
  connectorsSearchInput.addEventListener("input", () => {
    renderConnectors(connectorsSearchInput.value);
  });

  /* Initial hydration runs below once PROJECT_ICONS & PLUGINS_CATALOG are initialized */

  /* Create / Edit Project Modal (compact layout with toggleable icon & color picker) */
  const projectModalBackdrop = document.getElementById("project-modal-backdrop");
  const projectModal = document.getElementById("project-modal");
  const projectModalTitle = document.getElementById("project-modal-title");
  const projectModalClose = document.getElementById("project-modal-close");
  const projectCreateForm = document.getElementById("project-create-form");
  const projectPreviewBadge = document.getElementById("project-preview-badge");
  const projectNameInput = document.getElementById("project-name-input");
  const projectIconPicker = document.getElementById("project-icon-picker");
  const projectIconSearch = document.getElementById("project-icon-search");
  const projectColorSwatches = document.getElementById("project-color-swatches");
  const projectIconGrid = document.getElementById("project-icon-grid");
  const projectIconEmpty = document.getElementById("project-icon-empty");
  const projectMemoryBtn = document.getElementById("project-memory-btn");
  const projectMemoryLabel = document.getElementById("project-memory-label");
  const projectMemoryMenu = document.getElementById("project-memory-menu");
  const projectSubmitBtn = document.getElementById("project-submit-btn");

  const PROJECT_COLORS = [
    { name: "White", hex: "#ecebe6" },
    { name: "Coral", hex: "#ff6b6b" },
    { name: "Orange", hex: "#ff8c42" },
    { name: "Amber", hex: "#ffd447" },
    { name: "Green", hex: "#3ecf7a" },
    { name: "Blue", hex: "#3b9eff" },
    { name: "Purple", hex: "#a77bff" },
    { name: "Pink", hex: "#ff8cc6" },
  ];

  const PROJECT_ICONS = [
    { id: "folder", keys: "folder files directory project", svg: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' },
    { id: "dollar", keys: "dollar money finance budget cost", svg: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M14.5 9.5a2.2 2.2 0 0 0-4.5.5c0 1.8 4.5 1.7 4.5 3.8a2.2 2.2 0 0 1-4.5.5"/>' },
    { id: "book", keys: "book notes reading journal", svg: '<path d="M5 4h11a3 3 0 0 1 3 3v13H7a2 2 0 0 1-2-2z"/><path d="M5 17h14"/>' },
    { id: "grad", keys: "education study school learn graduation", svg: '<path d="M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 2.5 9 2.5 12 0v-5"/>' },
    { id: "pencil", keys: "pencil write draft edit copy", svg: '<path d="M14 5l5 5L8 21H3v-5z"/><path d="M12 7l5 5"/>' },
    { id: "pen-nib", keys: "design nib vector pen art", svg: '<path d="M12 19l7-7 3 3-7 7z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z"/><circle cx="11" cy="11" r="2"/>' },
    { id: "braces", keys: "code dev curly braces json", svg: '<path d="M8 4a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2"/><path d="M16 4a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2"/>' },
    { id: "terminal", keys: "terminal cli shell ops code", svg: '<rect x="3" y="4" width="18" height="16" rx="2"/><polyline points="7 9 10 12 7 15"/><line x1="12" y1="15" x2="16" y2="15"/>' },
    { id: "music", keys: "music audio sound song", svg: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
    { id: "cupcake", keys: "food bake dessert recipe", svg: '<path d="M6 12h12l-1.5 8h-9z"/><path d="M5 12a3 3 0 0 1 2-5 4 4 0 0 1 10 0 3 3 0 0 1 2 5"/>' },
    { id: "palette", keys: "palette color art design creative", svg: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 12 3z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="10" r="1"/>' },
    { id: "briefcase", keys: "work business office briefcase job", svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>' },
    { id: "chart", keys: "chart analytics data stats metrics", svg: '<rect x="4" y="10" width="4" height="10" rx="1"/><rect x="10" y="5" width="4" height="15" rx="1"/><rect x="16" y="13" width="4" height="7" rx="1"/>' },
    { id: "dumbbell", keys: "fitness gym workout health", svg: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>' },
    { id: "scale", keys: "legal law balance scale", svg: '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6zM8 21h8"/>' },
    { id: "plane", keys: "travel flight trip plane", svg: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>' },
    { id: "globe", keys: "globe web world internet", svg: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>' },
    { id: "wrench", keys: "tools fix settings wrench repair", svg: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.5-3.5a5.5 5.5 0 0 1-7.4 7.4L7 20a2 2 0 1 1-3-3l6.8-6.8a5.5 5.5 0 0 1 7.4-7.4z"/>' },
    { id: "flask", keys: "science lab experiment research", svg: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M8 15h8"/>' },
    { id: "heart", keys: "heart favorite love health", svg: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>' },
    { id: "plant", keys: "plant growth nature green eco", svg: '<path d="M12 22v-9"/><path d="M12 13C12 8 16 4 21 4c0 5-4 9-9 9z"/><path d="M12 15c0-4-3-7-7-7 0 4 3 7 7 7z"/>' },
    { id: "bolt", keys: "bolt fast energy lightning zap", svg: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
    { id: "star", keys: "star featured important bookmark", svg: '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>' },
    { id: "layers", keys: "layers stack architecture design", svg: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>' },
  ];

  let selectedProjectColor = "#ecebe6";
  let selectedProjectIcon = "folder";
  let selectedProjectMemory = "Default memory";
  let editingProjectIndex = -1;

  function hexToRgba(hex, alpha) {
    const clean = (hex || "#ecebe6").replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16) || 236;
    const g = parseInt(clean.slice(2, 4), 16) || 235;
    const b = parseInt(clean.slice(4, 6), 16) || 230;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getProjectIconSvg(iconId) {
    const found = PROJECT_ICONS.find((i) => i.id === iconId) || PROJECT_ICONS[0];
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${found.svg}</svg>`;
  }

  function updateProjectPreview() {
    if (!projectPreviewBadge) return;
    const isLight = document.documentElement.dataset.theme === "light";
    projectPreviewBadge.style.color =
      selectedProjectColor === "#ecebe6" && isLight ? "#1e1e1c" : selectedProjectColor;
    projectPreviewBadge.innerHTML = getProjectIconSvg(selectedProjectIcon);
  }

  function syncProjectSubmitState() {
    if (!projectSubmitBtn || !projectNameInput) return;
    projectSubmitBtn.disabled = projectNameInput.value.trim().length === 0;
  }

  function setProjectIconPickerOpen(open) {
    if (!projectIconPicker || !projectPreviewBadge) return;
    projectIconPicker.hidden = !open;
    projectPreviewBadge.setAttribute("aria-expanded", String(open));
    if (open && projectIconSearch) {
      window.setTimeout(() => projectIconSearch.focus(), 10);
    }
  }

  function setProjectMemoryMenuOpen(open) {
    if (!projectMemoryMenu || !projectMemoryBtn) return;
    projectMemoryMenu.hidden = !open;
    projectMemoryBtn.setAttribute("aria-expanded", String(open));
  }

  function syncProjectMemoryUI() {
    if (projectMemoryLabel) projectMemoryLabel.textContent = selectedProjectMemory;
    document.querySelectorAll("[data-project-memory]").forEach((opt) => {
      const active = opt.getAttribute("data-project-memory") === selectedProjectMemory;
      opt.classList.toggle("is-selected", active);
      opt.setAttribute("aria-checked", String(active));
    });
  }

  function renderProjectSwatches() {
    if (!projectColorSwatches) return;
    projectColorSwatches.innerHTML = "";
    PROJECT_COLORS.forEach((swatch) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `color-swatch${swatch.hex === selectedProjectColor ? " is-selected" : ""}`;
      btn.style.backgroundColor = swatch.hex;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(swatch.hex === selectedProjectColor));
      btn.setAttribute("aria-label", swatch.name);
      btn.addEventListener("click", () => {
        selectedProjectColor = swatch.hex;
        renderProjectSwatches();
        updateProjectPreview();
      });
      projectColorSwatches.appendChild(btn);
    });
  }

  function renderProjectIcons(query = "") {
    if (!projectIconGrid) return;
    const term = query.trim().toLowerCase();
    const list = PROJECT_ICONS.filter(
      (i) => !term || i.id.includes(term) || i.keys.includes(term)
    );
    projectIconGrid.innerHTML = "";
    projectIconEmpty.hidden = list.length > 0;
    list.forEach((icon) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `icon-choice-btn${icon.id === selectedProjectIcon ? " is-selected" : ""}`;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(icon.id === selectedProjectIcon));
      btn.setAttribute("aria-label", icon.id);
      btn.title = icon.id.charAt(0).toUpperCase() + icon.id.slice(1);
      btn.innerHTML = getProjectIconSvg(icon.id);
      btn.addEventListener("click", () => {
        selectedProjectIcon = icon.id;
        renderProjectIcons(projectIconSearch.value);
        updateProjectPreview();
      });
      projectIconGrid.appendChild(btn);
    });
  }

  function openProjectModal(editIdx = -1, openPickerImmediately = false) {
    editingProjectIndex = editIdx;
    const existing = editIdx >= 0 ? state.projects[editIdx] : null;
    const isEdit = Boolean(existing);

    selectedProjectColor =
      existing && typeof existing === "object" && existing.color ? existing.color : "#ecebe6";
    selectedProjectIcon =
      existing && typeof existing === "object" && existing.iconId ? existing.iconId : "folder";
    selectedProjectMemory =
      existing && typeof existing === "object" && existing.memory ? existing.memory : "Default memory";

    if (projectModalTitle) projectModalTitle.textContent = isEdit ? "Edit project" : "Create project";
    if (projectSubmitBtn) projectSubmitBtn.textContent = isEdit ? "Save changes" : "Create project";
    projectNameInput.value = existing ? (typeof existing === "string" ? existing : existing.name) : "";
    projectIconSearch.value = "";
    renderProjectSwatches();
    renderProjectIcons("");
    updateProjectPreview();
    syncProjectMemoryUI();
    syncProjectSubmitState();
    setProjectMemoryMenuOpen(false);
    setProjectIconPickerOpen(false);
    openModal(projectModalBackdrop, openPickerImmediately ? projectPreviewBadge : projectNameInput);
    if (openPickerImmediately) {
      window.setTimeout(() => setProjectIconPickerOpen(true), 25);
    }
  }

  if (projectPreviewBadge) {
    projectPreviewBadge.addEventListener("click", (event) => {
      event.stopPropagation();
      setProjectMemoryMenuOpen(false);
      setProjectIconPickerOpen(projectIconPicker.hidden);
    });
  }
  if (projectNameInput) {
    projectNameInput.addEventListener("input", syncProjectSubmitState);
  }
  if (projectMemoryBtn) {
    projectMemoryBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      setProjectIconPickerOpen(false);
      setProjectMemoryMenuOpen(projectMemoryMenu.hidden);
    });
  }
  document.querySelectorAll("[data-project-memory]").forEach((opt) => {
    opt.addEventListener("click", () => {
      selectedProjectMemory = opt.getAttribute("data-project-memory") || "Default memory";
      syncProjectMemoryUI();
      setProjectMemoryMenuOpen(false);
    });
  });
  if (projectModal) {
    projectModal.addEventListener("click", (event) => {
      if (
        projectIconPicker &&
        !projectIconPicker.hidden &&
        !projectIconPicker.contains(event.target) &&
        !projectPreviewBadge.contains(event.target)
      ) {
        setProjectIconPickerOpen(false);
      }
      if (
        projectMemoryMenu &&
        !projectMemoryMenu.hidden &&
        !projectMemoryMenu.contains(event.target) &&
        !projectMemoryBtn.contains(event.target)
      ) {
        setProjectMemoryMenuOpen(false);
      }
    });
    projectModal.addEventListener("keydown", (event) => trapFocus(event, projectModal));
  }
  if (projectModalClose) {
    projectModalClose.addEventListener("click", () => {
      setProjectIconPickerOpen(false);
      setProjectMemoryMenuOpen(false);
      closeModal(projectModalBackdrop);
    });
  }
  if (projectModalBackdrop) {
    projectModalBackdrop.addEventListener("click", (event) => {
      if (event.target === projectModalBackdrop) {
        setProjectIconPickerOpen(false);
        setProjectMemoryMenuOpen(false);
        closeModal(projectModalBackdrop);
      }
    });
  }
  if (projectIconSearch) {
    projectIconSearch.addEventListener("input", () => renderProjectIcons(projectIconSearch.value));
  }
  if (projectCreateForm) {
    projectCreateForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = projectNameInput.value.trim();
      if (!name) {
        projectNameInput.focus();
        return;
      }
      const payload = {
        id:
          editingProjectIndex >= 0 && state.projects[editingProjectIndex]?.id
            ? state.projects[editingProjectIndex].id
            : `proj-${Date.now()}`,
        name,
        iconId: selectedProjectIcon,
        color: selectedProjectColor,
        memory: selectedProjectMemory,
      };
      if (editingProjectIndex >= 0) {
        state.projects[editingProjectIndex] = payload;
        showToast(`Updated project "${name}"`);
      } else {
        state.projects.push(payload);
        showToast(`Created project "${name}"`);
      }
      editingProjectIndex = -1;
      setProjectIconPickerOpen(false);
      setProjectMemoryMenuOpen(false);
      savePersistedState();
      renderSidebarSections();
      closeModal(projectModalBackdrop);
    });
  }

  /* Dynamic Animated Plugins Page & Connect Modal (4 Plugins) */
  const pluginsView = document.getElementById("plugins-view");
  const pluginsRefreshBtn = document.getElementById("plugins-refresh-btn");
  const pluginsBackBtn = document.getElementById("plugins-back-btn");
  const pluginsSearchInput = document.getElementById("plugins-search-input");
  const pluginsSigninBanner = document.getElementById("plugins-signin-banner");
  const pluginsSigninBtn = document.getElementById("plugins-signin-btn");
  const availablePluginsToggle = document.getElementById("available-plugins-toggle");
  const availablePluginsGrid = document.getElementById("available-plugins-grid");
  const pluginsEmpty = document.getElementById("plugins-empty");

  const pluginConnectBackdrop = document.getElementById("plugin-connect-backdrop");
  const pluginConnectModal = document.getElementById("plugin-connect-modal");
  const pluginConnectClose = document.getElementById("plugin-connect-close");
  const pluginConnectIcon = document.getElementById("plugin-connect-icon");
  const pluginConnectTitle = document.getElementById("plugin-connect-title");
  const pluginConnectSub = document.getElementById("plugin-connect-sub");
  const pluginConnectBody = document.getElementById("plugin-connect-body");
  const pluginConnectCancel = document.getElementById("plugin-connect-cancel");
  const pluginDisconnectBtn = document.getElementById("plugin-disconnect-btn");
  const pluginConnectConfirm = document.getElementById("plugin-connect-confirm");

  const PLUGINS_CATALOG = [
    {
      id: "gmail",
      name: "Gmail",
      desc: "Read and manage Gmail messages",
      icon: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="#EA4335" d="M3 7.5v10a1.5 1.5 0 0 0 1.5 1.5H6V10l6 4.5L18 10v9h1.5A1.5 1.5 0 0 0 21 17.5v-10L12 14 3 7.5z"/><path fill="#FBBC05" d="M18 10v9h1.5A1.5 1.5 0 0 0 21 17.5v-10L18 10z"/><path fill="#34A853" d="M3 7.5L6 10v9H4.5A1.5 1.5 0 0 1 3 17.5v-10z"/><path fill="#4285F4" d="M18 5.5L12 10 6 5.5H4.5A1.5 1.5 0 0 0 3 7v.5L12 14l9-6.5V7a1.5 1.5 0 0 0-1.5-1.5H18z"/></svg>',
      permissions: [
        "Search and summarize email threads",
        "Draft replies for your review before sending",
        "Read attachments referenced in chats",
      ],
    },
    {
      id: "calendar",
      name: "Google Calendar",
      desc: "Read and manage calendar events",
      icon: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="4" width="18" height="17" rx="2.5" fill="#fff"/><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5V9H3V6.5z" fill="#4285F4"/><rect x="16" y="16" width="5" height="5" rx="1" fill="#34A853"/><text x="12" y="17.2" text-anchor="middle" font-size="8.2" font-weight="700" font-family="sans-serif" fill="#1F2937">31</text></svg>',
      permissions: [
        "Check availability and upcoming meetings",
        "Create and reschedule calendar invites",
        "Send meeting summaries and reminders",
      ],
    },
    {
      id: "drive",
      name: "Google Drive",
      desc: "Search and read files in Google Drive",
      icon: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="#4285F4" d="M8.2 3.5l6.8 11.7H22L15.2 3.5z"/><path fill="#0F9D58" d="M2 15.2L8.2 3.5l3.5 6L5.5 21.2z"/><path fill="#F4B400" d="M5.5 21.2l3.5-6h13l-3.5 6z"/></svg>',
      permissions: [
        "Search documents, sheets, and PDFs",
        "Read file contents to answer questions",
        "Keep permissions scoped to your workspace",
      ],
    },
    {
      id: "web-travel",
      name: "Web & Travel Search",
      desc: "Live web search, flights, hotels, and movies",
      configurable: true,
      icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#4ea8f5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>',
    },
  ];

  let activePluginForModal = null;

  function syncPluginsSigninBanner() {
    const banner = document.getElementById("plugins-signin-banner");
    if (!banner) return;
    banner.hidden = Boolean(state.userEmail);
  }

  function isPluginConnected(plugin) {
    if (plugin.id === "web-travel") return Boolean(state.webTravelConfig.configured);
    return state.connectedPlugins.includes(plugin.id);
  }

  function renderPluginsGrid(query = "") {
    if (!availablePluginsGrid) return;
    const term = query.trim().toLowerCase();
    const filtered = PLUGINS_CATALOG.filter(
      (p) =>
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.desc.toLowerCase().includes(term)
    );
    availablePluginsGrid.innerHTML = "";
    pluginsEmpty.hidden = filtered.length > 0;

    filtered.forEach((plugin, idx) => {
      const connected = isPluginConnected(plugin);
      const card = document.createElement("div");
      card.className = `plugin-card${connected ? " is-connected" : ""}`;
      card.style.animationDelay = `${idx * 55}ms`;

      const iconWrap = document.createElement("span");
      iconWrap.className = "plugin-card-icon";
      iconWrap.innerHTML = plugin.icon;

      const body = document.createElement("div");
      body.className = "plugin-card-body";

      const head = document.createElement("div");
      head.className = "plugin-card-head";

      const nameEl = document.createElement("span");
      nameEl.className = "plugin-card-name";
      nameEl.textContent = plugin.name;
      head.appendChild(nameEl);

      if (connected) {
        const pill = document.createElement("span");
        pill.className = "plugin-status-pill is-connected";
        pill.textContent = plugin.id === "web-travel" ? "Active" : "Connected";
        head.appendChild(pill);
      } else if (plugin.id === "web-travel") {
        const pill = document.createElement("span");
        pill.className = "plugin-status-pill";
        pill.textContent = "Not configured";
        head.appendChild(pill);
      }

      const descEl = document.createElement("p");
      descEl.className = "plugin-card-desc";
      descEl.textContent = plugin.desc;

      body.append(head, descEl);

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "plugin-card-action";
      actionBtn.setAttribute(
        "aria-label",
        connected ? `Manage ${plugin.name}` : `Connect ${plugin.name}`
      );
      actionBtn.innerHTML = connected
        ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>'
        : "＋";
      actionBtn.addEventListener("click", () => openPluginConnectModal(plugin));

      card.append(iconWrap, body, actionBtn);
      availablePluginsGrid.appendChild(card);
    });
  }

  function showPluginsView() {
    if (!pluginsView) return;
    closeAllMenus();
    syncPluginsSigninBanner();
    renderPluginsGrid(pluginsSearchInput ? pluginsSearchInput.value : "");
    pluginsView.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function hidePluginsView() {
    if (!pluginsView || pluginsView.hidden) return;
    pluginsView.hidden = true;
    document.body.style.overflow = "";
  }

  function openPluginConnectModal(plugin) {
    activePluginForModal = plugin;
    if (!state.userEmail && !plugin.configurable) {
      authError.hidden = true;
      authError.textContent = "";
      openModal(authBackdrop, authCloseBtn);
      showToast("Sign in to connect Google apps");
      return;
    }

    const connected = isPluginConnected(plugin);
    pluginConnectIcon.innerHTML = plugin.icon;
    pluginConnectTitle.textContent = plugin.configurable
      ? `Configure ${plugin.name}`
      : connected
      ? `Manage ${plugin.name}`
      : `Connect ${plugin.name}`;
    pluginConnectSub.textContent = plugin.desc;
    pluginConnectBody.innerHTML = "";

    if (plugin.configurable) {
      const options = [
        { key: "web", name: "Live Web Search", desc: "Real-time answers with cited sources" },
        { key: "travel", name: "Flights & Hotels", desc: "Search routes, stays, and trip itineraries" },
        { key: "movies", name: "Movies & Showtimes", desc: "Look up trailers, ratings, and local times" },
      ];
      options.forEach((opt) => {
        const row = document.createElement("div");
        row.className = "plugin-config-row";
        const info = document.createElement("div");
        const nm = document.createElement("div");
        nm.className = "plugin-config-name";
        nm.textContent = opt.name;
        const ds = document.createElement("div");
        ds.className = "plugin-config-desc";
        ds.textContent = opt.desc;
        info.append(nm, ds);

        const sw = document.createElement("button");
        sw.type = "button";
        sw.className = "toggle-switch";
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-label", opt.name);
        sw.setAttribute("aria-checked", String(Boolean(state.webTravelConfig[opt.key])));
        sw.addEventListener("click", () => {
          const next = !state.webTravelConfig[opt.key];
          state.webTravelConfig[opt.key] = next;
          sw.setAttribute("aria-checked", String(next));
        });
        row.append(info, sw);
        pluginConnectBody.appendChild(row);
      });
    } else {
      const list = document.createElement("div");
      list.className = "plugin-perm-list";
      plugin.permissions.forEach((text) => {
        const item = document.createElement("div");
        item.className = "plugin-perm-item";
        item.innerHTML =
          '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 12.5 10 17.5 19 7.5"/></svg>';
        const span = document.createElement("span");
        span.textContent = text;
        item.appendChild(span);
        list.appendChild(item);
      });
      pluginConnectBody.appendChild(list);
    }

    pluginDisconnectBtn.hidden = !connected;
    pluginConnectConfirm.disabled = false;
    pluginConnectConfirm.textContent = plugin.configurable
      ? "Save & enable"
      : connected
      ? "Done"
      : "Connect";

    openModal(pluginConnectBackdrop, pluginConnectConfirm);
  }

  if (pluginsRefreshBtn) {
    pluginsRefreshBtn.addEventListener("click", () => {
      pluginsRefreshBtn.classList.remove("is-spinning");
      void pluginsRefreshBtn.offsetWidth;
      pluginsRefreshBtn.classList.add("is-spinning");
      renderPluginsGrid(pluginsSearchInput.value);
      window.setTimeout(() => pluginsRefreshBtn.classList.remove("is-spinning"), 680);
      showToast("Plugins refreshed");
    });
  }

  if (pluginsBackBtn) {
    pluginsBackBtn.addEventListener("click", () => {
      hidePluginsView();
      navButtons.forEach((other) => {
        const isNew = other.getAttribute("data-nav") === "new-chat";
        other.classList.toggle("is-active", isNew);
        if (isNew) other.setAttribute("aria-current", "page");
        else other.removeAttribute("aria-current");
      });
    });
  }

  if (pluginsSearchInput) {
    pluginsSearchInput.addEventListener("input", () => {
      renderPluginsGrid(pluginsSearchInput.value);
    });
  }

  if (pluginsSigninBtn) {
    pluginsSigninBtn.addEventListener("click", () => {
      authError.hidden = true;
      authError.textContent = "";
      openModal(authBackdrop, authCloseBtn);
    });
  }

  if (availablePluginsToggle) {
    availablePluginsToggle.addEventListener("click", () => {
      const expanded = availablePluginsToggle.getAttribute("aria-expanded") === "true";
      availablePluginsToggle.setAttribute("aria-expanded", String(!expanded));
      availablePluginsGrid.hidden = expanded;
    });
  }

  if (pluginConnectClose) {
    pluginConnectClose.addEventListener("click", () => closeModal(pluginConnectBackdrop));
  }
  if (pluginConnectCancel) {
    pluginConnectCancel.addEventListener("click", () => closeModal(pluginConnectBackdrop));
  }
  if (pluginConnectBackdrop) {
    pluginConnectBackdrop.addEventListener("click", (event) => {
      if (event.target === pluginConnectBackdrop) closeModal(pluginConnectBackdrop);
    });
  }
  if (pluginConnectModal) {
    pluginConnectModal.addEventListener("keydown", (event) => trapFocus(event, pluginConnectModal));
  }

  if (pluginDisconnectBtn) {
    pluginDisconnectBtn.addEventListener("click", () => {
      if (!activePluginForModal) return;
      if (activePluginForModal.id === "web-travel") {
        state.webTravelConfig.configured = false;
      } else {
        state.connectedPlugins = state.connectedPlugins.filter(
          (id) => id !== activePluginForModal.id
        );
      }
      savePersistedState();
      renderPluginsGrid(pluginsSearchInput.value);
      closeModal(pluginConnectBackdrop);
      showToast(`${activePluginForModal.name} disconnected`);
    });
  }

  if (pluginConnectConfirm) {
    pluginConnectConfirm.addEventListener("click", () => {
      if (!activePluginForModal) return;
      const plugin = activePluginForModal;
      if (!plugin.configurable && state.connectedPlugins.includes(plugin.id)) {
        closeModal(pluginConnectBackdrop);
        return;
      }
      pluginConnectConfirm.disabled = true;
      pluginConnectConfirm.textContent = "Connecting…";
      window.setTimeout(() => {
        if (plugin.id === "web-travel") {
          state.webTravelConfig.configured = true;
        } else if (!state.connectedPlugins.includes(plugin.id)) {
          state.connectedPlugins.push(plugin.id);
        }
        savePersistedState();
        renderPluginsGrid(pluginsSearchInput.value);
        closeModal(pluginConnectBackdrop);
        showToast(`${plugin.name} ${plugin.configurable ? "configured" : "connected"}`);
      }, 420);
    });
  }

  /* Get Apps & GitHub Account Popover Modals */
  const openGetAppsBtn = document.getElementById("open-get-apps-btn");
  const openGithubBtn = document.getElementById("open-github-btn");
  const getAppsBackdrop = document.getElementById("get-apps-backdrop");
  const getAppsModal = document.getElementById("get-apps-modal");
  const getAppsClose = document.getElementById("get-apps-close");
  const githubBackdrop = document.getElementById("github-modal-backdrop");
  const githubModal = document.getElementById("github-modal");
  const githubClose = document.getElementById("github-modal-close");
  const githubStarBtn = document.getElementById("github-star-btn");
  const githubCopyBtn = document.getElementById("github-copy-btn");

  function syncGithubStarBtn() {
    if (!githubStarBtn) return;
    githubStarBtn.classList.toggle("is-starred", Boolean(state.githubStarred));
    githubStarBtn.textContent = state.githubStarred ? "★ Starred" : "★ Star";
    githubStarBtn.setAttribute("aria-pressed", String(Boolean(state.githubStarred)));
  }

  /* Hydrate persisted theme, session, projects, plugins & star state on initial load */
  loadPersistedState();
  applyTheme(state.theme);
  syncProfileUI();
  syncGithubStarBtn();

  if (openGetAppsBtn) {
    openGetAppsBtn.addEventListener("click", () => {
      closeAllMenus();
      openModal(getAppsBackdrop, getAppsClose);
    });
  }
  if (getAppsClose) getAppsClose.addEventListener("click", () => closeModal(getAppsBackdrop));
  if (getAppsBackdrop) {
    getAppsBackdrop.addEventListener("click", (event) => {
      if (event.target === getAppsBackdrop) closeModal(getAppsBackdrop);
    });
  }
  if (getAppsModal) {
    getAppsModal.addEventListener("keydown", (event) => trapFocus(event, getAppsModal));
  }
  document.querySelectorAll("[data-app-install]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const label = btn.getAttribute("data-app-install") || "App";
      showToast(`${label} installer coming soon`);
    });
  });

  if (openGithubBtn) {
    openGithubBtn.addEventListener("click", () => {
      closeAllMenus();
      syncGithubStarBtn();
      openModal(githubBackdrop, githubClose);
    });
  }
  if (githubClose) githubClose.addEventListener("click", () => closeModal(githubBackdrop));
  if (githubBackdrop) {
    githubBackdrop.addEventListener("click", (event) => {
      if (event.target === githubBackdrop) closeModal(githubBackdrop);
    });
  }
  if (githubModal) {
    githubModal.addEventListener("keydown", (event) => trapFocus(event, githubModal));
  }
  if (githubStarBtn) {
    githubStarBtn.addEventListener("click", () => {
      state.githubStarred = !state.githubStarred;
      syncGithubStarBtn();
      savePersistedState();
      showToast(state.githubStarred ? "Thanks for starring ChatOps!" : "Star removed");
    });
  }
  if (githubCopyBtn) {
    githubCopyBtn.addEventListener("click", () => {
      copyText("https://github.com/chatops/workspace", "Repository URL copied");
    });
  }

  /* Learn More ↓ & Capabilities Showcase / Footer Actions */
  const learnMoreBtn = document.getElementById("learn-more-btn");
  const capabilitiesSection = document.getElementById("capabilities-section");

  if (learnMoreBtn && capabilitiesSection) {
    learnMoreBtn.addEventListener("click", () => {
      capabilitiesSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  document.querySelectorAll("[data-cap-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-cap-action");
      if (action === "top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        promptInput.focus();
      } else if (action === "build") {
        promptInput.value = "Build a clean landing page for a neighborhood artisan bakery with menu and order buttons.";
        resizeTextarea();
        updateSubmitState();
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.setTimeout(() => promptInput.focus(), 350);
      } else if (action === "agent") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.dispatchEvent(new CustomEvent("chatops:open-agent-modal"));
      } else if (action === "image") {
        state.generateImage = true;
        const imgOption = document.querySelector('[data-toggle-tool="Generate image"]');
        if (imgOption) {
          imgOption.setAttribute("aria-checked", "true");
          imgOption.classList.add("is-checked");
          const checkEl = imgOption.querySelector(".menu-check");
          if (checkEl) checkEl.innerHTML = CHECK_ICON_SVG;
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
        promptInput.focus();
        showToast("Generate image enabled");
      } else if (action === "plugins") {
        showPluginsView();
        navButtons.forEach((other) => {
          const isPlug = other.getAttribute("data-nav") === "plugins";
          other.classList.toggle("is-active", isPlug);
          if (isPlug) other.setAttribute("aria-current", "page");
          else other.removeAttribute("aria-current");
        });
      } else if (action === "api") {
        showApiView("landing");
      } else if (action === "models") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.setTimeout(() => {
          const modelBtnEl = document.getElementById("model-btn");
          const modelMenuEl = document.getElementById("model-menu");
          if (modelBtnEl && modelMenuEl) openMenu(modelBtnEl, modelMenuEl, false);
        }, 320);
      } else if (action === "voice") {
        voiceModeBtn.click();
      } else if (action === "apps") {
        openModal(getAppsBackdrop, getAppsClose);
      } else if (action === "github") {
        syncGithubStarBtn();
        openModal(githubBackdrop, githubClose);
      }
    });
  });

  document.querySelectorAll(".footer-link[data-social]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const platform = btn.getAttribute("data-social");
      showToast(`${platform} link placeholder (offline template)`);
    });
  });

  /* Dialog Helpers & Focus Trap */
  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  function openModal(backdrop, focusTarget) {
    closeAllMenus();
    lastFocusedElement = document.activeElement;
    backdrop.hidden = false;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => {
      focusTarget?.focus();
    }, 10);
  }

  function closeModal(backdrop) {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.style.overflow = "";
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }

  function trapFocus(event, container) {
    if (event.key !== "Tab") return;
    const focusables = getFocusableElements(container);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* Auth Modal */
  document.querySelectorAll("[data-open-auth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isMobileViewport() && appShell.classList.contains("is-drawer-open")) {
        setDrawerOpen(false);
      }
      authError.hidden = true;
      authError.textContent = "";
      openModal(authBackdrop, authCloseBtn);
    });
  });

  authCloseBtn.addEventListener("click", () => closeModal(authBackdrop));
  authBackdrop.addEventListener("click", (event) => {
    if (event.target === authBackdrop) closeModal(authBackdrop);
  });
  authDialog.addEventListener("keydown", (event) => trapFocus(event, authDialog));

  googleAuthBtn.addEventListener("click", () => {
    setSignedIn("user@example.com", { fullName: "Rajesh Kayal", provider: "google" });
    closeModal(authBackdrop);
    showToast("Signed in locally with sample Google account");
  });

  authForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = authEmailInput.value.trim();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!validEmail) {
      authError.textContent = "Enter a valid email address to continue.";
      authError.hidden = false;
      authEmailInput.focus();
      return;
    }
    authError.hidden = true;
    const subscribed = authUpdatesCheckbox.checked;
    setSignedIn(email, {
      fullName: deriveNameFromEmail(email),
      provider: "email",
      updates: subscribed,
    });
    authForm.reset();
    closeModal(authBackdrop);
    showToast(
      subscribed
        ? `Signed in as ${email} (updates enabled locally)`
        : `Signed in as ${email}`
    );
  });

  /* Info Modal (Terms, Privacy, Cookies, Learn More) */
  document.querySelectorAll("[data-info-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-info-modal");
      const copy = infoCopy[key];
      if (!copy) return;
      if (!authBackdrop.hidden) {
        authBackdrop.hidden = true;
      }
      infoTitle.textContent = copy.title;
      infoBody.textContent = copy.body;
      openModal(infoBackdrop, infoOkBtn);
    });
  });

  infoCloseBtn.addEventListener("click", () => closeModal(infoBackdrop));
  infoOkBtn.addEventListener("click", () => closeModal(infoBackdrop));
  infoBackdrop.addEventListener("click", (event) => {
    if (event.target === infoBackdrop) closeModal(infoBackdrop);
  });
  infoBackdrop.addEventListener("keydown", (event) => trapFocus(event, infoBackdrop));

  /* Voice Mode Full-Screen Stage & 3D Particle Globe */
  let voiceState = "idle"; // idle | listening | thinking | speaking | muted
  let voiceConversationActive = false;
  let voiceMuted = false;
  let voiceFrameId = null;
  let voiceSpeakTimer = null;
  let voiceLastFrameTime = 0;
  let voiceClock = 0;
  let voiceRotY = 0;
  let voiceRotX = 0.24;

  // Smoothed visual parameters for silky transitions between states
  const voiceVisual = {
    spin: 0.26,
    wave: 0.018,
    speak: 0,
    energy: 0,
    tintBlue: 0,
    dim: 0,
    scale: 1,
  };

  // Optional live microphone Web Audio analyser
  let voiceMediaStream = null;
  let voiceAudioCtx = null;
  let voiceAnalyser = null;
  let voiceFreqData = null;
  let voiceRecognition = null;

  // Generate evenly distributed Fibonacci sphere points
  const GLOBE_DOT_COUNT = 440;
  const globeGoldenAngle = Math.PI * (3 - Math.sqrt(5));
  const globePoints = Array.from({ length: GLOBE_DOT_COUNT }, (_, i) => {
    const y = 1 - (i / (GLOBE_DOT_COUNT - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = globeGoldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    return {
      x,
      y,
      z,
      lat: Math.asin(y),
      lon: theta % (Math.PI * 2),
      seed: (i * 0.6180339887) % 1,
    };
  });

  const voiceReplies = [
    "I am ready whenever you are. What would you like to build or explore today?",
    "Voice mode is live. Go ahead and ask me anything, and I will respond right here.",
    "Got it. I can help you draft code, plan architecture, or talk through an idea step by step.",
  ];
  let voiceReplyIndex = 0;

  function sampleMicEnergy() {
    if (!voiceAnalyser || !voiceFreqData || voiceMuted || voiceState !== "listening") {
      return 0;
    }
    voiceAnalyser.getByteFrequencyData(voiceFreqData);
    let sum = 0;
    const bins = Math.min(28, voiceFreqData.length);
    for (let i = 1; i < bins; i += 1) {
      sum += voiceFreqData[i];
    }
    const avg = sum / Math.max(1, bins - 1) / 255;
    return Math.min(1, avg * 2.15);
  }

  function releaseVoiceAudio() {
    if (voiceRecognition) {
      try {
        voiceRecognition.onresult = null;
        voiceRecognition.onend = null;
        voiceRecognition.onerror = null;
        voiceRecognition.stop();
      } catch {
        // Ignore stop errors if already stopped
      }
      voiceRecognition = null;
    }
    if (voiceMediaStream) {
      voiceMediaStream.getTracks().forEach((track) => track.stop());
      voiceMediaStream = null;
    }
    if (voiceAudioCtx) {
      try {
        voiceAudioCtx.close();
      } catch {
        // Ignore close errors
      }
      voiceAudioCtx = null;
      voiceAnalyser = null;
      voiceFreqData = null;
    }
  }

  function stopVoiceSpeech() {
    if (voiceSpeakTimer) {
      window.clearTimeout(voiceSpeakTimer);
      voiceSpeakTimer = null;
    }
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  function setVoiceUI(nextState, title, subtitle) {
    voiceState = nextState;
    voiceBackdrop.dataset.state = nextState;

    if (title) voiceTitleText.textContent = title;
    if (subtitle) voiceStatusText.textContent = subtitle;

    const muteLabel = voiceMuted ? "Unmute microphone" : "Mute microphone";
    voiceMuteBtn.setAttribute("aria-pressed", String(voiceMuted));
    voiceMuteBtn.setAttribute("aria-label", muteLabel);
    voiceMuteBtn.setAttribute("data-tooltip", voiceMuted ? "Unmute (M)" : "Mute (M)");

    const isTalkingActive = voiceConversationActive || nextState === "listening" || nextState === "thinking";
    voiceTalkBtn.setAttribute("aria-pressed", String(isTalkingActive));
    voiceTalkBtn.setAttribute(
      "aria-label",
      isTalkingActive ? "Pause conversation" : "Start conversation"
    );
    voiceTalkBtn.setAttribute(
      "data-tooltip",
      isTalkingActive ? "Pause (Space)" : "Start (Space)"
    );

    voiceSpeakBtn.setAttribute("aria-pressed", String(nextState === "speaking"));
    voiceSpeakBtn.setAttribute(
      "aria-label",
      nextState === "speaking" ? "Stop speaking" : "Speak reply"
    );
    voiceSpeakBtn.setAttribute(
      "data-tooltip",
      nextState === "speaking" ? "Stop reply" : "Speak reply"
    );

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches && !voiceBackdrop.hidden) {
      renderVoiceGlobeFrame(0.016);
    }
  }

  function renderVoiceGlobeFrame(dt) {
    if (!voiceGlobeCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = voiceGlobeCanvas.clientWidth || 300;
    const pixelSize = Math.round(size * dpr);
    if (voiceGlobeCanvas.width !== pixelSize || voiceGlobeCanvas.height !== pixelSize) {
      voiceGlobeCanvas.width = pixelSize;
      voiceGlobeCanvas.height = pixelSize;
    }

    const ctx = voiceGlobeCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    const cy = size * 0.5;
    const baseRadius = size * 0.34;

    // Target motion profile per state
    let targetSpin = 0.24;
    let targetWave = 0.014;
    let targetSpeak = 0;
    let targetBlue = 0;
    let targetDim = 0;
    let targetScale = 1;

    if (voiceState === "listening") {
      targetSpin = 0.52;
      targetWave = 0.055;
      targetBlue = 0.65;
      targetScale = 1.03;
    } else if (voiceState === "thinking") {
      targetSpin = 1.05;
      targetWave = 0.04;
      targetBlue = 0.28;
      targetScale = 0.98;
    } else if (voiceState === "speaking") {
      targetSpin = 0.72;
      targetWave = 0.05;
      targetSpeak = 1;
      targetBlue = 0.08;
      targetScale = 1.06;
    } else if (voiceState === "muted") {
      targetSpin = 0.1;
      targetWave = 0.005;
      targetDim = 0.58;
      targetScale = 0.94;
    }

    // Real mic level when listening, otherwise organic voice-cadence envelope
    const realEnergy = sampleMicEnergy();
    let targetEnergy = realEnergy;
    if (voiceState === "listening" && realEnergy < 0.02) {
      targetEnergy = 0.24 + Math.sin(voiceClock * 2.1) * 0.12 + Math.sin(voiceClock * 4.7) * 0.08;
    } else if (voiceState === "speaking") {
      // Rhythmic syllable-like bounce while speaking
      const syllable = Math.abs(Math.sin(voiceClock * 5.6)) * 0.55;
      const cadence = Math.abs(Math.sin(voiceClock * 2.4 + 0.7)) * 0.35;
      const micro = (Math.sin(voiceClock * 11.3) * 0.5 + 0.5) * 0.22;
      targetEnergy = Math.min(1, 0.25 + syllable + cadence + micro);
    }

    const lerp = Math.min(1, dt * 6.5);
    voiceVisual.spin += (targetSpin - voiceVisual.spin) * lerp;
    voiceVisual.wave += (targetWave - voiceVisual.wave) * lerp;
    voiceVisual.speak += (targetSpeak - voiceVisual.speak) * lerp;
    voiceVisual.energy += (targetEnergy - voiceVisual.energy) * Math.min(1, dt * 11);
    voiceVisual.tintBlue += (targetBlue - voiceVisual.tintBlue) * lerp;
    voiceVisual.dim += (targetDim - voiceVisual.dim) * lerp;
    voiceVisual.scale += (targetScale - voiceVisual.scale) * lerp;

    voiceClock += dt;
    voiceRotY += dt * voiceVisual.spin;
    voiceRotX = 0.22 + Math.sin(voiceClock * 0.55) * 0.12;

    const cosY = Math.cos(voiceRotY);
    const sinY = Math.sin(voiceRotY);
    const cosX = Math.cos(voiceRotX);
    const sinX = Math.sin(voiceRotX);

    const isLightTheme = document.documentElement.dataset.theme === "light";

    // Subtle soft radial core glow behind particles
    const glowRadius = baseRadius * (1.28 + voiceVisual.energy * 0.24);
    const coreGlow = ctx.createRadialGradient(cx, cy, baseRadius * 0.1, cx, cy, glowRadius);
    const glowAlpha = (isLightTheme ? 0.08 : 0.07 + voiceVisual.energy * 0.09) * (1 - voiceVisual.dim * 0.7);
    const gr = isLightTheme
      ? Math.round(28 - voiceVisual.tintBlue * 0)
      : Math.round(244 - voiceVisual.tintBlue * 130);
    const gg = isLightTheme
      ? Math.round(28 + voiceVisual.tintBlue * 81)
      : Math.round(243 - voiceVisual.tintBlue * 58);
    const gb = isLightTheme
      ? Math.round(26 + voiceVisual.tintBlue * 170)
      : Math.round(239 + voiceVisual.tintBlue * 14);
    coreGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${glowAlpha.toFixed(3)})`);
    coreGlow.addColorStop(1, isLightTheme ? "rgba(247, 246, 242, 0)" : "rgba(37, 37, 35, 0)");
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Gentle idle breathing
    const breathe = 1 + Math.sin(voiceClock * 1.45) * 0.018;
    const radiusBase = baseRadius * voiceVisual.scale * breathe;

    // Color interpolation for dark mode (ivory -> sky-blue) and light mode (charcoal -> cobalt-blue)
    const baseR = isLightTheme
      ? Math.round(28 + voiceVisual.tintBlue * 0)
      : Math.round(238 - voiceVisual.tintBlue * 124);
    const baseG = isLightTheme
      ? Math.round(28 + voiceVisual.tintBlue * 81)
      : Math.round(237 - voiceVisual.tintBlue * 53);
    const baseB = isLightTheme
      ? Math.round(26 + voiceVisual.tintBlue * 170)
      : Math.round(231 + voiceVisual.tintBlue * 18);

    // Project and depth-sort all dots
    const projected = new Array(globePoints.length);
    for (let i = 0; i < globePoints.length; i += 1) {
      const p = globePoints[i];

      // Organic surface ripple when listening / thinking / speaking
      const ripple =
        Math.sin(p.lat * 5 - voiceClock * 3.6 + p.lon * 2) *
        voiceVisual.wave *
        (0.55 + voiceVisual.energy * 1.65);

      const speakMorph =
        voiceVisual.speak *
        (Math.sin(p.lat * 4 + voiceClock * 7.2) * 0.065 +
          Math.cos(p.lon * 3 - voiceClock * 5.8) * 0.05) *
        (0.35 + voiceVisual.energy * 1.25);

      const radialPush = 1 + ripple + speakMorph + voiceVisual.energy * (voiceVisual.speak * 0.08 + 0.025);

      const px = p.x * radialPush;
      const py = p.y * radialPush;
      const pz = p.z * radialPush;

      // Rotate around Y then X
      const rx = px * cosY + pz * sinY;
      const rz1 = -px * sinY + pz * cosY;
      const ry = py * cosX - rz1 * sinX;
      const rz = py * sinX + rz1 * cosX;

      const perspective = 2.6 / (2.6 - rz);
      const sx = cx + rx * radiusBase * perspective;
      const sy = cy + ry * radiusBase * perspective;
      const depthNorm = (rz + 1.15) / 2.3; // ~0 (back) .. ~1 (front)

      projected[i] = { sx, sy, rz, depthNorm, perspective };
    }

    projected.sort((a, b) => a.rz - b.rz);

    for (let i = 0; i < projected.length; i += 1) {
      const pt = projected[i];
      const clampedDepth = Math.max(0, Math.min(1, pt.depthNorm));
      const dotSize =
        (0.95 + clampedDepth * 1.85) *
        (1 + voiceVisual.energy * voiceVisual.speak * 0.24) *
        (0.88 + pt.perspective * 0.14);

      const alpha =
        (0.14 + Math.pow(clampedDepth, 1.35) * 0.84) *
        (1 - voiceVisual.dim * 0.62) *
        (0.92 + voiceVisual.energy * 0.12);

      ctx.fillStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${Math.min(1, alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, dotSize, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle equator pulse ring when actively speaking
    if (voiceVisual.speak > 0.08) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(voiceClock * 1.2) * 0.12);
      ctx.scale(1, 0.34 + Math.sin(voiceClock * 2.5) * 0.05);
      ctx.beginPath();
      ctx.arc(0, 0, radiusBase * (1.16 + voiceVisual.energy * 0.12), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${(voiceVisual.speak * 0.22 * (0.5 + voiceVisual.energy)).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }
  }

  function startVoiceLoop() {
    stopVoiceLoop();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderVoiceGlobeFrame(0.016);
    if (reduced) return;

    voiceLastFrameTime = performance.now();
    const tick = (now) => {
      if (voiceBackdrop.hidden) {
        voiceFrameId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - voiceLastFrameTime) / 1000));
      voiceLastFrameTime = now;
      renderVoiceGlobeFrame(dt);
      voiceFrameId = window.requestAnimationFrame(tick);
    };
    voiceFrameId = window.requestAnimationFrame(tick);
  }

  function stopVoiceLoop() {
    if (voiceFrameId !== null) {
      window.cancelAnimationFrame(voiceFrameId);
      voiceFrameId = null;
    }
  }

  async function startListeningSession() {
    stopVoiceSpeech();
    voiceConversationActive = true;
    voiceMuted = false;
    setVoiceUI("listening", "Listening…", "Speak naturally — tap the orb or pause anytime");

    // Attempt Web Audio mic reactivity cleanly (graceful fallback if unavailable)
    if (!voiceMediaStream && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        voiceMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (voiceBackdrop.hidden || !voiceConversationActive || voiceMuted) {
          releaseVoiceAudio();
          return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          voiceAudioCtx = new AudioCtx();
          const source = voiceAudioCtx.createMediaStreamSource(voiceMediaStream);
          voiceAnalyser = voiceAudioCtx.createAnalyser();
          voiceAnalyser.fftSize = 128;
          voiceFreqData = new Uint8Array(voiceAnalyser.frequencyBinCount);
          source.connect(voiceAnalyser);
        }
      } catch {
        // Microphone denied/unavailable — globe smoothly runs ambient listening motion
      }
    }

    // Optional live captioning via SpeechRecognition when supported
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec && !voiceRecognition && !voiceBackdrop.hidden && voiceConversationActive && !voiceMuted) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (event) => {
          const result = event.results[event.results.length - 1];
          const text = result && result[0] ? result[0].transcript.trim() : "";
          if (text && voiceState === "listening") {
            voiceStatusText.textContent = text;
          }
          if (result && result.isFinal && text) {
            setVoiceUI("thinking", "Thinking…", text);
            window.setTimeout(() => {
              if (!voiceBackdrop.hidden && voiceConversationActive && voiceState === "thinking") {
                speakVoiceReply(`I heard "${text}". How would you like to proceed?`);
              }
            }, 900);
          }
        };
        rec.onerror = () => {
          // Keep ambient listening state if speech recognition errors
        };
        rec.start();
        voiceRecognition = rec;
      } catch {
        voiceRecognition = null;
      }
    }
  }

  function pauseListeningSession() {
    voiceConversationActive = false;
    stopVoiceSpeech();
    releaseVoiceAudio();
    if (voiceMuted) {
      setVoiceUI("muted", "Microphone muted", "Tap mute to resume listening");
    } else {
      setVoiceUI("idle", "Ready to talk", "Tap the orb or microphone to begin");
    }
  }

  function speakVoiceReply(customLine) {
    if (voiceState === "speaking" && !customLine) {
      stopVoiceSpeech();
      if (voiceConversationActive && !voiceMuted) {
        setVoiceUI("listening", "Listening…", "Speak naturally — tap the orb or pause anytime");
      } else {
        setVoiceUI(voiceMuted ? "muted" : "idle", voiceMuted ? "Microphone muted" : "Ready to talk", voiceMuted ? "Tap mute to resume listening" : "Tap the orb or microphone to begin");
      }
      return;
    }

    stopVoiceSpeech();
    const line = customLine || voiceReplies[voiceReplyIndex % voiceReplies.length];
    if (!customLine) voiceReplyIndex += 1;

    setVoiceUI("speaking", "Speaking…", line);

    const finishSpeaking = () => {
      if (voiceBackdrop.hidden || voiceState !== "speaking") return;
      if (voiceConversationActive && !voiceMuted) {
        setVoiceUI("listening", "Listening…", "Speak naturally — tap the orb or pause anytime");
      } else if (voiceMuted) {
        setVoiceUI("muted", "Microphone muted", "Tap mute to resume listening");
      } else {
        setVoiceUI("idle", "Ready to talk", "Tap the orb or microphone to begin");
      }
    };

    if ("speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined") {
      try {
        const utterance = new window.SpeechSynthesisUtterance(line);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.onend = finishSpeaking;
        utterance.onerror = finishSpeaking;
        window.speechSynthesis.speak(utterance);
        // Safety fallback timer in case browser suppresses onend
        voiceSpeakTimer = window.setTimeout(finishSpeaking, 9000);
        return;
      } catch {
        // Fall through to visual speaking cadence timer
      }
    }
    voiceSpeakTimer = window.setTimeout(finishSpeaking, 4200);
  }

  function closeVoiceMode() {
    voiceConversationActive = false;
    voiceMuted = false;
    stopVoiceSpeech();
    releaseVoiceAudio();
    stopVoiceLoop();
    closeModal(voiceBackdrop);
  }

  voiceModeBtn.addEventListener("click", () => {
    voiceConversationActive = false;
    voiceMuted = false;
    voiceClock = 0;
    voiceRotY = 0;
    setVoiceUI("idle", "Ready to talk", "Tap the orb or microphone to begin");
    openModal(voiceBackdrop, voiceTalkBtn);
    startVoiceLoop();
  });

  voiceTalkBtn.addEventListener("click", () => {
    if (voiceConversationActive || voiceState === "listening" || voiceState === "thinking") {
      pauseListeningSession();
    } else {
      startListeningSession();
    }
  });

  voiceGlobeTrigger.addEventListener("click", () => {
    if (voiceState === "speaking") {
      speakVoiceReply();
    } else if (voiceConversationActive || voiceState === "listening") {
      pauseListeningSession();
    } else {
      startListeningSession();
    }
  });

  voiceMuteBtn.addEventListener("click", () => {
    voiceMuted = !voiceMuted;
    if (voiceMuted) {
      stopVoiceSpeech();
      releaseVoiceAudio();
      setVoiceUI("muted", "Microphone muted", "Tap mute to resume listening");
    } else if (voiceConversationActive) {
      startListeningSession();
    } else {
      setVoiceUI("idle", "Ready to talk", "Tap the orb or microphone to begin");
    }
  });

  voiceSpeakBtn.addEventListener("click", () => {
    speakVoiceReply();
  });

  voiceCloseBtn.addEventListener("click", closeVoiceMode);
  voiceEndBtn.addEventListener("click", closeVoiceMode);

  voiceBackdrop.addEventListener("keydown", (event) => {
    trapFocus(event, voiceBackdrop);
    if (event.key === " " && document.activeElement === voiceBackdrop) {
      event.preventDefault();
      voiceTalkBtn.click();
    } else if ((event.key === "m" || event.key === "M") && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      voiceMuteBtn.click();
    }
  });

  window.addEventListener("resize", () => {
    if (!voiceBackdrop.hidden && voiceFrameId === null) {
      renderVoiceGlobeFrame(0.016);
    }
  });

  /* ==========================================================
     ChatOps API Flow (Landing Wave -> Split Auth -> API Keys)
     ========================================================== */
  const apiLandingView = document.getElementById("api-landing-view");
  const apiAuthView = document.getElementById("api-auth-view");
  const apiKeysView = document.getElementById("api-keys-view");
  const apiWaveCanvas = document.getElementById("api-wave-canvas");
  const apiMenuBtn = document.getElementById("api-menu-btn");
  const apiMenuPopover = document.getElementById("api-menu-popover");
  const apiGetStartedBtn = document.getElementById("api-get-started-btn");

  const apiCardTitle = document.getElementById("api-card-title");
  const apiGoogleBtn = document.getElementById("api-google-btn");
  const apiSignupForm = document.getElementById("api-signup-form");
  const apiNameRow = document.getElementById("api-name-row");
  const apiRoleField = document.getElementById("api-role-field");
  const apiReferralField = document.getElementById("api-referral-field");
  const apiChecksGroup = document.getElementById("api-checks-group");
  const apiFirstName = document.getElementById("api-first-name");
  const apiLastName = document.getElementById("api-last-name");
  const apiEmail = document.getElementById("api-email");
  const apiPassword = document.getElementById("api-password");
  const apiPasswordToggle = document.getElementById("api-password-toggle");
  const apiTermsCheck = document.getElementById("api-terms-check");
  const apiFormError = document.getElementById("api-form-error");
  const apiFormSubmit = document.getElementById("api-form-submit");
  const apiAuthSwitch = document.getElementById("api-auth-switch");

  const apiCreateKeyForm = document.getElementById("api-create-key-form");
  const apiKeyNameInput = document.getElementById("api-key-name-input");
  const apiKeyCancelBtn = document.getElementById("api-key-cancel-btn");
  const apiNewKeyBanner = document.getElementById("api-new-key-banner");
  const apiNewKeyValue = document.getElementById("api-new-key-value");
  const apiCopyNewKeyBtn = document.getElementById("api-copy-new-key-btn");
  const apiKeysEmpty = document.getElementById("api-keys-empty");
  const apiKeysList = document.getElementById("api-keys-list");
  const apiSetupCommand = document.getElementById("api-setup-command");
  const apiCopySetupBtn = document.getElementById("api-copy-setup-btn");

  state.apiKeys = [];
  let apiAuthMode = "signup";
  let apiWaveFrame = null;
  let apiWaveTime = 0;

  /* Nodal Curved Wave Animation (ChatOps API landing motion) */
  const waveStrands = Array.from({ length: 16 }, (_, i) => {
    const spread = (i - 7.5) / 7.5; // -1 .. +1
    return {
      spread,
      phase: i * 0.42,
      nodePos: (i * 0.19 + 0.08) % 1,
      nodeSpeed: 0.00018 + (i % 5) * 0.000045,
      nodeSize: 6 + (i % 3) * 3,
      hasNode: i % 2 === 0 || i === 3 || i === 11,
    };
  });

  function renderApiWaveFrame() {
    if (!apiWaveCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = apiWaveCanvas.clientWidth || window.innerWidth;
    const height = apiWaveCanvas.clientHeight || window.innerHeight;
    if (apiWaveCanvas.width !== Math.round(width * dpr) || apiWaveCanvas.height !== Math.round(height * dpr)) {
      apiWaveCanvas.width = Math.round(width * dpr);
      apiWaveCanvas.height = Math.round(height * dpr);
    }

    const ctx = apiWaveCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const midY = height * 0.5;
    const maxAmp = Math.min(height * 0.49, 460);

    waveStrands.forEach((strand, idx) => {
      const waveDrift = Math.sin(apiWaveTime * 0.00055 + strand.phase) * 14;
      const amp = strand.spread * maxAmp;

      ctx.beginPath();
      const steps = 64;
      const pts = [];
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const x = t * width;
        const envelope = Math.pow(Math.sin(t * Math.PI), 1.75);
        const ripple = Math.sin(t * Math.PI * 2 + apiWaveTime * 0.0004 + strand.phase) * 6 * envelope;
        const y = midY + (amp + waveDrift) * envelope + ripple;
        pts.push({ x, y });
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      const isLightApi = document.documentElement.dataset.theme === "light";
      const alpha = (isLightApi ? 0.12 : 0.09) + (1 - Math.abs(strand.spread)) * 0.09;
      ctx.strokeStyle = isLightApi
        ? `rgba(28, 28, 24, ${alpha.toFixed(3)})`
        : `rgba(230, 229, 222, ${alpha.toFixed(3)})`;
      ctx.lineWidth = idx % 4 === 0 ? 1.2 : 0.85;
      ctx.stroke();

      if (strand.hasNode) {
        const nt = (strand.nodePos + apiWaveTime * strand.nodeSpeed) % 1;
        const exact = nt * steps;
        const i0 = Math.floor(exact);
        const i1 = Math.min(i0 + 1, steps);
        const frac = exact - i0;
        const p0 = pts[i0];
        const p1 = pts[i1];
        const nx = p0.x + (p1.x - p0.x) * frac;
        const ny = p0.y + (p1.y - p0.y) * frac;
        const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const nodeAlpha = Math.sin(nt * Math.PI) * (isLightApi ? 0.24 : 0.28);

        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(angle);
        ctx.fillStyle = isLightApi
          ? `rgba(28, 28, 24, ${nodeAlpha.toFixed(3)})`
          : `rgba(220, 219, 212, ${nodeAlpha.toFixed(3)})`;
        const half = strand.nodeSize / 2;
        ctx.fillRect(-half, -half, strand.nodeSize, strand.nodeSize);
        ctx.restore();
      }
    });
  }

  function startApiWave() {
    stopApiWave();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderApiWaveFrame();
    if (reduced) return;

    let last = performance.now();
    const loop = (now) => {
      if (apiLandingView.hidden) {
        apiWaveFrame = null;
        return;
      }
      apiWaveTime += now - last;
      last = now;
      renderApiWaveFrame();
      apiWaveFrame = window.requestAnimationFrame(loop);
    };
    apiWaveFrame = window.requestAnimationFrame(loop);
  }

  function stopApiWave() {
    if (apiWaveFrame !== null) {
      window.cancelAnimationFrame(apiWaveFrame);
      apiWaveFrame = null;
    }
  }

  window.addEventListener("resize", () => {
    if (!apiLandingView.hidden && apiWaveFrame === null) {
      renderApiWaveFrame();
    }
  });

  function hideApiViews() {
    apiLandingView.hidden = true;
    apiAuthView.hidden = true;
    apiKeysView.hidden = true;
    apiMenuPopover.hidden = true;
    apiMenuBtn.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    stopApiWave();
  }

  function showApiView(view) {
    hideApiViews();
    document.body.style.overflow = "hidden";
    if (view === "landing") {
      apiLandingView.hidden = false;
      startApiWave();
    } else if (view === "auth") {
      apiAuthView.hidden = false;
    } else if (view === "keys") {
      apiKeysView.hidden = false;
      renderApiKeys();
    }
  }

  apiMenuBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    const opening = apiMenuPopover.hidden;
    apiMenuPopover.hidden = !opening;
    apiMenuBtn.setAttribute("aria-expanded", String(opening));
  });

  document.addEventListener("click", (event) => {
    if (!apiMenuPopover.hidden && !apiMenuBtn.contains(event.target) && !apiMenuPopover.contains(event.target)) {
      apiMenuPopover.hidden = true;
      apiMenuBtn.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelectorAll("[data-api-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-api-action");
      if (action === "back-home") {
        hideApiViews();
        navButtons.forEach((other) => {
          const isNew = other.getAttribute("data-nav") === "new-chat";
          other.classList.toggle("is-active", isNew);
          if (isNew) other.setAttribute("aria-current", "page");
          else other.removeAttribute("aria-current");
        });
      } else if (action === "open-landing") {
        showApiView("landing");
      } else if (action === "open-auth") {
        showApiView("auth");
      } else if (action === "open-keys") {
        showApiView(state.userEmail ? "keys" : "auth");
      }
    });
  });

  apiGetStartedBtn.addEventListener("click", () => {
    showApiView(state.userEmail ? "keys" : "auth");
  });

  /* API Auth View (Create account / Sign in toggle) */
  function setApiAuthMode(mode) {
    apiAuthMode = mode;
    const isSignup = mode === "signup";
    apiCardTitle.textContent = isSignup ? "Create your account" : "Sign in to ChatOps API";
    apiNameRow.hidden = !isSignup;
    apiRoleField.hidden = !isSignup;
    apiReferralField.hidden = !isSignup;
    apiChecksGroup.hidden = !isSignup;
    apiFormSubmit.textContent = isSignup ? "Create account" : "Sign in";
    apiAuthSwitch.textContent = isSignup
      ? "Already have an account? Sign in"
      : "Need an account? Create account";
    apiFormError.hidden = true;
    apiFormError.textContent = "";
  }

  apiAuthSwitch.addEventListener("click", () => {
    setApiAuthMode(apiAuthMode === "signup" ? "signin" : "signup");
  });

  document.querySelectorAll(".role-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".role-chip").forEach((c) => c.classList.remove("is-selected"));
      chip.classList.add("is-selected");
    });
  });

  apiPasswordToggle.addEventListener("click", () => {
    const showing = apiPassword.type === "text";
    apiPassword.type = showing ? "password" : "text";
    apiPasswordToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
  });

  apiGoogleBtn.addEventListener("click", () => {
    setSignedIn("user@example.com", { fullName: "Rajesh Kayal", provider: "google" });
    showApiView("keys");
    showToast("Signed in to ChatOps API locally");
  });

  apiSignupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = apiEmail.value.trim();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (apiAuthMode === "signup") {
      if (!apiFirstName.value.trim() || !apiLastName.value.trim()) {
        apiFormError.textContent = "Please enter your first and last name.";
        apiFormError.hidden = false;
        return;
      }
      if (!validEmail) {
        apiFormError.textContent = "Please enter a valid email address.";
        apiFormError.hidden = false;
        return;
      }
      if (!apiTermsCheck.checked) {
        apiFormError.textContent = "Please agree to the Terms of Service and Privacy Policy.";
        apiFormError.hidden = false;
        return;
      }
    } else if (!validEmail) {
      apiFormError.textContent = "Please enter a valid email address.";
      apiFormError.hidden = false;
      return;
    }

    apiFormError.hidden = true;
    const enteredName =
      apiAuthMode === "signup"
        ? `${apiFirstName.value.trim()} ${apiLastName.value.trim()}`.trim()
        : deriveNameFromEmail(email);
    setSignedIn(email, {
      fullName: enteredName,
      provider: "email",
    });
    apiSignupForm.reset();
    showApiView("keys");
    showToast(`Welcome to ChatOps API, ${email}`);
  });

  /* API Keys Manager */
  function generateLocalApiKey() {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let token = "co_live_";
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(28);
      window.crypto.getRandomValues(bytes);
      for (let i = 0; i < bytes.length; i += 1) {
        token += chars[bytes[i] % chars.length];
      }
      return token;
    }
    for (let i = 0; i < 28; i += 1) {
      token += chars[Math.floor(Math.random() * chars.length)];
    }
    return token;
  }

  function renderApiKeys() {
    if (state.apiKeys.length === 0) {
      apiKeysEmpty.hidden = false;
      apiKeysList.hidden = true;
      return;
    }
    apiKeysEmpty.hidden = true;
    apiKeysList.hidden = false;
    apiKeysList.innerHTML = "";
    state.apiKeys.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "api-key-row";

      const left = document.createElement("div");
      const nameEl = document.createElement("div");
      nameEl.className = "api-key-row-name";
      nameEl.textContent = item.name;

      const metaEl = document.createElement("div");
      metaEl.className = "api-key-row-meta";
      metaEl.textContent = `${item.masked} · Created ${item.created}`;
      left.append(nameEl, metaEl);

      const revokeBtn = document.createElement("button");
      revokeBtn.type = "button";
      revokeBtn.className = "btn btn-outline btn-sm";
      revokeBtn.textContent = "Revoke";
      revokeBtn.addEventListener("click", () => {
        state.apiKeys.splice(index, 1);
        renderApiKeys();
        showToast("API key revoked");
      });

      row.append(left, revokeBtn);
      apiKeysList.appendChild(row);
    });
  }

  async function copyText(value, message) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(message);
    } catch {
      showToast("Copy unavailable — select text manually");
    }
  }

  apiCreateKeyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = apiKeyNameInput.value.trim() || "My API Key";
    const fullKey = generateLocalApiKey();
    const masked = `${fullKey.slice(0, 10)}••••••••${fullKey.slice(-4)}`;
    const created = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    state.apiKeys.unshift({ name, masked, created });
    apiKeyNameInput.value = "";
    apiNewKeyValue.textContent = fullKey;
    apiNewKeyBanner.hidden = false;
    renderApiKeys();
    showToast(`Created key "${name}"`);
  });

  apiKeyCancelBtn.addEventListener("click", () => {
    apiKeyNameInput.value = "";
    apiNewKeyBanner.hidden = true;
  });

  apiCopyNewKeyBtn.addEventListener("click", () => {
    copyText(apiNewKeyValue.textContent || "", "API key copied");
  });

  apiCopySetupBtn.addEventListener("click", () => {
    copyText(apiSetupCommand.textContent || "", "Setup command copied");
  });

  /* Global Escape Handler */
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (isListening) {
      stopInlineVoiceTyping({ sendAfter: false });
    } else if (!voiceBackdrop.hidden) {
      closeVoiceMode();
    } else if (pluginConnectBackdrop && !pluginConnectBackdrop.hidden) {
      closeModal(pluginConnectBackdrop);
    } else if (projectIconPicker && !projectIconPicker.hidden) {
      setProjectIconPickerOpen(false);
    } else if (projectMemoryMenu && !projectMemoryMenu.hidden) {
      setProjectMemoryMenuOpen(false);
    } else if (projectModalBackdrop && !projectModalBackdrop.hidden) {
      closeModal(projectModalBackdrop);
    } else if (getAppsBackdrop && !getAppsBackdrop.hidden) {
      closeModal(getAppsBackdrop);
    } else if (githubBackdrop && !githubBackdrop.hidden) {
      closeModal(githubBackdrop);
    } else if (Array.from(document.querySelectorAll(".profile-more-menu")).some((m) => !m.hidden)) {
      closeProfileMoreMenus();
    } else if (!settingsModalBackdrop.hidden) {
      closeModal(settingsModalBackdrop);
    } else if (!accountModalBackdrop.hidden) {
      closeModal(accountModalBackdrop);
    } else if (!infoBackdrop.hidden) {
      closeModal(infoBackdrop);
    } else if (!authBackdrop.hidden) {
      closeModal(authBackdrop);
    } else if (pluginsView && !pluginsView.hidden) {
      hidePluginsView();
      navButtons.forEach((other) => {
        const isNew = other.getAttribute("data-nav") === "new-chat";
        other.classList.toggle("is-active", isNew);
        if (isNew) other.setAttribute("aria-current", "page");
        else other.removeAttribute("aria-current");
      });
    } else if (!apiMenuPopover.hidden) {
      apiMenuPopover.hidden = true;
      apiMenuBtn.setAttribute("aria-expanded", "false");
    } else if (!apiLandingView.hidden || !apiAuthView.hidden || !apiKeysView.hidden) {
      hideApiViews();
      navButtons.forEach((other) => {
        const isNew = other.getAttribute("data-nav") === "new-chat";
        other.classList.toggle("is-active", isNew);
        if (isNew) other.setAttribute("aria-current", "page");
        else other.removeAttribute("aria-current");
      });
    } else if (menuPairs.some(({ menu }) => !menu.hidden)) {
      closeAllMenus();
    } else if (appShell.classList.contains("is-drawer-open")) {
      setDrawerOpen(false);
    }
  });
})();
