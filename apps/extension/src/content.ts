import type {
  ContentScriptRequest,
  ContentScriptResponse,
  PageContext,
} from "./lib/types";

function readVisibleText(): string {
  const body = document.body;
  if (!body) return document.documentElement?.innerText?.trim() ?? "";
  return body.innerText.replace(/\n{3,}/g, "\n\n").trim();
}

function createPageContext(): PageContext {
  return {
    url: window.location.href,
    title: document.title,
    text: readVisibleText(),
    capturedAt: Date.now(),
  };
}

function isExtractPageContextRequest(
  value: unknown,
): value is ContentScriptRequest {
  if (value === null || typeof value !== "object" || !("type" in value)) {
    return false;
  }
  return (value as { type?: unknown }).type === "extract-page-context";
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isExtractPageContextRequest(message)) return;

  try {
    const response: ContentScriptResponse = {
      type: "page-context-result",
      ok: true,
      page: createPageContext(),
    };
    sendResponse(response);
  } catch (error) {
    const response: ContentScriptResponse = {
      type: "page-context-result",
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Unable to read the visible page content.",
    };
    sendResponse(response);
  }
});
