import type {
  BackgroundRequest,
  BackgroundResponse,
  ContentScriptRequest,
  ContentScriptResponse,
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

async function getActiveTab(): Promise<TabSummary | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  return {
    id: tab.id,
    title: tab.title?.trim() || "Untitled tab",
    url: tab.url ?? tab.pendingUrl ?? "",
  };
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

async function requestPageContext(
  tabId: number,
): Promise<ContentScriptResponse> {
  const request: ContentScriptRequest = { type: "extract-page-context" };
  return (await chrome.tabs.sendMessage(
    tabId,
    request,
  )) as ContentScriptResponse;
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

async function readActivePage(): Promise<BackgroundResponse> {
  const tab = await getActiveTab();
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
    let response: ContentScriptResponse;
    try {
      response = await requestPageContext(tab.id);
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
      response = await requestPageContext(tab.id);
    }

    if (!response.ok) {
      return {
        type: "read-active-page-result",
        ok: false,
        error: response.error,
      };
    }
    return {
      type: "read-active-page-result",
      ok: true,
      tab,
      page: response.page,
    };
  } catch (error) {
    return {
      type: "read-active-page-result",
      ok: false,
      error: readableError(error),
    };
  }
}

function isBackgroundRequest(value: unknown): value is BackgroundRequest {
  if (!value || typeof value !== "object" || !("type" in value)) return false;
  const type = (value as { type?: unknown }).type;
  return type === "get-active-tab" || type === "read-active-page";
}

chrome.runtime.onMessage.addListener(
  (message: unknown, sender, sendResponse) => {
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

    if (message.type === "read-active-page") {
      void readActivePage().then((response) => sendResponse(response));
      return true;
    }
  },
);
