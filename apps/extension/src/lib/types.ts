export type ChatMode = "chat" | "agent";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
}

export interface TabSummary {
  id: number;
  title: string;
  url: string;
}

export interface PageContext {
  url: string;
  title: string;
  text: string;
  capturedAt: number;
}

/** Requests sent from the side panel to the background service worker. */
export type BackgroundRequest =
  | { type: "get-active-tab" }
  | { type: "read-active-page" };

/** Request sent from the background worker to the content script. */
export type ContentScriptRequest = { type: "extract-page-context" };

export type BackgroundResponse =
  | { type: "active-tab-result"; ok: true; tab: TabSummary }
  | { type: "active-tab-result"; ok: false; error: string }
  | {
      type: "read-active-page-result";
      ok: true;
      tab: TabSummary;
      page: PageContext;
    }
  | { type: "read-active-page-result"; ok: false; error: string };

export type ContentScriptResponse =
  | { type: "page-context-result"; ok: true; page: PageContext }
  | { type: "page-context-result"; ok: false; error: string };

export type ExtensionRequest = BackgroundRequest | ContentScriptRequest;
export type ExtensionResponse = BackgroundResponse | ContentScriptResponse;
