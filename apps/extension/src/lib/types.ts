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
  active?: boolean;
}

export interface DomElementSnapshot {
  elementId: string;
  tag: string;
  role?: string;
  type?: string;
  name?: string;
  text?: string;
  placeholder?: string;
  ariaLabel?: string;
  href?: string;
  value?: string;
  disabled?: boolean;
}

export interface PageContext {
  tabId?: number;
  url: string;
  title: string;
  text: string;
  elements: DomElementSnapshot[];
  screenshotBase64?: string;
  capturedAt: number;
}

export type BrowserAction =
  | { type: "click"; elementId: string; description: string }
  | {
      type: "type";
      elementId: string;
      text: string;
      clearFirst?: boolean;
      pressEnter?: boolean;
      description: string;
    }
  | { type: "select"; elementId: string; value: string; description: string }
  | {
      type: "scroll";
      direction: "up" | "down" | "top" | "bottom";
      amount?: number;
      description: string;
    }
  | { type: "navigate"; url: string; description: string }
  | { type: "wait"; ms: number; description: string }
  | { type: "finish"; summary: string };

export interface ActionExecutionResult {
  ok: boolean;
  actionType: string;
  message?: string;
  error?: string;
}

export type BrowserTaskStatus =
  | "pending"
  | "observing"
  | "planning"
  | "awaiting_approval"
  | "executing"
  | "completed"
  | "failed"
  | "cancelled";

export type RiskLevel = "low" | "medium" | "high";

export interface BrowserAgentStep {
  id: number;
  task_id: number;
  step_number: number;
  phase: "observe" | "plan" | "approval" | "act";
  thought: string | null;
  proposed_action: BrowserAction | null;
  approval_status: "not_required" | "pending" | "approved" | "rejected";
  risk_level: RiskLevel | null;
  approval_reason: string | null;
  execution_result: ActionExecutionResult | null;
  created_at: string;
}

export interface BrowserAgentTask {
  id: number;
  user_id: number;
  goal: string;
  status: BrowserTaskStatus;
  tab_id: number | null;
  tab_url: string | null;
  tab_title: string | null;
  current_step: number;
  max_steps: number;
  require_all_approvals: boolean;
  plan_summary: string | null;
  final_result: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthSession {
  apiBaseUrl: string;
  token: string;
  user: {
    id: number;
    name: string;
    email: string;
    role: string;
  };
}

/** Requests sent from the side panel to the background service worker. */
export type BackgroundRequest =
  | { type: "get-active-tab" }
  | { type: "list-tabs" }
  | { type: "read-active-page"; tabId?: number; includeScreenshot?: boolean }
  | { type: "execute-action"; tabId?: number; action: BrowserAction };

/** Requests sent from the background worker to the content script. */
export type ContentScriptRequest =
  | { type: "extract-page-context" }
  | { type: "execute-browser-action"; action: BrowserAction };

export type BackgroundResponse =
  | { type: "active-tab-result"; ok: true; tab: TabSummary }
  | { type: "active-tab-result"; ok: false; error: string }
  | { type: "list-tabs-result"; ok: true; tabs: TabSummary[] }
  | { type: "list-tabs-result"; ok: false; error: string }
  | {
      type: "read-active-page-result";
      ok: true;
      tab: TabSummary;
      page: PageContext;
    }
  | { type: "read-active-page-result"; ok: false; error: string }
  | {
      type: "execute-action-result";
      ok: true;
      result: ActionExecutionResult;
      page: PageContext;
    }
  | { type: "execute-action-result"; ok: false; error: string };

export type ContentScriptResponse =
  | { type: "page-context-result"; ok: true; page: PageContext }
  | { type: "page-context-result"; ok: false; error: string }
  | {
      type: "action-execution-result";
      ok: true;
      result: ActionExecutionResult;
    }
  | { type: "action-execution-result"; ok: false; error: string };

export type ExtensionRequest = BackgroundRequest | ContentScriptRequest;
export type ExtensionResponse = BackgroundResponse | ContentScriptResponse;
