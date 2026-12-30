import type {
  BackgroundRequest,
  BackgroundResponse,
  BrowserAction,
  ContentScriptRequest,
  ContentScriptResponse,
  PageContext,
  TabSummary,
} from "./lib/types";

function reportError(context: string, error: unknown): void {
  console.error(`[ChatOps] ${context}`, error);
}

async function configureSidePanelBehavior(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (error) {
    reportError("Could not configure side panel behavior.", error);
  }
}

void configureSidePanelBehavior();

chrome.runtime.onInstalled.addListener(() => {
  void configureSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  void configureSidePanelBehavior();
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId === undefined) return;
  void chrome.sidePanel.open({ windowId: tab.windowId }).catch((error) => {
    reportError("Could not open the side panel.", error);
  });
});

function toTabSummary(tab: chrome.tabs.Tab): TabSummary | null {
  if (!tab.id) return null;
  return {
    id: tab.id,
    title: tab.title?.trim() || "Untitled tab",
    url: tab.url ?? tab.pendingUrl ?? "",
    active: tab.active,
  };
}

async function getActiveTab(): Promise<TabSummary | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ? toTabSummary(tab) : null;
}

async function listTabs(): Promise<TabSummary[]> {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  return tabs
    .map(toTabSummary)
    .filter((tab): tab is TabSummary => Boolean(tab && !isRestrictedUrl(tab.url)));
}

async function resolveTargetTab(tabId?: number): Promise<TabSummary | null> {
  if (tabId !== undefined) {
    try {
      const tab = await chrome.tabs.get(tabId);
      return toTabSummary(tab);
    } catch {
      return null;
    }
  }
  return getActiveTab();
}

function isRestrictedUrl(url: string): boolean {
  if (!url) return true;
  if (
    /^(chrome|chrome-extension|edge|about|devtools|view-source|data|blob):/i.test(
      url,
    )
  ) {
    return true;
  }
  return /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(
    url,
  );
}

async function sendToContentScript(
  tabId: number,
  request: ContentScriptRequest,
): Promise<ContentScriptResponse> {
  try {
    return (await chrome.tabs.sendMessage(tabId, request)) as ContentScriptResponse;
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
    return (await chrome.tabs.sendMessage(tabId, request)) as ContentScriptResponse;
  }
}

function readableError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "Unable to read the page.";
  if (/cannot access|cannot access contents|missing host permission/i.test(message)) {
    return "Chrome blocked access to this page. Open a regular website tab and click the ChatOps icon again.";
  }
  if (/no tab with id/i.test(message)) {
    return "The active tab changed. Try reading the page again.";
  }
  return message || "Unable to read the page.";
}

async function captureTabScreenshot(tabId: number): Promise<string | undefined> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active || tab.windowId === undefined) return undefined;
    return await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: "png",
    });
  } catch {
    return undefined;
  }
}

async function readPageContext(
  tabId?: number,
  includeScreenshot = false,
): Promise<BackgroundResponse> {
  const tab = await resolveTargetTab(tabId);
  if (!tab) {
    return {
      type: "read-active-page-result",
      ok: false,
      error: "No active tab was found.",
    };
  }
  if (isRestrictedUrl(tab.url)) {
    return {
      type: "read-active-page-result",
      ok: false,
      error: "This page cannot be read. Open a regular website tab and try again.",
    };
  }

  try {
    const response = await sendToContentScript(tab.id, {
      type: "extract-page-context",
    });
    if (response.type !== "page-context-result" || !response.ok) {
      return {
        type: "read-active-page-result",
        ok: false,
        error:
          response.type === "page-context-result"
            ? response.error
            : "Unexpected response from content script.",
      };
    }

    const screenshotBase64 = includeScreenshot
      ? await captureTabScreenshot(tab.id)
      : undefined;

    const page: PageContext = {
      ...response.page,
      tabId: tab.id,
      ...(screenshotBase64 ? { screenshotBase64 } : {}),
    };

    return {
      type: "read-active-page-result",
      ok: true,
      tab,
      page,
    };
  } catch (error) {
    return {
      type: "read-active-page-result",
      ok: false,
      error: readableError(error),
    };
  }
}

async function waitForTabComplete(tabId: number, timeoutMs = 10_000): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, timeoutMs);

    function listener(
      updatedTabId: number,
      changeInfo: chrome.tabs.OnUpdatedInfo,
    ) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function executeActionOnTab(
  action: BrowserAction,
  tabId?: number,
): Promise<BackgroundResponse> {
  const tab = await resolveTargetTab(tabId);
  if (!tab) {
    return {
      type: "execute-action-result",
      ok: false,
      error: "No target tab was found.",
    };
  }
  if (isRestrictedUrl(tab.url)) {
    return {
      type: "execute-action-result",
      ok: false,
      error: "Cannot execute actions on restricted browser pages.",
    };
  }

  try {
    if (action.type === "navigate") {
      await chrome.tabs.update(tab.id, { url: action.url });
      await waitForTabComplete(tab.id);
      const refreshed = await readPageContext(tab.id, true);
      if (refreshed.type === "read-active-page-result" && refreshed.ok) {
        return {
          type: "execute-action-result",
          ok: true,
          result: {
            ok: true,
            actionType: "navigate",
            message: `Navigated to ${action.url}.`,
          },
          page: refreshed.page,
        };
      }
      return {
        type: "execute-action-result",
        ok: false,
        error:
          refreshed.type === "read-active-page-result"
            ? refreshed.error
            : "Could not read page after navigation.",
      };
    }

    const execResponse = await sendToContentScript(tab.id, {
      type: "execute-browser-action",
      action,
    });
    if (execResponse.type !== "action-execution-result" || !execResponse.ok) {
      return {
        type: "execute-action-result",
        ok: false,
        error:
          execResponse.type === "action-execution-result"
            ? execResponse.error
            : "Action execution failed.",
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 350));

    const refreshed = await readPageContext(tab.id, true);
    if (refreshed.type === "read-active-page-result" && refreshed.ok) {
      return {
        type: "execute-action-result",
        ok: true,
        result: execResponse.result,
        page: refreshed.page,
      };
    }

    return {
      type: "execute-action-result",
      ok: false,
      error:
        refreshed.type === "read-active-page-result"
          ? refreshed.error
          : "Could not re-observe page after action.",
    };
  } catch (error) {
    return {
      type: "execute-action-result",
      ok: false,
      error: readableError(error),
    };
  }
}

function isBackgroundRequest(value: unknown): value is BackgroundRequest {
  if (!value || typeof value !== "object" || !("type" in value)) return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === "get-active-tab" ||
    type === "list-tabs" ||
    type === "read-active-page" ||
    type === "execute-action"
  );
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isBackgroundRequest(message)) {
    return;
  }

  if (message.type === "get-active-tab") {
    void getActiveTab()
      .then((tab): BackgroundResponse =>
        tab
          ? { type: "active-tab-result", ok: true, tab }
          : {
              type: "active-tab-result",
              ok: false,
              error: "No active tab was found.",
            },
      )
      .catch((error: unknown): BackgroundResponse => ({
        type: "active-tab-result",
        ok: false,
        error: readableError(error),
      }))
      .then((response) => sendResponse(response));
    return true;
  }

  if (message.type === "list-tabs") {
    void listTabs()
      .then((tabs): BackgroundResponse => ({
        type: "list-tabs-result",
        ok: true,
        tabs,
      }))
      .catch((error: unknown): BackgroundResponse => ({
        type: "list-tabs-result",
        ok: false,
        error: readableError(error),
      }))
      .then((response) => sendResponse(response));
    return true;
  }

  if (message.type === "read-active-page") {
    void readPageContext(message.tabId, Boolean(message.includeScreenshot)).then(
      (response) => sendResponse(response),
    );
    return true;
  }

  if (message.type === "execute-action") {
    void executeActionOnTab(message.action, message.tabId).then((response) =>
      sendResponse(response),
    );
    return true;
  }
});
